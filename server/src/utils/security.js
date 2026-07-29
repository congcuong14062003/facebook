import crypto from "node:crypto";
import sanitizeHtml from "sanitize-html";

export const hashToken = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");

export const randomToken = () => crypto.randomBytes(32).toString("hex");

export const cleanText = (value) =>
  typeof value === "string"
    ? sanitizeHtml(value, { allowedTags: [], allowedAttributes: {} }).trim()
    : value;

export const publicUserSelect = {
  id: true,
  fullName: true,
  username: true,
  role: true,
  isOnline: true,
  lastActiveAt: true,
  profile: {
    select: {
      bio: true,
      avatarUrl: true,
      coverUrl: true,
      currentCity: true,
      hometown: true,
      workplace: true,
      school: true,
      profilePrivacy: true,
      friendListPrivacy: true,
      birthDatePrivacy: true,
      allowMessages: true,
    },
  },
};
