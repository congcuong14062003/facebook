import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { env } from "../../config/env.js";
import { authenticate } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { ApiError } from "../../utils/api-error.js";
import { sendSuccess } from "../../utils/response.js";
import { cleanText, hashToken, randomToken } from "../../utils/security.js";
import {
  createRefreshToken,
  refreshCookieOptions,
  rotateRefreshToken,
  signAccessToken,
} from "../../services/token.service.js";
import {
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "../../services/mail.service.js";

const router = Router();
const passwordSchema = z
  .string()
  .min(8, "Mật khẩu cần ít nhất 8 ký tự")
  .regex(/[A-Z]/, "Mật khẩu cần ít nhất một chữ hoa")
  .regex(/[a-z]/, "Mật khẩu cần ít nhất một chữ thường")
  .regex(/\d/, "Mật khẩu cần ít nhất một chữ số");

const authUserSelect = {
  id: true,
  email: true,
  username: true,
  fullName: true,
  dateOfBirth: true,
  role: true,
  emailVerifiedAt: true,
  isOnline: true,
  lastActiveAt: true,
  profile: true,
};

const slugifyUsername = (value) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 20) || "member";

const uniqueUsername = async (fullName) => {
  const base = slugifyUsername(fullName);
  let candidate = base;
  let suffix = 0;
  while (await prisma.user.findUnique({ where: { username: candidate }, select: { id: true } })) {
    suffix += 1;
    candidate = `${base}${suffix}`;
  }
  return candidate;
};

const issueSession = async (res, user, req, message) => {
  const refreshToken = await createRefreshToken(user.id, req);
  res.cookie("refreshToken", refreshToken, refreshCookieOptions);
  return sendSuccess(res, {
    message,
    data: {
      user,
      accessToken: signAccessToken(user),
      refreshToken,
    },
  });
};

router.post(
  "/register",
  validate(
    z.object({
      fullName: z.string().min(2).max(80),
      email: z.string().email(),
      password: passwordSchema,
      dateOfBirth: z.coerce.date().max(new Date()),
    }),
  ),
  asyncHandler(async (req, res) => {
    const email = req.body.email.toLowerCase();
    if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new ApiError(409, "Email đã được sử dụng");
    }
    const verifyToken = randomToken();
    const user = await prisma.user.create({
      data: {
        fullName: cleanText(req.body.fullName),
        email,
        passwordHash: await bcrypt.hash(req.body.password, 12),
        dateOfBirth: req.body.dateOfBirth,
        username: await uniqueUsername(req.body.fullName),
        emailVerifyTokenHash: hashToken(verifyToken),
        profile: { create: {} },
      },
      select: authUserSelect,
    });
    const payload =
      env.NODE_ENV === "production"
        ? { user }
        : { user, verificationToken: verifyToken };
    await sendVerificationEmail(user, verifyToken);
    const refreshToken = await createRefreshToken(user.id, req);
    res.cookie("refreshToken", refreshToken, refreshCookieOptions);
    return sendSuccess(res, {
      status: 201,
      message: "Đăng ký thành công. Hãy xác thực email của bạn.",
      data: { ...payload, accessToken: signAccessToken(user), refreshToken },
    });
  }),
);

router.post(
  "/login",
  validate(z.object({ email: z.string().email(), password: z.string().min(1) })),
  asyncHandler(async (req, res) => {
    const userRecord = await prisma.user.findUnique({
      where: { email: req.body.email.toLowerCase() },
    });
    if (!userRecord || !(await bcrypt.compare(req.body.password, userRecord.passwordHash))) {
      throw new ApiError(401, "Email hoặc mật khẩu không đúng");
    }
    if (userRecord.status !== "ACTIVE") {
      throw new ApiError(403, "Tài khoản hiện không hoạt động");
    }
    const user = await prisma.user.update({
      where: { id: userRecord.id },
      data: { isOnline: true, lastActiveAt: new Date() },
      select: authUserSelect,
    });
    return issueSession(res, user, req, "Đăng nhập thành công");
  }),
);

router.post(
  "/refresh",
  asyncHandler(async (req, res) => {
    const raw = req.cookies.refreshToken ?? req.body.refreshToken;
    if (!raw) throw new ApiError(401, "Thiếu refresh token");
    const session = await rotateRefreshToken(raw, req);
    if (!session) throw new ApiError(401, "Refresh token không hợp lệ");
    res.cookie("refreshToken", session.refreshToken, refreshCookieOptions);
    return sendSuccess(res, { message: "Đã làm mới phiên đăng nhập", data: session });
  }),
);

router.post(
  "/logout",
  asyncHandler(async (req, res) => {
    const raw = req.cookies.refreshToken ?? req.body.refreshToken;
    if (raw) {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashToken(raw), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    res.clearCookie("refreshToken", refreshCookieOptions);
    return sendSuccess(res, { message: "Đã đăng xuất" });
  }),
);

router.post(
  "/verify-email",
  validate(z.object({ token: z.string().min(20) })),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findFirst({
      where: { emailVerifyTokenHash: hashToken(req.body.token) },
    });
    if (!user) throw new ApiError(400, "Mã xác thực không hợp lệ");
    await prisma.user.update({
      where: { id: user.id },
      data: { emailVerifiedAt: new Date(), emailVerifyTokenHash: null },
    });
    return sendSuccess(res, { message: "Email đã được xác thực" });
  }),
);

router.post(
  "/forgot-password",
  validate(z.object({ email: z.string().email() })),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { email: req.body.email.toLowerCase() },
    });
    let resetToken;
    if (user?.status === "ACTIVE") {
      resetToken = randomToken();
      await prisma.user.update({
        where: { id: user.id },
        data: {
          passwordResetHash: hashToken(resetToken),
          passwordResetExpires: new Date(Date.now() + 30 * 60 * 1000),
        },
      });
      await sendPasswordResetEmail(user, resetToken);
    }
    return sendSuccess(res, {
      message: "Nếu email tồn tại, hướng dẫn đặt lại mật khẩu đã được tạo.",
      data: env.NODE_ENV !== "production" && resetToken ? { resetToken } : null,
    });
  }),
);

router.post(
  "/reset-password",
  validate(z.object({ token: z.string().min(20), password: passwordSchema })),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findFirst({
      where: {
        passwordResetHash: hashToken(req.body.token),
        passwordResetExpires: { gt: new Date() },
      },
    });
    if (!user) throw new ApiError(400, "Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn");
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: await bcrypt.hash(req.body.password, 12),
          passwordResetHash: null,
          passwordResetExpires: null,
        },
      }),
      prisma.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    return sendSuccess(res, { message: "Đã đặt lại mật khẩu" });
  }),
);

router.post(
  "/change-password",
  authenticate,
  validate(z.object({ currentPassword: z.string(), newPassword: passwordSchema })),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) {
      throw new ApiError(400, "Mật khẩu hiện tại không đúng");
    }
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await bcrypt.hash(req.body.newPassword, 12) },
      }),
      prisma.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    return sendSuccess(res, { message: "Đã đổi mật khẩu. Hãy đăng nhập lại." });
  }),
);

router.get(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: authUserSelect });
    return sendSuccess(res, { data: user });
  }),
);

export default router;
