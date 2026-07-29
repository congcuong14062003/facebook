import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_URL: z.string().url().default("http://localhost:5173"),
  DATABASE_URL: z.string().min(1),
  ACCESS_TOKEN_SECRET: z.string().min(32),
  REFRESH_TOKEN_SECRET: z.string().min(32),
  ACCESS_TOKEN_EXPIRES_IN: z.string().default("15m"),
  REFRESH_TOKEN_EXPIRES_DAYS: z.coerce.number().int().positive().default(30),
  COOKIE_SECURE: z.enum(["true", "false"]).default("false"),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  MAX_FILE_SIZE_MB: z.coerce.number().positive().default(20),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().default("ConnectHub <no-reply@connecthub.local>"),
});

const isProduction = process.env.NODE_ENV === "production";
const developmentDefaults = isProduction
  ? {}
  : {
      DATABASE_URL: "file:./dev.db",
      ACCESS_TOKEN_SECRET: "connecthub_local_access_secret_change_for_production",
      REFRESH_TOKEN_SECRET: "connecthub_local_refresh_secret_change_for_production",
    };

const result = schema.safeParse({ ...developmentDefaults, ...process.env });

if (!result.success) {
  const missing = result.error.issues.map((issue) => issue.path.join(".")).join(", ");
  throw new Error(`Cấu hình môi trường không hợp lệ: ${missing}`);
}

export const env = result.data;
