import crypto from "node:crypto";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { env } from "../../config/env.js";
import { authenticate } from "../../middlewares/auth.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { ApiError } from "../../utils/api-error.js";
import { sendSuccess } from "../../utils/response.js";
import { uploadStoredFile } from "../../services/upload.service.js";

const router = Router();
const allowedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
  "application/pdf",
  "text/plain",
  "application/zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const storage = multer.diskStorage({
  destination: path.resolve("uploads"),
  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, "");
    callback(null, `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: env.MAX_FILE_SIZE_MB * 1024 * 1024, files: 10 },
  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      callback(new ApiError(422, `Định dạng ${file.mimetype} không được hỗ trợ`));
      return;
    }
    callback(null, true);
  },
});

router.post(
  "/",
  authenticate,
  upload.array("files", 10),
  asyncHandler(async (req, res) => {
    if (!req.files?.length) throw new ApiError(422, "Chưa chọn tệp để tải lên");
    const files = await Promise.all(req.files.map(uploadStoredFile));
    return sendSuccess(res, { status: 201, message: "Đã tải tệp lên", data: files });
  }),
);

export default router;

