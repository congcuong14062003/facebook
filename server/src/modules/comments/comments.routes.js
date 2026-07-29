import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { authenticate } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { ApiError } from "../../utils/api-error.js";
import { sendSuccess } from "../../utils/response.js";
import { cleanText, publicUserSelect } from "../../utils/security.js";
import { canViewPost } from "../../utils/privacy.js";
import { cursorParams } from "../../utils/pagination.js";
import { createNotification } from "../../services/notification.service.js";

const router = Router();
router.use(authenticate);

const commentInclude = (viewerId) => ({
  author: { select: publicUserSelect },
  reactions: { where: { userId: viewerId }, select: { type: true } },
});

const serializeComment = (comment) => ({
  ...comment,
  viewerReaction: comment.reactions?.[0]?.type ?? null,
  reactions: undefined,
});

const visiblePost = async (postId, viewerId) => {
  const post = await prisma.post.findUnique({ where: { id: postId } });
  if (!(await canViewPost(prisma, post, viewerId))) {
    throw new ApiError(404, "Không tìm thấy bài viết");
  }
  return post;
};

router.get(
  "/posts/:postId/comments",
  asyncHandler(async (req, res) => {
    await visiblePost(req.params.postId, req.user.id);
    const { cursor, limit } = cursorParams(req.query, 10, 30);
    const comments = await prisma.comment.findMany({
      where: { postId: req.params.postId, parentId: null, deletedAt: null },
      include: commentInclude(req.user.id),
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const hasMore = comments.length > limit;
    const items = comments.slice(0, limit);
    return sendSuccess(res, {
      data: items.map(serializeComment),
      meta: { limit, hasMore, nextCursor: hasMore ? items.at(-1)?.id : null },
    });
  }),
);

router.get(
  "/comments/:commentId/replies",
  asyncHandler(async (req, res) => {
    const parent = await prisma.comment.findUnique({ where: { id: req.params.commentId } });
    if (!parent) throw new ApiError(404, "Không tìm thấy bình luận");
    await visiblePost(parent.postId, req.user.id);
    const { cursor, limit } = cursorParams(req.query, 10, 30);
    const replies = await prisma.comment.findMany({
      where: { parentId: parent.id, deletedAt: null },
      include: commentInclude(req.user.id),
      orderBy: { createdAt: "asc" },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const hasMore = replies.length > limit;
    const items = replies.slice(0, limit);
    return sendSuccess(res, {
      data: items.map(serializeComment),
      meta: { limit, hasMore, nextCursor: hasMore ? items.at(-1)?.id : null },
    });
  }),
);

router.post(
  "/posts/:postId/comments",
  validate(
    z
      .object({
        content: z.string().max(5000).nullable().optional(),
        parentId: z.string().nullable().optional(),
        mediaUrl: z.string().max(1000).nullable().optional(),
        mediaType: z.enum(["IMAGE", "GIF"]).nullable().optional(),
      })
      .refine((data) => Boolean(data.content?.trim()) || Boolean(data.mediaUrl), {
        message: "Bình luận cần có nội dung hoặc ảnh",
      }),
  ),
  asyncHandler(async (req, res) => {
    const post = await visiblePost(req.params.postId, req.user.id);
    let parent;
    if (req.body.parentId) {
      parent = await prisma.comment.findUnique({ where: { id: req.body.parentId } });
      if (!parent || parent.postId !== post.id) throw new ApiError(400, "Bình luận cha không hợp lệ");
    }
    const comment = await prisma.$transaction(async (tx) => {
      const created = await tx.comment.create({
        data: {
          postId: post.id,
          authorId: req.user.id,
          parentId: parent?.id,
          content: req.body.content ? cleanText(req.body.content) : null,
          mediaUrl: req.body.mediaUrl,
          mediaType: req.body.mediaType,
        },
        include: commentInclude(req.user.id),
      });
      await tx.post.update({
        where: { id: post.id },
        data: { commentCount: { increment: 1 } },
      });
      if (parent) {
        await tx.comment.update({
          where: { id: parent.id },
          data: { replyCount: { increment: 1 } },
        });
      }
      return created;
    });
    const recipientId = parent ? parent.authorId : post.authorId;
    await createNotification({
      recipientId,
      actorId: req.user.id,
      type: parent ? "COMMENT_REPLY" : "POST_COMMENT",
      entityType: "POST",
      entityId: post.id,
      message: parent
        ? `${req.user.fullName} đã trả lời bình luận của bạn`
        : `${req.user.fullName} đã bình luận bài viết của bạn`,
      url: `/posts/${post.id}`,
    });
    return sendSuccess(res, {
      status: 201,
      message: "Đã thêm bình luận",
      data: serializeComment(comment),
    });
  }),
);

router.patch(
  "/comments/:id",
  validate(z.object({ content: z.string().min(1).max(5000) })),
  asyncHandler(async (req, res) => {
    const comment = await prisma.comment.findUnique({ where: { id: req.params.id } });
    if (!comment || comment.authorId !== req.user.id || comment.deletedAt) {
      throw new ApiError(403, "Bạn không thể sửa bình luận này");
    }
    const updated = await prisma.comment.update({
      where: { id: comment.id },
      data: { content: cleanText(req.body.content) },
      include: commentInclude(req.user.id),
    });
    return sendSuccess(res, { message: "Đã sửa bình luận", data: serializeComment(updated) });
  }),
);

router.delete(
  "/comments/:id",
  asyncHandler(async (req, res) => {
    const comment = await prisma.comment.findUnique({ where: { id: req.params.id } });
    if (
      !comment ||
      (comment.authorId !== req.user.id && !["ADMIN", "MODERATOR"].includes(req.user.role))
    ) {
      throw new ApiError(403, "Bạn không thể xóa bình luận này");
    }
    await prisma.$transaction([
      prisma.comment.update({ where: { id: comment.id }, data: { deletedAt: new Date() } }),
      prisma.post.update({
        where: { id: comment.postId },
        data: { commentCount: { decrement: 1 } },
      }),
      ...(comment.parentId
        ? [
            prisma.comment.update({
              where: { id: comment.parentId },
              data: { replyCount: { decrement: 1 } },
            }),
          ]
        : []),
    ]);
    return sendSuccess(res, { message: "Đã xóa bình luận" });
  }),
);

router.put(
  "/comments/:id/reaction",
  validate(z.object({ type: z.enum(["LIKE", "LOVE", "HAHA", "WOW", "SAD", "ANGRY"]) })),
  asyncHandler(async (req, res) => {
    const comment = await prisma.comment.findUnique({ where: { id: req.params.id } });
    if (!comment) throw new ApiError(404, "Không tìm thấy bình luận");
    await visiblePost(comment.postId, req.user.id);
    const existing = await prisma.commentReaction.findUnique({
      where: { commentId_userId: { commentId: comment.id, userId: req.user.id } },
    });
    const reaction = await prisma.$transaction(async (tx) => {
      const result = await tx.commentReaction.upsert({
        where: { commentId_userId: { commentId: comment.id, userId: req.user.id } },
        update: { type: req.body.type },
        create: { commentId: comment.id, userId: req.user.id, type: req.body.type },
      });
      if (!existing) {
        await tx.comment.update({
          where: { id: comment.id },
          data: { reactionCount: { increment: 1 } },
        });
      }
      return result;
    });
    return sendSuccess(res, { data: reaction });
  }),
);

export default router;

