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
import { createNotification } from "../../services/notification.service.js";

const router = Router();
router.use(authenticate);

const slugify = (value) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);

const uniqueSlug = async (name) => {
  const base = slugify(name) || "nhom";
  let slug = base;
  let index = 1;
  while (await prisma.group.findUnique({ where: { slug }, select: { id: true } })) {
    index += 1;
    slug = `${base}-${index}`;
  }
  return slug;
};

const membership = (groupId, userId) =>
  prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
  });

const requireManagement = async (groupId, userId) => {
  const member = await membership(groupId, userId);
  if (!member || member.status !== "ACTIVE" || !["OWNER", "ADMIN", "MODERATOR"].includes(member.role)) {
    throw new ApiError(403, "Bạn không có quyền quản lý nhóm");
  }
  return member;
};

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req.query, 12, 30);
    const q = String(req.query.q ?? "").trim();
    const where = {
      deletedAt: null,
      ...(q ? { name: { contains: q } } : {}),
      OR: [
        { privacy: "PUBLIC" },
        { members: { some: { userId: req.user.id, status: "ACTIVE" } } },
      ],
    };
    const [groups, total] = await Promise.all([
      prisma.group.findMany({
        where,
        include: {
          _count: { select: { members: { where: { status: "ACTIVE" } }, posts: true } },
          members: { where: { userId: req.user.id }, select: { role: true, status: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.group.count({ where }),
    ]);
    return sendSuccess(res, { data: groups, meta: { page, limit, total } });
  }),
);

router.post(
  "/",
  validate(
    z.object({
      name: z.string().min(3).max(100),
      description: z.string().max(3000).optional(),
      privacy: z.enum(["PUBLIC", "PRIVATE"]).default("PUBLIC"),
      avatarUrl: z.string().max(1000).optional(),
      coverUrl: z.string().max(1000).optional(),
    }),
  ),
  asyncHandler(async (req, res) => {
    const group = await prisma.group.create({
      data: {
        ...req.body,
        name: cleanText(req.body.name),
        description: req.body.description ? cleanText(req.body.description) : null,
        slug: await uniqueSlug(req.body.name),
        ownerId: req.user.id,
        members: {
          create: {
            userId: req.user.id,
            role: "OWNER",
            status: "ACTIVE",
            joinedAt: new Date(),
          },
        },
      },
      include: { members: true },
    });
    return sendSuccess(res, { status: 201, message: "Đã tạo nhóm", data: group });
  }),
);

router.get(
  "/:slug",
  asyncHandler(async (req, res) => {
    const group = await prisma.group.findUnique({
      where: { slug: req.params.slug, deletedAt: null },
      include: {
        owner: { select: publicUserSelect },
        members: {
          where: { status: "ACTIVE" },
          include: { user: { select: publicUserSelect } },
          take: 12,
        },
        _count: { select: { members: { where: { status: "ACTIVE" } }, posts: true } },
      },
    });
    if (!group) throw new ApiError(404, "Không tìm thấy nhóm");
    const viewerMembership = await membership(group.id, req.user.id);
    if (group.privacy === "PRIVATE" && viewerMembership?.status !== "ACTIVE") {
      return sendSuccess(res, {
        data: {
          id: group.id,
          name: group.name,
          slug: group.slug,
          description: group.description,
          privacy: group.privacy,
          avatarUrl: group.avatarUrl,
          coverUrl: group.coverUrl,
          _count: group._count,
          viewerMembership,
        },
      });
    }
    return sendSuccess(res, { data: { ...group, viewerMembership } });
  }),
);

router.post(
  "/:id/join",
  asyncHandler(async (req, res) => {
    const group = await prisma.group.findUnique({ where: { id: req.params.id, deletedAt: null } });
    if (!group) throw new ApiError(404, "Không tìm thấy nhóm");
    const status = group.privacy === "PUBLIC" ? "ACTIVE" : "PENDING";
    const member = await prisma.groupMember.upsert({
      where: { groupId_userId: { groupId: group.id, userId: req.user.id } },
      update: { status, joinedAt: status === "ACTIVE" ? new Date() : null },
      create: {
        groupId: group.id,
        userId: req.user.id,
        status,
        joinedAt: status === "ACTIVE" ? new Date() : null,
      },
    });
    if (status === "PENDING") {
      await createNotification({
        recipientId: group.ownerId,
        actorId: req.user.id,
        type: "GROUP_JOIN_REQUEST",
        entityType: "GROUP",
        entityId: group.id,
        message: `${req.user.fullName} muốn tham gia nhóm ${group.name}`,
        url: `/groups/${group.slug}`,
      });
    }
    return sendSuccess(res, {
      message: status === "ACTIVE" ? "Đã tham gia nhóm" : "Đã gửi yêu cầu tham gia",
      data: member,
    });
  }),
);

router.delete(
  "/:id/leave",
  asyncHandler(async (req, res) => {
    const member = await membership(req.params.id, req.user.id);
    if (!member) throw new ApiError(404, "Bạn chưa tham gia nhóm");
    if (member.role === "OWNER") throw new ApiError(400, "Chủ nhóm không thể rời nhóm");
    await prisma.groupMember.delete({ where: { id: member.id } });
    return sendSuccess(res, { message: "Đã rời nhóm" });
  }),
);

router.get(
  "/:id/requests",
  asyncHandler(async (req, res) => {
    await requireManagement(req.params.id, req.user.id);
    const requests = await prisma.groupMember.findMany({
      where: { groupId: req.params.id, status: "PENDING" },
      include: { user: { select: publicUserSelect } },
      orderBy: { createdAt: "asc" },
    });
    return sendSuccess(res, { data: requests });
  }),
);

router.patch(
  "/:id/requests/:memberId/:action",
  asyncHandler(async (req, res) => {
    await requireManagement(req.params.id, req.user.id);
    const status = req.params.action === "approve" ? "ACTIVE" : "BANNED";
    if (!["approve", "reject"].includes(req.params.action)) throw new ApiError(400, "Thao tác không hợp lệ");
    const member = await prisma.groupMember.update({
      where: { id: req.params.memberId, groupId: req.params.id },
      data: { status, joinedAt: status === "ACTIVE" ? new Date() : null },
    });
    return sendSuccess(res, { message: status === "ACTIVE" ? "Đã duyệt thành viên" : "Đã từ chối yêu cầu", data: member });
  }),
);

router.post(
  "/:id/invite/:userId",
  asyncHandler(async (req, res) => {
    const inviter = await membership(req.params.id, req.user.id);
    if (!inviter || inviter.status !== "ACTIVE") throw new ApiError(403, "Bạn chưa tham gia nhóm");
    const group = await prisma.group.findUnique({ where: { id: req.params.id } });
    const member = await prisma.groupMember.upsert({
      where: { groupId_userId: { groupId: group.id, userId: req.params.userId } },
      update: {},
      create: { groupId: group.id, userId: req.params.userId, status: "PENDING" },
    });
    await createNotification({
      recipientId: req.params.userId,
      actorId: req.user.id,
      type: "GROUP_INVITE",
      entityType: "GROUP",
      entityId: group.id,
      message: `${req.user.fullName} đã mời bạn vào nhóm ${group.name}`,
      url: `/groups/${group.slug}`,
    });
    return sendSuccess(res, { message: "Đã gửi lời mời vào nhóm", data: member });
  }),
);

router.get(
  "/:id/posts",
  asyncHandler(async (req, res) => {
    const group = await prisma.group.findUnique({ where: { id: req.params.id, deletedAt: null } });
    if (!group) throw new ApiError(404, "Không tìm thấy nhóm");
    const viewer = await membership(group.id, req.user.id);
    if (group.privacy === "PRIVATE" && viewer?.status !== "ACTIVE") {
      throw new ApiError(403, "Hãy tham gia nhóm để xem bài viết");
    }
    const { page, limit, skip } = pageParams(req.query);
    const canManage = viewer && ["OWNER", "ADMIN", "MODERATOR"].includes(viewer.role);
    const where = {
      groupId: group.id,
      post: { deletedAt: null },
      ...(canManage ? {} : { status: "APPROVED" }),
    };
    const [records, total] = await Promise.all([
      prisma.groupPost.findMany({
        where,
        include: {
          post: {
            include: {
              author: { select: publicUserSelect },
              media: { orderBy: { order: "asc" } },
              reactions: { where: { userId: req.user.id }, select: { type: true } },
              savedBy: { where: { userId: req.user.id }, select: { id: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.groupPost.count({ where }),
    ]);
    const data = records.map((record) => ({
      ...record,
      post: {
        ...record.post,
        viewerReaction: record.post.reactions[0]?.type ?? null,
        isSaved: Boolean(record.post.savedBy.length),
        reactions: undefined,
        savedBy: undefined,
      },
    }));
    return sendSuccess(res, { data, meta: { page, limit, total } });
  }),
);

router.post(
  "/:id/posts",
  validate(
    z.object({
      content: z.string().min(1).max(10000),
      media: z
        .array(z.object({ url: z.string().min(1), type: z.enum(["IMAGE", "VIDEO", "FILE", "GIF"]) }))
        .max(10)
        .default([]),
    }),
  ),
  asyncHandler(async (req, res) => {
    const group = await prisma.group.findUnique({ where: { id: req.params.id, deletedAt: null } });
    const member = group ? await membership(group.id, req.user.id) : null;
    if (!group || member?.status !== "ACTIVE") throw new ApiError(403, "Bạn chưa tham gia nhóm");
    const canPublish = ["OWNER", "ADMIN", "MODERATOR"].includes(member.role);
    const record = await prisma.$transaction(async (tx) => {
      const post = await tx.post.create({
        data: {
          authorId: req.user.id,
          content: cleanText(req.body.content),
          privacy: "PUBLIC",
          media: {
            create: req.body.media.map((media, order) => ({ ...media, order })),
          },
        },
      });
      return tx.groupPost.create({
        data: {
          groupId: group.id,
          postId: post.id,
          authorId: req.user.id,
          status: canPublish ? "APPROVED" : "PENDING",
        },
        include: { post: true },
      });
    });
    return sendSuccess(res, {
      status: 201,
      message: canPublish ? "Đã đăng bài trong nhóm" : "Bài viết đang chờ duyệt",
      data: record,
    });
  }),
);

router.patch(
  "/:id/posts/:groupPostId/:action",
  asyncHandler(async (req, res) => {
    await requireManagement(req.params.id, req.user.id);
    if (!["approve", "reject"].includes(req.params.action)) throw new ApiError(400, "Thao tác không hợp lệ");
    const record = await prisma.groupPost.update({
      where: { id: req.params.groupPostId, groupId: req.params.id },
      data: {
        status: req.params.action === "approve" ? "APPROVED" : "REJECTED",
        reviewedBy: req.user.id,
        reviewedAt: new Date(),
      },
    });
    return sendSuccess(res, { message: "Đã cập nhật trạng thái bài viết", data: record });
  }),
);

export default router;
