import test from "node:test";
import assert from "node:assert/strict";

const enabled = process.env.RUN_INTEGRATION_TESTS === "1";

test(
  "luồng tích hợp: đăng nhập, tạo bài riêng tư, kết bạn và nhắn tin",
  { skip: !enabled },
  async () => {
    process.env.NODE_ENV = "test";
    const request = (await import("supertest")).default;
    const app = (await import("../src/app.js")).default;

    const login = await request(app)
      .post("/api/auth/login")
      .send({ email: "minhanh@connecthub.vn", password: "Demo@123" });
    assert.equal(login.status, 200);
    const token = login.body.data.accessToken;

    const post = await request(app)
      .post("/api/posts")
      .set("Authorization", `Bearer ${token}`)
      .send({ content: "Bài viết kiểm thử quyền riêng tư", privacy: "ONLY_ME" });
    assert.equal(post.status, 201);
    assert.equal(post.body.data.privacy, "ONLY_ME");

    const search = await request(app)
      .get("/api/users/search?q=quocbao")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(search.status, 200);
    const friendId = search.body.data[0].id;

    const friendRequest = await request(app)
      .post(`/api/friends/${friendId}`)
      .set("Authorization", `Bearer ${token}`);
    assert.ok([201, 409].includes(friendRequest.status));

    const conversation = await request(app)
      .post("/api/messages/conversations/direct")
      .set("Authorization", `Bearer ${token}`)
      .send({ userId: friendId });
    assert.equal(conversation.status, 201);

    const message = await request(app)
      .post(`/api/messages/conversations/${conversation.body.data.id}/messages`)
      .set("Authorization", `Bearer ${token}`)
      .send({ content: "Tin nhắn kiểm thử" });
    assert.equal(message.status, 201);
  },
);

