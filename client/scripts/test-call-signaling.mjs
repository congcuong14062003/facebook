import assert from "node:assert/strict";
import { io } from "socket.io-client";

const baseUrl = process.env.CALL_TEST_BASE_URL || "http://localhost:4001";

const login = async (email) => {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: "Demo@123" }),
  });
  const body = await response.json();
  assert.equal(response.ok, true, body.message);
  return body.data;
};

const api = async (path, token, options = {}) => {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });
  const body = await response.json();
  assert.equal(response.ok, true, body.message);
  return body.data;
};

const waitForEvent = (socket, event) =>
  new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Quá thời gian chờ ${event}`)), 8_000);
    socket.once(event, (payload) => {
      clearTimeout(timeout);
      resolve(payload);
    });
  });

const emitAck = (socket, event, payload) =>
  new Promise((resolve, reject) => {
    socket.timeout(8_000).emit(event, payload, (error, response) => {
      if (error) return reject(error);
      if (!response?.success) return reject(new Error(response?.message || `${event} thất bại`));
      resolve(response.data);
    });
  });

const connect = (token) =>
  new Promise((resolve, reject) => {
    const socket = io(baseUrl, {
      autoConnect: false,
      auth: { token },
      transports: ["websocket", "polling"],
    });
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
    socket.connect();
  });

const sender = await login("minhanh@connecthub.vn");
const receiver = await login("quocbao@connecthub.vn");
const conversation = await api("/api/messages/conversations/direct", sender.accessToken, {
  method: "POST",
  body: JSON.stringify({ userId: receiver.user.id }),
});

const senderSocket = await connect(sender.accessToken);
const receiverSocket = await connect(receiver.accessToken);

try {
  const incomingPromise = waitForEvent(receiverSocket, "call:incoming");
  const started = await emitAck(senderSocket, "call:start", {
    conversationId: conversation.id,
    mode: "AUDIO",
  });
  const incoming = await incomingPromise;
  assert.equal(incoming.callId, started.callId);
  assert.equal(incoming.caller.id, sender.user.id);

  const acceptedPromise = waitForEvent(senderSocket, "call:accepted");
  await emitAck(receiverSocket, "call:accept", { callId: started.callId });
  const accepted = await acceptedPromise;
  assert.equal(accepted.callId, started.callId);

  const signalPromise = waitForEvent(receiverSocket, "call:signal");
  await emitAck(senderSocket, "call:signal", {
    callId: started.callId,
    signal: { type: "offer", sdp: "connecthub-call-test" },
  });
  const signal = await signalPromise;
  assert.equal(signal.signal.sdp, "connecthub-call-test");

  const endedPromise = waitForEvent(receiverSocket, "call:ended");
  await emitAck(senderSocket, "call:end", { callId: started.callId });
  const ended = await endedPromise;
  assert.equal(ended.callId, started.callId);

  console.log("Call signaling: start → incoming → accept → signal → end thành công");
} finally {
  senderSocket.disconnect();
  receiverSocket.disconnect();
}
