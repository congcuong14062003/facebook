import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { authenticate } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { ApiError } from "../../utils/api-error.js";
import { sendSuccess } from "../../utils/response.js";
import { cleanText, publicUserSelect } from "../../utils/security.js";
import { canViewPost, parseIdList, serializeIdList } from "../../utils/privacy.js";
import { cursorParams, pageParams } from "../../utils/pagination.js";
import { createNotification } from "../../services/notification.service.js";

const router = Router();
router.use(authenticate);

const basePostSchema = z.object({
    content: z.string().max(10000).nullable().optional(),
    privacy: z
      .enum(["PUBLIC", "FRIENDS", "ONLY_ME", "FRIENDS_EXCEPT", "SPECIFIC"])
      .default("PUBLIC"),
    feeling: z.string().max(80).nullable().optional(),
    location: z.string().max(150).nullable().optional(),
    excludedUserIds: z.array(z.string()).max(100).default([]),
    specificUserIds: z.array(z.string()).max(100).default([]),
    taggedUserIds: z.array(z.string()).max(50).default([]),
    media: z
      .array(
        z.object({
          url: z.string().min(1).max(1000),
          type: z.enum(["IMAGE", "VIDEO", "FILE", "GIF"]),
          publicId: z.string().nullable().optional(),
          thumbnail: z.string().nullable().optional(),
          width: z.number().int().positive().optional(),
          height: z.number().int().positive().optional(),
          duration: z.number().int().nonnegative().optional(),
        }),
      )
      .max(10)
      .default([]),
  });

const postSchema = basePostSchema
  .refine((data) => Boolean(data.content?.trim()) || data.media.length > 0, {
    message: "Bài viết cần có nội dung hoặc tệp đính kèm",
  })
  .refine((data) => data.privacy !== "SPECIFIC" || data.specificUserIds.length > 0, {
    message: "Hãy chọn người được xem bài viết",
  });

const postInclude = (viewerId) => ({
  author: { select: publicUserSelect },
  media: { orderBy: { order: "asc" } },
  tags: { include: { user: { select: publicUserSelect } } },
  reactions: { where: { userId: viewerId }, select: { type: true } },
  savedBy: { where: { userId: viewerId }, select: { id: true } },
  originalPost: {
    include: {
      author: { select: publicUserSelect },
      media: { orderBy: { order: "asc" } },
    },
  },
});

const serializePost = (post) => ({
  ...post,
  excludedUserIds: parseIdList(post.excludedUserIds),
  specificUserIds: parseIdList(post.specificUserIds),
  viewerReaction: post.reactions?.[0]?.type ?? null,
  isSaved: Boolean(post.savedBy?.length),
  reactions: undefined,
  savedBy: undefined,
});

const findVisiblePost = async (postId, viewerId) => {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    include: postInclude(viewerId),
  });
  if (!(await canViewPost(prisma, post, viewerId))) {
    throw new ApiError(404, "Không tìm thấy bài viết hoặc bạn không có quyền xem");
  }
  return post;
};

router.get(
  "/feed",
  asyncHandler(async (req, res) => {
    const { cursor, limit } = cursorParams(req.query, 10, 30);
    const [friendships, follows, blocks, hidden] = await Promise.all([
      prisma.friendship.findMany({
        where: {
          status: "ACCEPTED",
          OR: [{ requesterId: req.user.id }, { addresseeId: req.user.id }],
        },
        select: { requesterId: true, addresseeId: true },
      }),
      prisma.follow.findMany({
        where: { followerId: req.user.id },
        select: { followingId: true },
      }),
      prisma.block.findMany({
        where: { OR: [{ blockerId: req.user.id }, { blockedId: req.user.id }] },
        select: { blockerId: true, blockedId: true },
      }),
      prisma.hiddenPost.findMany({
        where: { userId: req.user.id },
        select: { postId: true },
      }),
    ]);
    const friendIds = friendships.map((item) =>
      item.requesterId === req.user.id ? item.addresseeId : item.requesterId,
    );
    const followedIds = follows.map((item) => item.followingId);
    const blockedIds = blocks.map((item) =>
      item.blockerId === req.user.id ? item.blockedId : item.blockerId,
    );
    const candidates = await prisma.post.findMany({
      where: {
        deletedAt: null,
        id: { notIn: hidden.map((item) => item.postId) },
        authorId: { notIn: blockedIds },
        groupPosts: { none: {} },
        OR: [
          { authorId: req.user.id },
          {
            authorId: { in: friendIds },
            privacy: { in: ["PUBLIC", "FRIENDS", "FRIENDS_EXCEPT"] },
          },
          { authorId: { in: followedIds }, privacy: "PUBLIC" },
          { privacy: "SPECIFIC" },
        ],
      },
      include: postInclude(req.user.id),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit * 5,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const visible = [];
    for (const post of candidates) {
      if (await canViewPost(prisma, post, req.user.id)) visible.push(post);
      if (visible.length > limit) break;
    }
    const hasMore = visible.length > limit || candidates.length === limit * 5;
    const items = visible.slice(0, limit);
    return sendSuccess(res, {
      data: items.map(serializePost),
      meta: {
        limit,
        hasMore,
        nextCursor: hasMore ? (items.at(-1)?.id ?? candidates.at(-1)?.id) : null,
      },
    });
  }),
);

router.get(
  "/saved",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req.query);
    const [records, total] = await Promise.all([
      prisma.savedPost.findMany({
        where: { userId: req.user.id, post: { deletedAt: null } },
        include: { post: { include: postInclude(req.user.id) } },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.savedPost.count({ where: { userId: req.user.id, post: { deletedAt: null } } }),
    ]);
    return sendSuccess(res, {
      data: records.map((item) => serializePost(item.post)),
      meta: { page, limit, total },
    });
  }),
);

router.get(
  "/user/:userId",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req.query);
    const authorId = req.params.userId;
    const posts = await prisma.post.findMany({
      where: { authorId, deletedAt: null, groupPosts: { none: {} } },
      include: postInclude(req.user.id),
      orderBy: { createdAt: "desc" },
    });
    const visible = [];
    for (const post of posts) {
      if (await canViewPost(prisma, post, req.user.id)) visible.push(post);
    }
    return sendSuccess(res, {
      data: visible.slice(skip, skip + limit).map(serializePost),
      meta: { page, limit, total: visible.length },
    });
  }),
);

router.get(
  "/search",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req.query);
    const q = String(req.query.q ?? "").trim();
    if (q.length < 2) return sendSuccess(res, { data: [], meta: { page, limit, total: 0 } });
    const base = {
      deletedAt: null,
      privacy: "PUBLIC",
      content: { contains: q },
    };
    const [posts, total] = await Promise.all([
      prisma.post.findMany({
        where: base,
        include: postInclude(req.user.id),
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.post.count({ where: base }),
    ]);
    const visible = [];
    for (const post of posts) {
      if (await canViewPost(prisma, post, req.user.id)) visible.push(serializePost(post));
    }
    return sendSuccess(res, { data: visible, meta: { page, limit, total } });
  }),
);

router.post(
  "/",
  validate(postSchema),
  asyncHandler(async (req, res) => {
    const {
      media,
      taggedUserIds,
      content,
      excludedUserIds,
      specificUserIds,
      ...data
    } = req.body;
    const post = await prisma.$transaction(async (tx) => {
      const created = await tx.post.create({
        data: {
          ...data,
          content: content ? cleanText(content) : null,
          excludedUserIds: serializeIdList(excludedUserIds),
          specificUserIds: serializeIdList(specificUserIds),
          authorId: req.user.id,
          media: {
            create: media.map((item, index) => ({ ...item, order: index })),
          },
          tags: {
            create: taggedUserIds
              .filter((id) => id !== req.user.id)
              .map((userId) => ({ userId })),
          },
        },
        include: postInclude(req.user.id),
      });
      return created;
    });
    await Promise.all(
      taggedUserIds
        .filter((id) => id !== req.user.id)
        .map((recipientId) =>
          createNotification({
            recipientId,
            actorId: req.user.id,
            type: "USER_TAGGED",
            entityType: "POST",
            entityId: post.id,
            message: `${req.user.fullName} đã gắn thẻ bạn trong một bài viết`,
            url: `/posts/${post.id}`,
          }),
        ),
    );
    return sendSuccess(res, {
      status: 201,
      message: "Đã đăng bài viết",
      data: serializePost(post),
    });
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const post = await findVisiblePost(req.params.id, req.user.id);
    return sendSuccess(res, { data: serializePost(post) });
  }),
);

router.patch(
  "/:id",
  validate(
    basePostSchema
      .omit({ media: true, taggedUserIds: true })
      .partial()
      .refine((data) => Object.keys(data).length > 0, "Không có dữ liệu cập nhật"),
  ),
  asyncHandler(async (req, res) => {
    const existing = await prisma.post.findUnique({ where: { id: req.params.id } });
    if (!existing || existing.authorId !== req.user.id || existing.deletedAt) {
      throw new ApiError(403, "Bạn không thể sửa bài viết này");
    }
    const post = await prisma.post.update({
      where: { id: existing.id },
      data: {
        ...req.body,
        ...(req.body.excludedUserIds !== undefined
          ? { excludedUserIds: serializeIdList(req.body.excludedUserIds) }
          : {}),
        ...(req.body.specificUserIds !== undefined
          ? { specificUserIds: serializeIdList(req.body.specificUserIds) }
          : {}),
        ...(req.body.content !== undefined
          ? { content: req.body.content ? cleanText(req.body.content) : null }
          : {}),
      },
      include: postInclude(req.user.id),
    });
    return sendSuccess(res, { message: "Đã cập nhật bài viết", data: serializePost(post) });
  }),
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const post = await prisma.post.findUnique({ where: { id: req.params.id } });
    const canModerate = ["ADMIN", "MODERATOR"].includes(req.user.role);
    if (!post || (post.authorId !== req.user.id && !canModerate)) {
      throw new ApiError(403, "Bạn không thể xóa bài viết này");
    }
    await prisma.post.update({ where: { id: post.id }, data: { deletedAt: new Date() } });
    return sendSuccess(res, { message: "Đã xóa bài viết" });
  }),
);

router.put(
  "/:id/reactions",
  validate(z.object({ type: z.enum(["LIKE", "LOVE", "HAHA", "WOW", "SAD", "ANGRY"]) })),
  asyncHandler(async (req, res) => {
    const post = await findVisiblePost(req.params.id, req.user.id);
    const existing = await prisma.postReaction.findUnique({
      where: { postId_userId: { postId: post.id, userId: req.user.id } },
    });
    const reaction = await prisma.$transaction(async (tx) => {
      const result = await tx.postReaction.upsert({
        where: { postId_userId: { postId: post.id, userId: req.user.id } },
        update: { type: req.body.type },
        create: { postId: post.id, userId: req.user.id, type: req.body.type },
      });
      if (!existing) {
        await tx.post.update({
          where: { id: post.id },
          data: { reactionCount: { increment: 1 } },
        });
      }
      return result;
    });
    await createNotification({
      recipientId: post.authorId,
      actorId: req.user.id,
      type: "POST_REACTION",
      entityType: "POST",
      entityId: post.id,
      message: `${req.user.fullName} đã bày tỏ cảm xúc về bài viết của bạn`,
      url: `/posts/${post.id}`,
    });
    return sendSuccess(res, { data: reaction });
  }),
);

router.delete(
  "/:id/reactions",
  asyncHandler(async (req, res) => {
    await findVisiblePost(req.params.id, req.user.id);
    const result = await prisma.postReaction.deleteMany({
      where: { postId: req.params.id, userId: req.user.id },
    });
    if (result.count) {
      await prisma.post.update({
        where: { id: req.params.id },
        data: { reactionCount: { decrement: 1 } },
      });
    }
    return sendSuccess(res, { message: "Đã gỡ cảm xúc" });
  }),
);

router.get(
  "/:id/reactions",
  asyncHandler(async (req, res) => {
    await findVisiblePost(req.params.id, req.user.id);
    const { page, limit, skip } = pageParams(req.query);
    const where = { postId: req.params.id };
    const [reactions, total] = await Promise.all([
      prisma.postReaction.findMany({
        where,
        include: { user: { select: publicUserSelect } },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.postReaction.count({ where }),
    ]);
    return sendSuccess(res, { data: reactions, meta: { page, limit, total } });
  }),
);

router.post(
  "/:id/save",
  asyncHandler(async (req, res) => {
    await findVisiblePost(req.params.id, req.user.id);
    const saved = await prisma.savedPost.upsert({
      where: { userId_postId: { userId: req.user.id, postId: req.params.id } },
      update: {},
      create: { userId: req.user.id, postId: req.params.id },
    });
    return sendSuccess(res, { status: 201, message: "Đã lưu bài viết", data: saved });
  }),
);

router.delete(
  "/:id/save",
  asyncHandler(async (req, res) => {
    await prisma.savedPost.deleteMany({ where: { userId: req.user.id, postId: req.params.id } });
    return sendSuccess(res, { message: "Đã bỏ lưu bài viết" });
  }),
);

router.post(
  "/:id/share",
  validate(z.object({ content: z.string().max(2000).optional(), privacy: z.enum(["PUBLIC", "FRIENDS", "ONLY_ME"]).default("PUBLIC") })),
  asyncHandler(async (req, res) => {
    const original = await findVisiblePost(req.params.id, req.user.id);
    if (original.privacy === "ONLY_ME") throw new ApiError(403, "Không thể chia sẻ bài viết này");
    const shared = await prisma.$transaction(async (tx) => {
      const created = await tx.post.create({
        data: {
          authorId: req.user.id,
          content: req.body.content ? cleanText(req.body.content) : null,
          privacy: req.body.privacy,
          originalPostId: original.id,
        },
        include: postInclude(req.user.id),
      });
      await tx.sharedPost.create({
        data: {
          userId: req.user.id,
          originalPostId: original.id,
          sharedPostId: created.id,
        },
      });
      await tx.post.update({
        where: { id: original.id },
        data: { shareCount: { increment: 1 } },
      });
      return created;
    });
    await createNotification({
      recipientId: original.authorId,
      actorId: req.user.id,
      type: "POST_SHARED",
      entityType: "POST",
      entityId: shared.id,
      message: `${req.user.fullName} đã chia sẻ bài viết của bạn`,
      url: `/posts/${shared.id}`,
    });
    return sendSuccess(res, { status: 201, message: "Đã chia sẻ bài viết", data: serializePost(shared) });
  }),
);

router.post(
  "/:id/hide",
  asyncHandler(async (req, res) => {
    await prisma.hiddenPost.upsert({
      where: { userId_postId: { userId: req.user.id, postId: req.params.id } },
      update: {},
      create: { userId: req.user.id, postId: req.params.id },
    });
    return sendSuccess(res, { message: "Bài viết đã được ẩn khỏi bảng tin" });
  }),
);

router.post(
  "/:id/report",
  validate(z.object({ reason: z.string().min(3).max(120), details: z.string().max(1000).optional() })),
  asyncHandler(async (req, res) => {
    const post = await findVisiblePost(req.params.id, req.user.id);
    const report = await prisma.report.create({
      data: {
        reporterId: req.user.id,
        targetType: "POST",
        targetId: post.id,
        postId: post.id,
        reason: cleanText(req.body.reason),
        details: req.body.details ? cleanText(req.body.details) : null,
      },
    });
    return sendSuccess(res, { status: 201, message: "Đã gửi báo cáo", data: report });
  }),
);

export default router;
