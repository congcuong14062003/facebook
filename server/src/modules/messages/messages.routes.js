import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { authenticate } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { ApiError } from "../../utils/api-error.js";
import { sendSuccess } from "../../utils/response.js";
import { cleanText, publicUserSelect } from "../../utils/security.js";
import { cursorParams } from "../../utils/pagination.js";
import { isBlocked } from "../../utils/privacy.js";
import { createNotification } from "../../services/notification.service.js";
import { emitToConversation } from "../../services/socket.service.js";

const router = Router();
router.use(authenticate);

const memberInclude = {
  user: { select: publicUserSelect },
};

const assertMember = async (conversationId, userId) => {
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    include: { conversation: true },
  });
  if (!member || member.leftAt || member.conversation.deletedAt) {
    throw new ApiError(403, "Bạn không thuộc cuộc trò chuyện này");
  }
  return member;
};

const assertCanMessage = async (conversationId, senderId) => {
  const members = await prisma.conversationMember.findMany({
    where: { conversationId, leftAt: null },
    select: { userId: true },
  });
  for (const member of members) {
    if (member.userId !== senderId && (await isBlocked(prisma, senderId, member.userId))) {
      throw new ApiError(403, "Không thể nhắn tin do có quan hệ chặn");
    }
  }
  return members;
};

router.get(
  "/conversations",
  asyncHandler(async (req, res) => {
    const memberships = await prisma.conversationMember.findMany({
      where: { userId: req.user.id, leftAt: null, conversation: { deletedAt: null } },
      include: {
        conversation: {
          include: {
            members: { where: { leftAt: null }, include: memberInclude },
            messages: {
              where: { deletedAt: null },
              orderBy: { createdAt: "desc" },
              take: 1,
              include: { sender: { select: publicUserSelect } },
            },
          },
        },
      },
      orderBy: { conversation: { lastMessageAt: "desc" } },
    });
    const data = await Promise.all(
      memberships.map(async (membership) => ({
        ...membership.conversation,
        unreadCount: await prisma.message.count({
          where: {
            conversationId: membership.conversationId,
            senderId: { not: req.user.id },
            createdAt: { gt: membership.lastReadAt ?? membership.joinedAt },
            deletedAt: null,
          },
        }),
      })),
    );
    return sendSuccess(res, { data });
  }),
);

router.post(
  "/conversations/direct",
  validate(z.object({ userId: z.string() })),
  asyncHandler(async (req, res) => {
    if (req.body.userId === req.user.id) throw new ApiError(400, "Không thể tự nhắn tin");
    if (await isBlocked(prisma, req.user.id, req.body.userId)) {
      throw new ApiError(403, "Không thể nhắn tin cho người dùng này");
    }
    const target = await prisma.user.findUnique({
      where: { id: req.body.userId, status: "ACTIVE" },
      select: { id: true },
    });
    if (!target) throw new ApiError(404, "Không tìm thấy người dùng");
    const directKey = [req.user.id, req.body.userId].sort().join(":");
    const conversation = await prisma.conversation.upsert({
      where: { directKey },
      update: {
        members: {
          updateMany: {
            where: { userId: { in: [req.user.id, req.body.userId] } },
            data: { leftAt: null },
          },
        },
      },
      create: {
        type: "DIRECT",
        createdById: req.user.id,
        directKey,
        members: {
          create: [{ userId: req.user.id }, { userId: req.body.userId }],
        },
      },
      include: { members: { include: memberInclude } },
    });
    return sendSuccess(res, { status: 201, data: conversation });
  }),
);

router.post(
  "/conversations/group",
  validate(
    z.object({
      name: z.string().min(2).max(100),
      memberIds: z.array(z.string()).min(2).max(49),
      avatarUrl: z.string().max(1000).optional(),
    }),
  ),
  asyncHandler(async (req, res) => {
    const memberIds = [...new Set([req.user.id, ...req.body.memberIds])];
    const conversation = await prisma.conversation.create({
      data: {
        type: "GROUP",
        name: cleanText(req.body.name),
        avatarUrl: req.body.avatarUrl,
        createdById: req.user.id,
        members: {
          create: memberIds.map((userId) => ({ userId, isAdmin: userId === req.user.id })),
        },
      },
      include: { members: { include: memberInclude } },
    });
    return sendSuccess(res, { status: 201, message: "Đã tạo nhóm chat", data: conversation });
  }),
);

router.get(
  "/conversations/:id/messages",
  asyncHandler(async (req, res) => {
    await assertMember(req.params.id, req.user.id);
    const { cursor, limit } = cursorParams(req.query, 30, 50);
    const q = String(req.query.q ?? "").trim();
    const messages = await prisma.message.findMany({
      where: {
        conversationId: req.params.id,
        deletedAt: null,
        ...(q ? { content: { contains: q } } : {}),
      },
      include: {
        sender: { select: publicUserSelect },
        replyTo: { select: { id: true, content: true, senderId: true } },
        reads: { select: { userId: true, readAt: true } },
      },
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const hasMore = messages.length > limit;
    const items = messages.slice(0, limit);
    return sendSuccess(res, {
      data: items,
      meta: { limit, hasMore, nextCursor: hasMore ? items.at(-1)?.id : null },
    });
  }),
);

router.post(
  "/conversations/:id/messages",
  validate(
    z
      .object({
        content: z.string().max(10000).nullable().optional(),
        mediaUrl: z.string().max(1000).nullable().optional(),
        mediaType: z.enum(["IMAGE", "VIDEO", "FILE", "GIF"]).nullable().optional(),
        fileName: z.string().max(255).nullable().optional(),
        replyToId: z.string().nullable().optional(),
      })
      .refine((data) => Boolean(data.content?.trim()) || Boolean(data.mediaUrl), {
        message: "Tin nhắn cần có nội dung hoặc tệp",
      }),
  ),
  asyncHandler(async (req, res) => {
    await assertMember(req.params.id, req.user.id);
    const members = await assertCanMessage(req.params.id, req.user.id);
    const message = await prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          conversationId: req.params.id,
          senderId: req.user.id,
          content: req.body.content ? cleanText(req.body.content) : null,
          mediaUrl: req.body.mediaUrl,
          mediaType: req.body.mediaType,
          fileName: req.body.fileName ? cleanText(req.body.fileName) : null,
          replyToId: req.body.replyToId,
        },
        include: {
          sender: { select: publicUserSelect },
          replyTo: { select: { id: true, content: true, senderId: true } },
          reads: true,
        },
      });
      await tx.conversation.update({
        where: { id: req.params.id },
        data: { lastMessageAt: created.createdAt },
      });
      return created;
    });
    emitToConversation(req.params.id, "message:new", message);
    await Promise.all(
      members
        .filter((member) => member.userId !== req.user.id)
        .map((member) =>
          createNotification({
            recipientId: member.userId,
            actorId: req.user.id,
            type: "NEW_MESSAGE",
            entityType: "CONVERSATION",
            entityId: req.params.id,
            message: `${req.user.fullName} đã gửi cho bạn một tin nhắn`,
            url: `/messages/${req.params.id}`,
          }),
        ),
    );
    return sendSuccess(res, { status: 201, data: message });
  }),
);

router.post(
  "/conversations/:id/read",
  asyncHandler(async (req, res) => {
    await assertMember(req.params.id, req.user.id);
    const now = new Date();
    const unread = await prisma.message.findMany({
      where: {
        conversationId: req.params.id,
        senderId: { not: req.user.id },
        deletedAt: null,
        reads: { none: { userId: req.user.id } },
      },
      select: { id: true },
    });
    await prisma.$transaction([
      prisma.conversationMember.update({
        where: {
          conversationId_userId: { conversationId: req.params.id, userId: req.user.id },
        },
        data: { lastReadAt: now },
      }),
      ...unread.map((message) =>
        prisma.messageRead.create({
          data: { messageId: message.id, userId: req.user.id, readAt: now },
        }),
      ),
      prisma.message.updateMany({
        where: { id: { in: unread.map((message) => message.id) } },
        data: { status: "SEEN" },
      }),
    ]);
    emitToConversation(req.params.id, "message:seen", {
      userId: req.user.id,
      readAt: now,
      messageIds: unread.map((message) => message.id),
    });
    return sendSuccess(res, { message: "Đã đánh dấu đã xem" });
  }),
);

router.delete(
  "/messages/:id",
  asyncHandler(async (req, res) => {
    const message = await prisma.message.findUnique({ where: { id: req.params.id } });
    if (!message || message.senderId !== req.user.id) {
      throw new ApiError(403, "Bạn không thể thu hồi tin nhắn này");
    }
    const updated = await prisma.message.update({
      where: { id: message.id },
      data: {
        status: "REVOKED",
        content: null,
        mediaUrl: null,
        mediaType: null,
        fileName: null,
        deletedAt: new Date(),
      },
    });
    emitToConversation(message.conversationId, "message:revoked", { messageId: message.id });
    return sendSuccess(res, { message: "Đã thu hồi tin nhắn", data: updated });
  }),
);

export default router;
