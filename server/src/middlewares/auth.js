import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { ApiError } from "../utils/api-error.js";

export const authenticate = async (req, _res, next) => {
  try {
    const header = req.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) throw new ApiError(401, "Bạn cần đăng nhập");

    const payload = jwt.verify(token, env.ACCESS_TOKEN_SECRET);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        username: true,
        fullName: true,
        role: true,
        status: true,
        profile: true,
      },
    });
    if (!user || user.status !== "ACTIVE") {
      throw new ApiError(401, "Tài khoản không khả dụng");
    }
    req.user = user;
    prisma.user
      .update({ where: { id: user.id }, data: { lastActiveAt: new Date() } })
      .catch(() => {});
    return next();
  } catch (error) {
    if (error instanceof ApiError) return next(error);
    return next(new ApiError(401, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn"));
  }
};

export const optionalAuthenticate = async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return next();
  try {
    const payload = jwt.verify(header.slice(7), env.ACCESS_TOKEN_SECRET);
    req.user = await prisma.user.findUnique({
      where: { id: payload.sub, status: "ACTIVE" },
      select: { id: true, role: true, username: true },
    });
  } catch {
    req.user = null;
  }
  return next();
};

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new ApiError(403, "Bạn không có quyền thực hiện thao tác này"));
  }
  return next();
};

