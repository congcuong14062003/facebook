import multer from "multer";
import { Prisma } from "@prisma/client";
import { ApiError } from "../utils/api-error.js";

export const notFound = (req, _res, next) =>
  next(new ApiError(404, `Không tìm thấy ${req.method} ${req.originalUrl}`));

export const errorHandler = (error, _req, res, _next) => {
  let status = error.statusCode ?? 500;
  let message = error.message ?? "Đã xảy ra lỗi máy chủ";
  let details = error.details;

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      status = 409;
      message = "Dữ liệu đã tồn tại";
      details = { fields: error.meta?.target };
    } else if (error.code === "P2025") {
      status = 404;
      message = "Không tìm thấy dữ liệu";
    }
  }

  if (error instanceof multer.MulterError) {
    status = 422;
    message = error.code === "LIMIT_FILE_SIZE" ? "Tệp vượt quá dung lượng cho phép" : error.message;
  }

  if (process.env.NODE_ENV !== "test" && status >= 500) {
    console.error(error);
  }

  res.status(status).json({
    success: false,
    message,
    ...(details ? { details } : {}),
  });
};

