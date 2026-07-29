import { Router } from "express";
import { prisma } from "../../config/prisma.js";
import { authenticate } from "../../middlewares/auth.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { ApiError } from "../../utils/api-error.js";
import { sendSuccess } from "../../utils/response.js";
import { pageParams } from "../../utils/pagination.js";
import { publicUserSelect } from "../../utils/security.js";

const router = Router();
router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageParams(req.query);
    const where = { recipientId: req.user.id };
    const [items, total, unread] = await Promise.all([
      prisma.notification.findMany({
        where,
        include: { actor: { select: publicUserSelect } },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { ...where, readAt: null } }),
    ]);
    return sendSuccess(res, {
      data: items,
      meta: { page, limit, total, unread },
    });
  }),
);

router.patch(
  "/read-all",
  asyncHandler(async (req, res) => {
    await prisma.notification.updateMany({
      where: { recipientId: req.user.id, readAt: null },
      data: { readAt: new Date() },
    });
    return sendSuccess(res, { message: "Đã đọc tất cả thông báo" });
  }),
);

router.patch(
  "/:id/read",
  asyncHandler(async (req, res) => {
    const notification = await prisma.notification.findUnique({ where: { id: req.params.id } });
    if (!notification || notification.recipientId !== req.user.id) {
      throw new ApiError(404, "Không tìm thấy thông báo");
    }
    const updated = await prisma.notification.update({
      where: { id: notification.id },
      data: { readAt: notification.readAt ?? new Date() },
    });
    return sendSuccess(res, { data: updated });
  }),
);

export default router;

