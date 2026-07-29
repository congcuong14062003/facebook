import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { authenticate, requireRole } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { ApiError } from "../../utils/api-error.js";
import { sendSuccess } from "../../utils/response.js";
import { pageParams } from "../../utils/pagination.js";
import { publicUserSelect, cleanText } from "../../utils/security.js";

const router = Router();
router.use(authenticate, requireRole("ADMIN", "MODERATOR"));

const logAction = (req, action, targetType, targetId, details) =>
  prisma.adminLog.create({
    data: {
      adminId: req.user.id,
      action,
      targetType,
      targetId,
      details,
      ipAddress: req.ip,
    },
  });

router.get(
  "/dashboard",
  asyncHandler(async (_req, res) => {
    const [users, posts, pendingReports, activeUsers, messages, groups] = await Promise.all([
      prisma.user.count({ where: { status: { not: "DELETED" } } }),
      prisma.post.count({ where: { deletedAt: null } }),
      prisma.report.count({ where: { status: { in: ["PENDING", "REVIEWING"] } } }),
      prisma.user.count({
        where: { status: "ACTIVE", lastActiveAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
      }),
      prisma.message.count({ where: { deletedAt: null } }),
      prisma.group.count({ where: { deletedAt: null } }),
    ]);
    return sendSuccess(res, { data: { users, posts, pendingReports, activeUsers, messages, groups } });
  }),
);

router.get(
  "/users",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req.query);
    const q = String(req.query.q ?? "").trim();
    const where = q
      ? {
          OR: [
            { fullName: { contains: q } },
            { email: { contains: q } },
            { username: { contains: q } },
          ],
        }
      : {};
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: { ...publicUserSelect, email: true, status: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.user.count({ where }),
    ]);
    return sendSuccess(res, { data: users, meta: { page, limit, total } });
  }),
);

router.patch(
  "/users/:id/status",
  validate(z.object({ status: z.enum(["ACTIVE", "SUSPENDED"]) })),
  asyncHandler(async (req, res) => {
    if (req.params.id === req.user.id && req.body.status !== "ACTIVE") {
      throw new ApiError(400, "Không thể tự khóa tài khoản quản trị");
    }
    const user = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: req.params.id },
        data: { status: req.body.status, isOnline: false },
        select: { ...publicUserSelect, status: true, email: true },
      });
      if (req.body.status === "SUSPENDED") {
        await tx.refreshToken.updateMany({
          where: { userId: req.params.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await tx.adminLog.create({
        data: {
          adminId: req.user.id,
          action: req.body.status === "ACTIVE" ? "UNSUSPEND_USER" : "SUSPEND_USER",
          targetType: "USER",
          targetId: req.params.id,
          details: { status: req.body.status },
          ipAddress: req.ip,
        },
      });
      return updated;
    });
    return sendSuccess(res, { message: "Đã cập nhật trạng thái tài khoản", data: user });
  }),
);

router.get(
  "/reports",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req.query);
    const status = req.query.status;
    const where = status ? { status } : {};
    const [reports, total] = await Promise.all([
      prisma.report.findMany({
        where,
        include: {
          reporter: { select: publicUserSelect },
          assignee: { select: publicUserSelect },
          post: { include: { author: { select: publicUserSelect } } },
          comment: { include: { author: { select: publicUserSelect } } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.report.count({ where }),
    ]);
    return sendSuccess(res, { data: reports, meta: { page, limit, total } });
  }),
);

router.patch(
  "/reports/:id",
  validate(
    z.object({
      status: z.enum(["REVIEWING", "RESOLVED", "DISMISSED"]),
      resolution: z.string().max(1000).optional(),
      removeContent: z.boolean().default(false),
    }),
  ),
  asyncHandler(async (req, res) => {
    const report = await prisma.report.findUnique({ where: { id: req.params.id } });
    if (!report) throw new ApiError(404, "Không tìm thấy báo cáo");
    const updated = await prisma.$transaction(async (tx) => {
      if (req.body.removeContent && report.postId) {
        await tx.post.update({ where: { id: report.postId }, data: { deletedAt: new Date() } });
      }
      if (req.body.removeContent && report.commentId) {
        await tx.comment.update({ where: { id: report.commentId }, data: { deletedAt: new Date() } });
      }
      const item = await tx.report.update({
        where: { id: report.id },
        data: {
          status: req.body.status,
          resolution: req.body.resolution ? cleanText(req.body.resolution) : null,
          assigneeId: req.user.id,
          resolvedAt: ["RESOLVED", "DISMISSED"].includes(req.body.status) ? new Date() : null,
        },
      });
      await tx.adminLog.create({
        data: {
          adminId: req.user.id,
          action: "REVIEW_REPORT",
          targetType: "REPORT",
          targetId: report.id,
          details: req.body,
          ipAddress: req.ip,
        },
      });
      return item;
    });
    return sendSuccess(res, { message: "Đã xử lý báo cáo", data: updated });
  }),
);

router.get(
  "/logs",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req.query);
    const [logs, total] = await Promise.all([
      prisma.adminLog.findMany({
        include: { admin: { select: publicUserSelect } },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.adminLog.count(),
    ]);
    return sendSuccess(res, { data: logs, meta: { page, limit, total } });
  }),
);

export default router;
