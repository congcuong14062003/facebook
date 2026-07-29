import test from "node:test";
import assert from "node:assert/strict";
import { areFriends, canViewPost, isBlocked } from "../src/utils/privacy.js";

const prismaMock = ({ friendship = null, block = null } = {}) => ({
  friendship: { findFirst: async () => friendship },
  block: { findFirst: async () => block },
});

test("areFriends nhận diện quan hệ bạn bè đã chấp nhận", async () => {
  assert.equal(await areFriends(prismaMock({ friendship: { id: "friendship-1" } }), "a", "b"), true);
  assert.equal(await areFriends(prismaMock(), "a", "b"), false);
});

test("isBlocked kiểm tra quan hệ chặn hai chiều", async () => {
  assert.equal(await isBlocked(prismaMock({ block: { id: "block-1" } }), "a", "b"), true);
  assert.equal(await isBlocked(prismaMock(), "a", "b"), false);
});

test("chủ bài và bài công khai có thể xem, bài chỉ mình tôi bị bảo vệ", async () => {
  const prisma = prismaMock();
  const base = {
    id: "post-1",
    authorId: "author",
    deletedAt: null,
    excludedUserIds: [],
    specificUserIds: [],
  };
  assert.equal(await canViewPost(prisma, { ...base, privacy: "ONLY_ME" }, "author"), true);
  assert.equal(await canViewPost(prisma, { ...base, privacy: "PUBLIC" }, "viewer"), true);
  assert.equal(await canViewPost(prisma, { ...base, privacy: "ONLY_ME" }, "viewer"), false);
});

test("quyền FRIENDS_EXCEPT loại đúng người dùng", async () => {
  const prisma = prismaMock({ friendship: { id: "friendship-1" } });
  const post = {
    id: "post-1",
    authorId: "author",
    deletedAt: null,
    privacy: "FRIENDS_EXCEPT",
    excludedUserIds: ["excluded"],
    specificUserIds: [],
  };
  assert.equal(await canViewPost(prisma, post, "friend"), true);
  assert.equal(await canViewPost(prisma, post, "excluded"), false);
});

