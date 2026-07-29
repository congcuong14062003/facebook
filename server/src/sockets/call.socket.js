import { randomUUID } from "node:crypto";
import { prisma } from "../config/prisma.js";
import { isBlocked } from "../utils/privacy.js";

const calls = new Map();
const activeCallByUser = new Map();
const callTimers = new Map();

const otherParticipantId = (call, userId) =>
  call.callerId === userId ? call.recipientId : call.callerId;

const clearCall = (callId) => {
  const call = calls.get(callId);
  if (!call) return;
  clearTimeout(callTimers.get(callId));
  callTimers.delete(callId);
  calls.delete(callId);
  activeCallByUser.delete(call.callerId);
  activeCallByUser.delete(call.recipientId);
};

const requireParticipant = (callId, userId) => {
  const call = calls.get(callId);
  if (!call || ![call.callerId, call.recipientId].includes(userId)) {
    throw new Error("Cuộc gọi không còn tồn tại");
  }
  return call;
};

export const registerCallHandlers = (io, socket) => {
  const userId = socket.user.id;

  socket.on("call:start", async (payload, acknowledge = () => {}) => {
    try {
      if (!payload?.conversationId || !["AUDIO", "VIDEO"].includes(payload.mode)) {
        throw new Error("Thông tin cuộc gọi không hợp lệ");
      }
      if (activeCallByUser.has(userId)) throw new Error("Bạn đang ở trong một cuộc gọi khác");

      const conversation = await prisma.conversation.findUnique({
        where: { id: payload.conversationId },
        include: {
          members: {
            where: { leftAt: null },
            select: { userId: true },
          },
        },
      });
      if (
        !conversation ||
        conversation.deletedAt ||
        conversation.type !== "DIRECT" ||
        conversation.members.length !== 2 ||
        !conversation.members.some((member) => member.userId === userId)
      ) {
        throw new Error("Chỉ hỗ trợ gọi một-một trong cuộc trò chuyện hợp lệ");
      }

      const recipientId = conversation.members.find((member) => member.userId !== userId)?.userId;
      if (!recipientId || (await isBlocked(prisma, userId, recipientId))) {
        throw new Error("Không thể gọi cho người dùng này");
      }
      if (activeCallByUser.has(recipientId)) throw new Error("Người dùng đang bận");
      if (!io.sockets.adapter.rooms.get(`user:${recipientId}`)?.size) {
        throw new Error("Người dùng hiện không trực tuyến");
      }

      const call = {
        id: randomUUID(),
        conversationId: conversation.id,
        callerId: userId,
        recipientId,
        mode: payload.mode,
        status: "RINGING",
        createdAt: new Date().toISOString(),
      };
      calls.set(call.id, call);
      activeCallByUser.set(userId, call.id);
      activeCallByUser.set(recipientId, call.id);

      const timer = setTimeout(() => {
        io.to(`user:${call.callerId}`).emit("call:ended", {
          callId: call.id,
          reason: "NO_ANSWER",
        });
        io.to(`user:${call.recipientId}`).emit("call:ended", {
          callId: call.id,
          reason: "NO_ANSWER",
        });
        clearCall(call.id);
      }, 45_000);
      timer.unref();
      callTimers.set(call.id, timer);

      io.to(`user:${recipientId}`).emit("call:incoming", {
        callId: call.id,
        conversationId: call.conversationId,
        mode: call.mode,
        caller: socket.user,
        createdAt: call.createdAt,
      });
      acknowledge({
        success: true,
        data: {
          callId: call.id,
          recipientId,
          conversationId: call.conversationId,
          mode: call.mode,
        },
      });
    } catch (error) {
      acknowledge({ success: false, message: error.message });
    }
  });

  socket.on("call:accept", ({ callId } = {}, acknowledge = () => {}) => {
    try {
      const call = requireParticipant(callId, userId);
      if (call.recipientId !== userId || call.status !== "RINGING") {
        throw new Error("Không thể nhận cuộc gọi này");
      }
      call.status = "ACTIVE";
      clearTimeout(callTimers.get(call.id));
      callTimers.delete(call.id);
      io.to(`user:${call.callerId}`).emit("call:accepted", {
        callId: call.id,
        user: socket.user,
      });
      acknowledge({ success: true });
    } catch (error) {
      acknowledge({ success: false, message: error.message });
    }
  });

  socket.on("call:reject", ({ callId, reason = "REJECTED" } = {}, acknowledge = () => {}) => {
    try {
      const call = requireParticipant(callId, userId);
      if (call.recipientId !== userId) throw new Error("Không thể từ chối cuộc gọi này");
      io.to(`user:${call.callerId}`).emit("call:rejected", {
        callId: call.id,
        reason,
      });
      clearCall(call.id);
      acknowledge({ success: true });
    } catch (error) {
      acknowledge({ success: false, message: error.message });
    }
  });

  socket.on("call:signal", ({ callId, signal } = {}, acknowledge = () => {}) => {
    try {
      const call = requireParticipant(callId, userId);
      if (!signal || !["offer", "answer", "candidate"].includes(signal.type)) {
        throw new Error("Tín hiệu cuộc gọi không hợp lệ");
      }
      const recipientId = otherParticipantId(call, userId);
      io.to(`user:${recipientId}`).emit("call:signal", {
        callId: call.id,
        senderId: userId,
        signal,
      });
      acknowledge({ success: true });
    } catch (error) {
      acknowledge({ success: false, message: error.message });
    }
  });

  socket.on("call:end", ({ callId, reason = "ENDED" } = {}, acknowledge = () => {}) => {
    try {
      const call = requireParticipant(callId, userId);
      const recipientId = otherParticipantId(call, userId);
      io.to(`user:${recipientId}`).emit("call:ended", {
        callId: call.id,
        reason,
      });
      clearCall(call.id);
      acknowledge({ success: true });
    } catch (error) {
      acknowledge({ success: false, message: error.message });
    }
  });
};

export const endCallsForUser = (io, userId) => {
  const callId = activeCallByUser.get(userId);
  const call = callId ? calls.get(callId) : null;
  if (!call) return;
  const recipientId = otherParticipantId(call, userId);
  io.to(`user:${recipientId}`).emit("call:ended", {
    callId: call.id,
    reason: "DISCONNECTED",
  });
  clearCall(call.id);
};
