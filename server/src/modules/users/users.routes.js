import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { authenticate } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { ApiError } from "../../utils/api-error.js";
import { sendSuccess } from "../../utils/response.js";
import { cleanText, publicUserSelect } from "../../utils/security.js";
import { pageParams } from "../../utils/pagination.js";
import { areFriends, isBlocked } from "../../utils/privacy.js";

const router = Router();

const profileSchema = z.object({
  fullName: z.string().min(2).max(80).optional(),
  username: z.string().min(3).max(30).regex(/^[a-z0-9._]+$/).optional(),
  bio: z.string().max(500).nullable().optional(),
  gender: z.enum(["MALE", "FEMALE", "OTHER", "UNSPECIFIED"]).optional(),
  currentCity: z.string().max(100).nullable().optional(),
  hometown: z.string().max(100).nullable().optional(),
  workplace: z.string().max(120).nullable().optional(),
  school: z.string().max(120).nullable().optional(),
  avatarUrl: z.string().max(500).nullable().optional(),
  coverUrl: z.string().max(500).nullable().optional(),
  profilePrivacy: z.enum(["PUBLIC", "FRIENDS", "ONLY_ME"]).optional(),
  friendListPrivacy: z.enum(["PUBLIC", "FRIENDS", "ONLY_ME"]).optional(),
  birthDatePrivacy: z.enum(["PUBLIC", "FRIENDS", "ONLY_ME"]).optional(),
});

const relationFor = async (viewerId, targetId) => {
  const [friendship, following, blocked] = await Promise.all([
    prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: viewerId, addresseeId: targetId },
          { requesterId: targetId, addresseeId: viewerId },
        ],
      },
    }),
    prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: viewerId, followingId: targetId } },
    }),
    isBlocked(prisma, viewerId, targetId),
  ]);
  return {
    friendshipStatus: friendship?.status ?? null,
    friendshipDirection:
      friendship?.requesterId === viewerId ? "SENT" : friendship ? "RECEIVED" : null,
    isFollowing: Boolean(following),
    isBlocked: blocked,
  };
};

router.use(authenticate);

router.get(
  "/search",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req.query);
    const q = String(req.query.q ?? "").trim();
    if (q.length < 2) return sendSuccess(res, { data: [], meta: { page, limit, total: 0 } });
    const blocked = await prisma.block.findMany({
      where: { OR: [{ blockerId: req.user.id }, { blockedId: req.user.id }] },
      select: { blockerId: true, blockedId: true },
    });
    const excludedIds = blocked.map((item) =>
      item.blockerId === req.user.id ? item.blockedId : item.blockerId,
    );
    const where = {
      status: "ACTIVE",
      id: { notIn: [req.user.id, ...excludedIds] },
      OR: [
        { fullName: { contains: q } },
        { username: { contains: q } },
      ],
    };
    const [users, total] = await Promise.all([
      prisma.user.findMany({ where, select: publicUserSelect, skip, take: limit }),
      prisma.user.count({ where }),
    ]);
    return sendSuccess(res, { data: users, meta: { page, limit, total } });
  }),
);

router.patch(
  "/me",
  validate(profileSchema),
  asyncHandler(async (req, res) => {
    const { fullName, username, ...profile } = req.body;
    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        ...(fullName ? { fullName: cleanText(fullName) } : {}),
        ...(username ? { username: username.toLowerCase() } : {}),
        profile: {
          update: Object.fromEntries(
            Object.entries(profile).map(([key, value]) => [
              key,
              typeof value === "string" ? cleanText(value) : value,
            ]),
          ),
        },
      },
      select: { ...publicUserSelect, email: true, dateOfBirth: true },
    });
    return sendSuccess(res, { message: "Đã cập nhật trang cá nhân", data: user });
  }),
);

router.patch(
  "/me/status",
  validate(z.object({ action: z.enum(["DEACTIVATE", "DELETE"]) })),
  asyncHandler(async (req, res) => {
    const deleting = req.body.action === "DELETE";
    await prisma.$transaction([
      prisma.user.update({
        where: { id: req.user.id },
        data: {
          status: deleting ? "DELETED" : "DEACTIVATED",
          isOnline: false,
          deletedAt: deleting ? new Date() : null,
          ...(deleting
            ? { email: `deleted-${req.user.id}@connecthub.invalid`, fullName: "Tài khoản đã xóa" }
            : {}),
        },
      }),
      prisma.refreshToken.updateMany({
        where: { userId: req.user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    return sendSuccess(res, { message: deleting ? "Đã xóa tài khoản" : "Đã khóa tạm thời tài khoản" });
  }),
);

router.get(
  "/me/blocks",
  asyncHandler(async (req, res) => {
    const records = await prisma.block.findMany({
      where: { blockerId: req.user.id },
      include: { blocked: { select: publicUserSelect } },
      orderBy: { createdAt: "desc" },
    });
    return sendSuccess(res, { data: records });
  }),
);

router.post(
  "/:id/block",
  asyncHandler(async (req, res) => {
    if (req.params.id === req.user.id) throw new ApiError(400, "Không thể chặn chính mình");
    await prisma.$transaction(async (tx) => {
      await tx.block.upsert({
        where: { blockerId_blockedId: { blockerId: req.user.id, blockedId: req.params.id } },
        update: {},
        create: { blockerId: req.user.id, blockedId: req.params.id },
      });
      await tx.friendship.deleteMany({
        where: {
          OR: [
            { requesterId: req.user.id, addresseeId: req.params.id },
            { requesterId: req.params.id, addresseeId: req.user.id },
          ],
        },
      });
      await tx.follow.deleteMany({
        where: {
          OR: [
            { followerId: req.user.id, followingId: req.params.id },
            { followerId: req.params.id, followingId: req.user.id },
          ],
        },
      });
    });
    return sendSuccess(res, { message: "Đã chặn người dùng" });
  }),
);

router.delete(
  "/:id/block",
  asyncHandler(async (req, res) => {
    await prisma.block.deleteMany({ where: { blockerId: req.user.id, blockedId: req.params.id } });
    return sendSuccess(res, { message: "Đã bỏ chặn người dùng" });
  }),
);

router.get(
  "/:username",
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { username: req.params.username, status: "ACTIVE" },
      select: {
        ...publicUserSelect,
        dateOfBirth: true,
        createdAt: true,
        _count: {
          select: {
            followers: true,
            following: true,
            posts: { where: { deletedAt: null } },
          },
        },
      },
    });
    if (!user) throw new ApiError(404, "Không tìm thấy người dùng");
    const relation = await relationFor(req.user.id, user.id);
    if (relation.isBlocked) throw new ApiError(404, "Không tìm thấy người dùng");

    const canSeePrivate = user.id === req.user.id || (await areFriends(prisma, user.id, req.user.id));
    if (
      user.id !== req.user.id &&
      (user.profile?.birthDatePrivacy === "ONLY_ME" ||
        (user.profile?.birthDatePrivacy === "FRIENDS" && !canSeePrivate))
    ) {
      user.dateOfBirth = null;
    }
    if (!canSeePrivate && user.profile?.profilePrivacy !== "PUBLIC") {
      user.profile = {
        avatarUrl: user.profile.avatarUrl,
        coverUrl: user.profile.coverUrl,
        bio: null,
      };
      user.dateOfBirth = null;
    }
    return sendSuccess(res, { data: { ...user, relation } });
  }),
);

export default router;
