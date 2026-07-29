import path from "node:path";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import authRoutes from "./modules/auth/auth.routes.js";
import userRoutes from "./modules/users/users.routes.js";
import socialRoutes from "./modules/social/social.routes.js";
import postRoutes from "./modules/posts/posts.routes.js";
import commentRoutes from "./modules/comments/comments.routes.js";
import messageRoutes from "./modules/messages/messages.routes.js";
import notificationRoutes from "./modules/notifications/notifications.routes.js";
import storyRoutes from "./modules/stories/stories.routes.js";
import groupRoutes from "./modules/groups/groups.routes.js";
import uploadRoutes from "./modules/uploads/uploads.routes.js";
import searchRoutes from "./modules/search/search.routes.js";
import reportRoutes from "./modules/reports/reports.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";
import { errorHandler, notFound } from "./middlewares/error-handler.js";
import { sendSuccess } from "./utils/response.js";

const app = express();

app.set("trust proxy", 1);
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);
app.use(
  cors({
    origin: env.CLIENT_URL.split(",").map((origin) => origin.trim()),
    credentials: true,
  }),
);
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use(cookieParser());
app.use("/uploads", express.static(path.resolve("uploads"), { maxAge: "7d" }));
app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.NODE_ENV === "test" ? 10_000 : 500,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { success: false, message: "Bạn thao tác quá nhanh. Hãy thử lại sau." },
  }),
);
app.use(
  "/api/auth",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.NODE_ENV === "test" ? 10_000 : 50,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  }),
);

app.get("/api/health", (_req, res) =>
  sendSuccess(res, {
    message: "ConnectHub API đang hoạt động",
    data: { status: "healthy", timestamp: new Date().toISOString() },
  }),
);

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api", socialRoutes);
app.use("/api/posts", postRoutes);
app.use("/api", commentRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/stories", storyRoutes);
app.use("/api/groups", groupRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/admin", adminRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;

