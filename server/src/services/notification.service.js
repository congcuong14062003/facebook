import { prisma } from "../config/prisma.js";

let ioInstance;

export const setNotificationIo = (io) => {
  ioInstance = io;
};

export const createNotification = async (data) => {
  if (data.recipientId === data.actorId) return null;
  const notification = await prisma.notification.create({
    data,
    include: {
      actor: {
        select: {
          id: true,
          fullName: true,
          username: true,
          profile: { select: { avatarUrl: true } },
        },
      },
    },
  });
  ioInstance?.to(`user:${data.recipientId}`).emit("notification:new", notification);
  return notification;
};

