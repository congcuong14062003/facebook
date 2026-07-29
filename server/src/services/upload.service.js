import fs from "node:fs/promises";
import path from "node:path";
import { cloudinary, cloudinaryEnabled } from "../config/cloudinary.js";

export const uploadStoredFile = async (file) => {
  if (!cloudinaryEnabled) {
    return {
      url: `/uploads/${path.basename(file.path)}`,
      publicId: null,
      resourceType: file.mimetype.startsWith("video/") ? "video" : "image",
    };
  }

  const resourceType = file.mimetype.startsWith("video/") ? "video" : "image";
  const result = await cloudinary.uploader.upload(file.path, {
    folder: "connecthub",
    resource_type: resourceType,
  });
  await fs.unlink(file.path).catch(() => {});
  return {
    url: result.secure_url,
    publicId: result.public_id,
    resourceType,
    width: result.width,
    height: result.height,
    duration: result.duration,
  };
};

