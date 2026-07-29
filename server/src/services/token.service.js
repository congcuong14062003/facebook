import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { hashToken, randomToken } from "../utils/security.js";

const refreshDurationMs = env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000;

export const signAccessToken = (user) =>
  jwt.sign({ role: user.role, username: user.username }, env.ACCESS_TOKEN_SECRET, {
    subject: user.id,
    expiresIn: env.ACCESS_TOKEN_EXPIRES_IN,
  });

export const createRefreshToken = async (userId, request = {}) => {
  const raw = jwt.sign(
    { type: "refresh", jti: randomToken() },
    env.REFRESH_TOKEN_SECRET,
    {
      subject: userId,
      expiresIn: `${env.REFRESH_TOKEN_EXPIRES_DAYS}d`,
    },
  );
  await prisma.refreshToken.create({
    data: {
      tokenHash: hashToken(raw),
      userId,
      userAgent: request.headers?.["user-agent"]?.slice(0, 255),
      ipAddress: request.ip,
      expiresAt: new Date(Date.now() + refreshDurationMs),
    },
  });
  return raw;
};

export const rotateRefreshToken = async (rawToken, request) => {
  let payload;
  try {
    payload = jwt.verify(rawToken, env.REFRESH_TOKEN_SECRET);
    if (payload.type !== "refresh") return null;
  } catch {
    return null;
  }
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: { user: true },
  });
  if (
    !stored ||
    stored.revokedAt ||
    stored.expiresAt < new Date() ||
    stored.user.status !== "ACTIVE" ||
    stored.userId !== payload.sub
  ) {
    return null;
  }
  const nextToken = await prisma.$transaction(async (tx) => {
    await tx.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });
    const raw = jwt.sign(
      { type: "refresh", jti: randomToken() },
      env.REFRESH_TOKEN_SECRET,
      {
        subject: stored.userId,
        expiresIn: `${env.REFRESH_TOKEN_EXPIRES_DAYS}d`,
      },
    );
    await tx.refreshToken.create({
      data: {
        tokenHash: hashToken(raw),
        userId: stored.userId,
        userAgent: request.headers?.["user-agent"]?.slice(0, 255),
        ipAddress: request.ip,
        expiresAt: new Date(Date.now() + refreshDurationMs),
      },
    });
    return raw;
  });
  return {
    user: stored.user,
    accessToken: signAccessToken(stored.user),
    refreshToken: nextToken,
  };
};

export const refreshCookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE === "true",
  sameSite: env.COOKIE_SECURE === "true" ? "none" : "lax",
  path: "/api/auth",
  maxAge: refreshDurationMs,
};
