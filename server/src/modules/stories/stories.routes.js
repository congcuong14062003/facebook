import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { authenticate } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { ApiError } from "../../utils/api-error.js";
import { sendSuccess } from "../../utils/response.js";
import { cleanText, publicUserSelect } from "../../utils/security.js";
import { areFriends, isBlocked, parseIdList, serializeIdList } from "../../utils/privacy.js";

const router = Router();
router.use(authenticate);

const canViewStory = async (story, viewerId) => {
  if (!story || story.deletedAt || story.expiresAt <= new Date()) return false;
  if (story.authorId === viewerId) return true;
  if (await isBlocked(prisma, story.authorId, viewerId)) return false;
  if (story.privacy === "PUBLIC") return true;
  if (story.privacy === "ONLY_ME") return false;
  const friends = await areFriends(prisma, story.authorId, viewerId);
  if (story.privacy === "FRIENDS") return friends;
  if (story.privacy === "FRIENDS_EXCEPT") {
    return friends && !parseIdList(story.excludedUserIds).includes(viewerId);
  }
  return false;
};

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const stories = await prisma.story.findMany({
      where: { expiresAt: { gt: new Date() }, deletedAt: null },
      include: {
        author: { select: publicUserSelect },
        views: { where: { viewerId: req.user.id }, select: { id: true } },
        _count: { select: { views: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const visible = [];
    for (const story of stories) {
      if (await canViewStory(story, req.user.id)) {
        visible.push({
          ...story,
          excludedUserIds: parseIdList(story.excludedUserIds),
          viewed: Boolean(story.views.length),
          views: undefined,
        });
      }
    }
    return sendSuccess(res, { data: visible });
  }),
);

router.post(
  "/",
  validate(
    z.object({
      mediaUrl: z.string().min(1).max(1000),
      mediaType: z.enum(["IMAGE", "VIDEO"]),
      caption: z.string().max(300).optional(),
      privacy: z.enum(["PUBLIC", "FRIENDS", "ONLY_ME", "FRIENDS_EXCEPT"]).default("FRIENDS"),
      excludedUserIds: z.array(z.string()).max(100).default([]),
    }),
  ),
  asyncHandler(async (req, res) => {
    const story = await prisma.story.create({
      data: {
        ...req.body,
        caption: req.body.caption ? cleanText(req.body.caption) : null,
        excludedUserIds: serializeIdList(req.body.excludedUserIds),
        authorId: req.user.id,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
      include: { author: { select: publicUserSelect } },
    });
    return sendSuccess(res, {
      status: 201,
      message: "Đã đăng story",
      data: { ...story, excludedUserIds: parseIdList(story.excludedUserIds) },
    });
  }),
);

router.post(
  "/:id/view",
  asyncHandler(async (req, res) => {
    const story = await prisma.story.findUnique({ where: { id: req.params.id } });
    if (!(await canViewStory(story, req.user.id))) throw new ApiError(404, "Không tìm thấy story");
    if (story.authorId !== req.user.id) {
      await prisma.storyView.upsert({
        where: { storyId_viewerId: { storyId: story.id, viewerId: req.user.id } },
        update: { viewedAt: new Date() },
        create: { storyId: story.id, viewerId: req.user.id },
      });
    }
    return sendSuccess(res, { message: "Đã ghi nhận lượt xem" });
  }),
);

router.get(
  "/:id/views",
  asyncHandler(async (req, res) => {
    const story = await prisma.story.findUnique({ where: { id: req.params.id } });
    if (!story || story.authorId !== req.user.id) throw new ApiError(403, "Bạn không thể xem danh sách này");
    const views = await prisma.storyView.findMany({
      where: { storyId: story.id },
      include: { viewer: { select: publicUserSelect } },
      orderBy: { viewedAt: "desc" },
    });
    return sendSuccess(res, { data: views });
  }),
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const story = await prisma.story.findUnique({ where: { id: req.params.id } });
    if (!story || story.authorId !== req.user.id) throw new ApiError(403, "Bạn không thể xóa story này");
    await prisma.story.update({ where: { id: story.id }, data: { deletedAt: new Date() } });
    return sendSuccess(res, { message: "Đã xóa story" });
  }),
);

export default router;
