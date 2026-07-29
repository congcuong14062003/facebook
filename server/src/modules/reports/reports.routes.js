import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { authenticate } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { sendSuccess } from "../../utils/response.js";
import { cleanText } from "../../utils/security.js";

const router = Router();
router.use(authenticate);

router.post(
  "/",
  validate(
    z.object({
      targetType: z.enum(["USER", "POST", "COMMENT", "MESSAGE", "GROUP"]),
      targetId: z.string(),
      reason: z.string().min(3).max(120),
      details: z.string().max(1000).optional(),
    }),
  ),
  asyncHandler(async (req, res) => {
    const report = await prisma.report.create({
      data: {
        reporterId: req.user.id,
        targetType: req.body.targetType,
        targetId: req.body.targetId,
        reason: cleanText(req.body.reason),
        details: req.body.details ? cleanText(req.body.details) : null,
        ...(req.body.targetType === "POST" ? { postId: req.body.targetId } : {}),
        ...(req.body.targetType === "COMMENT" ? { commentId: req.body.targetId } : {}),
      },
    });
    return sendSuccess(res, { status: 201, message: "Đã gửi báo cáo", data: report });
  }),
);

router.get(
  "/mine",
  asyncHandler(async (req, res) => {
    const reports = await prisma.report.findMany({
      where: { reporterId: req.user.id },
      orderBy: { createdAt: "desc" },
    });
    return sendSuccess(res, { data: reports });
  }),
);

export default router;

