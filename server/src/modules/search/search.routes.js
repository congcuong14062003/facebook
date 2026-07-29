import { Router } from "express";
import { prisma } from "../../config/prisma.js";
import { authenticate } from "../../middlewares/auth.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { sendSuccess } from "../../utils/response.js";
import { publicUserSelect } from "../../utils/security.js";

const router = Router();
router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? "").trim().slice(0, 100);
    if (q.length < 2) return sendSuccess(res, { data: { users: [], posts: [], hashtags: [], groups: [] } });
    await prisma.searchHistory.upsert({
      where: { userId_query: { userId: req.user.id, query: q } },
      update: { updatedAt: new Date() },
      create: { userId: req.user.id, query: q },
    });
    const blocked = await prisma.block.findMany({
      where: { OR: [{ blockerId: req.user.id }, { blockedId: req.user.id }] },
      select: { blockerId: true, blockedId: true },
    });
    const excludedIds = blocked.map((item) =>
      item.blockerId === req.user.id ? item.blockedId : item.blockerId,
    );
    const [users, posts, groups] = await Promise.all([
      prisma.user.findMany({
        where: {
          status: "ACTIVE",
          id: { notIn: [req.user.id, ...excludedIds] },
          OR: [
            { fullName: { contains: q } },
            { username: { contains: q } },
          ],
        },
        select: publicUserSelect,
        take: 8,
      }),
      prisma.post.findMany({
        where: {
          privacy: "PUBLIC",
          deletedAt: null,
          authorId: { notIn: excludedIds },
          content: { contains: q },
        },
        include: {
          author: { select: publicUserSelect },
          media: { orderBy: { order: "asc" } },
        },
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
      prisma.group.findMany({
        where: {
          deletedAt: null,
          OR: [
            { privacy: "PUBLIC" },
            { members: { some: { userId: req.user.id, status: "ACTIVE" } } },
          ],
          name: { contains: q },
        },
        include: { _count: { select: { members: { where: { status: "ACTIVE" } } } } },
        take: 8,
      }),
    ]);
    const hashtags = [
      ...new Set(
        posts.flatMap((post) =>
          (post.content?.match(/#[\p{L}\p{N}_]+/gu) ?? []).filter((tag) =>
            tag.toLowerCase().includes(q.toLowerCase().replace(/^#/, "")),
          ),
        ),
      ),
    ].slice(0, 10);
    return sendSuccess(res, { data: { users, posts, hashtags, groups } });
  }),
);

router.get(
  "/history",
  asyncHandler(async (req, res) => {
    const history = await prisma.searchHistory.findMany({
      where: { userId: req.user.id },
      orderBy: { updatedAt: "desc" },
      take: 10,
    });
    return sendSuccess(res, { data: history });
  }),
);

router.delete(
  "/history",
  asyncHandler(async (req, res) => {
    await prisma.searchHistory.deleteMany({ where: { userId: req.user.id } });
    return sendSuccess(res, { message: "Đã xóa lịch sử tìm kiếm" });
  }),
);

export default router;
