import { Router } from "express";
import { prisma } from "../../config/prisma.js";
import { authenticate } from "../../middlewares/auth.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { ApiError } from "../../utils/api-error.js";
import { sendSuccess } from "../../utils/response.js";
import { pageParams } from "../../utils/pagination.js";
import { isBlocked } from "../../utils/privacy.js";
import { publicUserSelect } from "../../utils/security.js";
import { createNotification } from "../../services/notification.service.js";

const router = Router();
router.use(authenticate);

router.get(
  "/friends",
  asyncHandler(async (req, res) => {
    const friendships = await prisma.friendship.findMany({
      where: {
        status: "ACCEPTED",
        OR: [{ requesterId: req.user.id }, { addresseeId: req.user.id }],
      },
      include: { requester: { select: publicUserSelect }, addressee: { select: publicUserSelect } },
      orderBy: { updatedAt: "desc" },
    });
    const users = friendships.map((item) =>
      item.requesterId === req.user.id ? item.addressee : item.requester,
    );
    return sendSuccess(res, { data: users });
  }),
);

router.get(
  "/friends/requests",
  asyncHandler(async (req, res) => {
    const requests = await prisma.friendship.findMany({
      where: { addresseeId: req.user.id, status: "PENDING" },
      include: { requester: { select: publicUserSelect } },
      orderBy: { createdAt: "desc" },
    });
    return sendSuccess(res, { data: requests });
  }),
);

router.get(
  "/friends/sent",
  asyncHandler(async (req, res) => {
    const requests = await prisma.friendship.findMany({
      where: { requesterId: req.user.id, status: "PENDING" },
      include: { addressee: { select: publicUserSelect } },
      orderBy: { createdAt: "desc" },
    });
    return sendSuccess(res, { data: requests });
  }),
);

router.get(
  "/friends/suggestions",
  asyncHandler(async (req, res) => {
    const { limit } = pageParams(req.query, 8, 20);
    const connected = await prisma.friendship.findMany({
      where: { OR: [{ requesterId: req.user.id }, { addresseeId: req.user.id }] },
      select: { requesterId: true, addresseeId: true, status: true },
    });
    const blocked = await prisma.block.findMany({
      where: { OR: [{ blockerId: req.user.id }, { blockedId: req.user.id }] },
      select: { blockerId: true, blockedId: true },
    });
    const excluded = new Set([req.user.id]);
    const friendIds = connected
      .filter((item) => item.status === "ACCEPTED")
      .map((item) => (item.requesterId === req.user.id ? item.addresseeId : item.requesterId));
    connected.forEach((item) => {
      excluded.add(item.requesterId);
      excluded.add(item.addresseeId);
    });
    blocked.forEach((item) => {
      excluded.add(item.blockerId);
      excluded.add(item.blockedId);
    });
    const candidates = await prisma.user.findMany({
      where: { id: { notIn: [...excluded] }, status: "ACTIVE" },
      select: publicUserSelect,
      take: limit * 3,
      orderBy: [{ isOnline: "desc" }, { createdAt: "desc" }],
    });
    const usersWithMutual = await Promise.all(
      candidates.map(async (candidate) => ({
        ...candidate,
        mutualCount: await prisma.friendship.count({
          where: {
            status: "ACCEPTED",
            OR: [
              { requesterId: candidate.id, addresseeId: { in: friendIds } },
              { addresseeId: candidate.id, requesterId: { in: friendIds } },
            ],
          },
        }),
      })),
    );
    const users = usersWithMutual
      .sort((first, second) => second.mutualCount - first.mutualCount || Number(second.isOnline) - Number(first.isOnline))
      .slice(0, limit);
    return sendSuccess(res, { data: users });
  }),
);

router.post(
  "/friends/:userId",
  asyncHandler(async (req, res) => {
    const targetId = req.params.userId;
    if (targetId === req.user.id) throw new ApiError(400, "Không thể kết bạn với chính mình");
    if (await isBlocked(prisma, req.user.id, targetId)) {
      throw new ApiError(403, "Không thể gửi lời mời đến người dùng này");
    }
    const reverse = await prisma.friendship.findUnique({
      where: { requesterId_addresseeId: { requesterId: targetId, addresseeId: req.user.id } },
    });
    if (reverse?.status === "PENDING") {
      const accepted = await prisma.friendship.update({
        where: { id: reverse.id },
        data: { status: "ACCEPTED", respondedAt: new Date() },
      });
      await createNotification({
        recipientId: targetId,
        actorId: req.user.id,
        type: "FRIEND_ACCEPTED",
        entityType: "USER",
        entityId: req.user.id,
        message: `${req.user.fullName} đã chấp nhận lời mời kết bạn`,
        url: `/profile/${req.user.username}`,
      });
      return sendSuccess(res, { message: "Đã chấp nhận lời mời kết bạn", data: accepted });
    }
    const existing = await prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: req.user.id, addresseeId: targetId },
          { requesterId: targetId, addresseeId: req.user.id },
        ],
      },
    });
    if (existing) throw new ApiError(409, "Quan hệ kết bạn đã tồn tại");
    const request = await prisma.friendship.create({
      data: { requesterId: req.user.id, addresseeId: targetId },
    });
    await createNotification({
      recipientId: targetId,
      actorId: req.user.id,
      type: "FRIEND_REQUEST",
      entityType: "FRIENDSHIP",
      entityId: request.id,
      message: `${req.user.fullName} đã gửi lời mời kết bạn`,
      url: "/friends",
    });
    return sendSuccess(res, { status: 201, message: "Đã gửi lời mời kết bạn", data: request });
  }),
);

router.patch(
  "/friends/requests/:id/:action",
  asyncHandler(async (req, res) => {
    const request = await prisma.friendship.findUnique({ where: { id: req.params.id } });
    if (!request || request.addresseeId !== req.user.id || request.status !== "PENDING") {
      throw new ApiError(404, "Không tìm thấy lời mời");
    }
    const accepted = req.params.action === "accept";
    if (!accepted && req.params.action !== "reject") throw new ApiError(400, "Thao tác không hợp lệ");
    const updated = await prisma.friendship.update({
      where: { id: request.id },
      data: { status: accepted ? "ACCEPTED" : "REJECTED", respondedAt: new Date() },
    });
    if (accepted) {
      await createNotification({
        recipientId: request.requesterId,
        actorId: req.user.id,
        type: "FRIEND_ACCEPTED",
        entityType: "USER",
        entityId: req.user.id,
        message: `${req.user.fullName} đã chấp nhận lời mời kết bạn`,
        url: `/profile/${req.user.username}`,
      });
    }
    return sendSuccess(res, { message: accepted ? "Đã chấp nhận lời mời" : "Đã từ chối lời mời", data: updated });
  }),
);

router.delete(
  "/friends/:userId",
  asyncHandler(async (req, res) => {
    const result = await prisma.friendship.deleteMany({
      where: {
        OR: [
          { requesterId: req.user.id, addresseeId: req.params.userId },
          { requesterId: req.params.userId, addresseeId: req.user.id },
        ],
      },
    });
    if (!result.count) throw new ApiError(404, "Không tìm thấy quan hệ kết bạn");
    return sendSuccess(res, { message: "Đã hủy lời mời hoặc hủy kết bạn" });
  }),
);

router.post(
  "/follows/:userId",
  asyncHandler(async (req, res) => {
    if (req.params.userId === req.user.id) throw new ApiError(400, "Không thể theo dõi chính mình");
    if (await isBlocked(prisma, req.user.id, req.params.userId)) {
      throw new ApiError(403, "Không thể theo dõi người dùng này");
    }
    const follow = await prisma.follow.upsert({
      where: {
        followerId_followingId: { followerId: req.user.id, followingId: req.params.userId },
      },
      update: {},
      create: { followerId: req.user.id, followingId: req.params.userId },
    });
    return sendSuccess(res, { status: 201, message: "Đã theo dõi", data: follow });
  }),
);

router.delete(
  "/follows/:userId",
  asyncHandler(async (req, res) => {
    await prisma.follow.deleteMany({
      where: { followerId: req.user.id, followingId: req.params.userId },
    });
    return sendSuccess(res, { message: "Đã bỏ theo dõi" });
  }),
);

export default router;
