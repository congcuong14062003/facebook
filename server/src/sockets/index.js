import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { cleanText } from "../utils/security.js";
import { isBlocked } from "../utils/privacy.js";
import { createNotification, setNotificationIo } from "../services/notification.service.js";
import { setSocketIo } from "../services/socket.service.js";
import { endCallsForUser, registerCallHandlers } from "./call.socket.js";

const socketUserSelect = {
  id: true,
  fullName: true,
  username: true,
  profile: { select: { avatarUrl: true } },
};

export const initializeSockets = (io) => {
  setNotificationIo(io);
  setSocketIo(io);

  io.use(async (socket, next) => {
    try {
      const raw = socket.handshake.auth?.token ?? socket.handshake.headers.authorization;
      const token = raw?.startsWith?.("Bearer ") ? raw.slice(7) : raw;
      const payload = jwt.verify(token, env.ACCESS_TOKEN_SECRET);
      const user = await prisma.user.findUnique({
        where: { id: payload.sub, status: "ACTIVE" },
        select: socketUserSelect,
      });
      if (!user) throw new Error("Unauthorized");
      socket.user = user;
      next();
    } catch {
      next(new Error("Phiên đăng nhập socket không hợp lệ"));
    }
  });

  io.on("connection", async (socket) => {
    const userId = socket.user.id;
    socket.join(`user:${userId}`);

    const memberships = await prisma.conversationMember.findMany({
      where: { userId, leftAt: null },
      select: { conversationId: true },
    });
    memberships.forEach(({ conversationId }) => socket.join(`conversation:${conversationId}`));

    await prisma.user.update({
      where: { id: userId },
      data: { isOnline: true, lastActiveAt: new Date() },
    });
    socket.broadcast.emit("presence:update", { userId, isOnline: true });

    socket.on("conversation:join", async (conversationId, acknowledge = () => {}) => {
      const member = await prisma.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId, userId } },
      });
      if (!member || member.leftAt) return acknowledge({ success: false, message: "Không có quyền truy cập" });
      socket.join(`conversation:${conversationId}`);
      return acknowledge({ success: true });
    });

    socket.on("typing:start", async ({ conversationId }) => {
      const member = await prisma.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId, userId } },
      });
      if (member && !member.leftAt) {
        socket.to(`conversation:${conversationId}`).emit("typing:update", {
          conversationId,
          user: socket.user,
          isTyping: true,
        });
      }
    });

    socket.on("typing:stop", ({ conversationId }) => {
      socket.to(`conversation:${conversationId}`).emit("typing:update", {
        conversationId,
        user: socket.user,
        isTyping: false,
      });
    });

    socket.on("message:send", async (payload, acknowledge = () => {}) => {
      try {
        const content = typeof payload.content === "string" ? cleanText(payload.content).slice(0, 10000) : null;
        if (!content && !payload.mediaUrl) throw new Error("Tin nhắn trống");
        const members = await prisma.conversationMember.findMany({
          where: { conversationId: payload.conversationId, leftAt: null },
          select: { userId: true },
        });
        if (!members.some((member) => member.userId === userId)) throw new Error("Không có quyền truy cập");
        for (const member of members) {
          if (member.userId !== userId && (await isBlocked(prisma, userId, member.userId))) {
            throw new Error("Không thể nhắn tin do có quan hệ chặn");
          }
        }
        const onlineRecipients = members.filter((member) => {
          const room = io.sockets.adapter.rooms.get(`user:${member.userId}`);
          return member.userId !== userId && room?.size;
        });
        const message = await prisma.$transaction(async (tx) => {
          const created = await tx.message.create({
            data: {
              conversationId: payload.conversationId,
              senderId: userId,
              content,
              mediaUrl: payload.mediaUrl,
              mediaType: payload.mediaType,
              fileName: payload.fileName ? cleanText(payload.fileName).slice(0, 255) : null,
              replyToId: payload.replyToId,
              status: onlineRecipients.length ? "DELIVERED" : "SENT",
            },
            include: {
              sender: { select: socketUserSelect },
              replyTo: { select: { id: true, content: true, senderId: true } },
              reads: true,
            },
          });
          await tx.conversation.update({
            where: { id: payload.conversationId },
            data: { lastMessageAt: created.createdAt },
          });
          return created;
        });
        io.to(`conversation:${payload.conversationId}`).emit("message:new", message);
        await Promise.all(
          members
            .filter((member) => member.userId !== userId)
            .map((member) =>
              createNotification({
                recipientId: member.userId,
                actorId: userId,
                type: "NEW_MESSAGE",
                entityType: "CONVERSATION",
                entityId: payload.conversationId,
                message: `${socket.user.fullName} đã gửi cho bạn một tin nhắn`,
                url: `/messages/${payload.conversationId}`,
              }),
            ),
        );
        acknowledge({ success: true, data: message });
      } catch (error) {
        acknowledge({ success: false, message: error.message });
      }
    });

    socket.on("message:read", async ({ conversationId }, acknowledge = () => {}) => {
      try {
        const member = await prisma.conversationMember.findUnique({
          where: { conversationId_userId: { conversationId, userId } },
        });
        if (!member || member.leftAt) throw new Error("Không có quyền truy cập");
        const now = new Date();
        const unread = await prisma.message.findMany({
          where: {
            conversationId,
            senderId: { not: userId },
            deletedAt: null,
            reads: { none: { userId } },
          },
          select: { id: true },
        });
        await prisma.$transaction([
          prisma.conversationMember.update({
            where: { conversationId_userId: { conversationId, userId } },
            data: { lastReadAt: now },
          }),
          ...unread.map(({ id }) =>
            prisma.messageRead.create({ data: { messageId: id, userId, readAt: now } }),
          ),
          prisma.message.updateMany({
            where: { id: { in: unread.map(({ id }) => id) } },
            data: { status: "SEEN" },
          }),
        ]);
        io.to(`conversation:${conversationId}`).emit("message:seen", {
          conversationId,
          userId,
          messageIds: unread.map(({ id }) => id),
          readAt: now,
        });
        acknowledge({ success: true });
      } catch (error) {
        acknowledge({ success: false, message: error.message });
      }
    });

    registerCallHandlers(io, socket);

    socket.on("disconnect", async () => {
      const remaining = io.sockets.adapter.rooms.get(`user:${userId}`)?.size ?? 0;
      if (remaining === 0) {
        endCallsForUser(io, userId);
        const lastActiveAt = new Date();
        await prisma.user
          .update({
            where: { id: userId },
            data: { isOnline: false, lastActiveAt },
          })
          .catch(() => {});
        socket.broadcast.emit("presence:update", { userId, isOnline: false, lastActiveAt });
      }
    });
  });
};
