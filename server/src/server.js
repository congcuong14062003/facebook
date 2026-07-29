import http from "node:http";
import { Server } from "socket.io";
import app from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/prisma.js";
import { initializeSockets } from "./sockets/index.js";

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: env.CLIENT_URL.split(",").map((origin) => origin.trim()),
    credentials: true,
  },
});

initializeSockets(io);

httpServer.listen(env.PORT, () => {
  console.log(`ConnectHub API: http://localhost:${env.PORT}`);
});

const shutdown = async (signal) => {
  console.log(`Đang dừng máy chủ (${signal})...`);
  io.close();
  httpServer.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

