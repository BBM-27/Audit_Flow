import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { config } from "../config.js";

function ensureUploadsDir() {
  fs.mkdirSync(config.uploadsDir, { recursive: true });
}

export function saveDataUrlFile(dataUrl, kind = "image") {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) {
    return null;
  }

  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error("Invalid data URL format");
  }

  const [, mimeType, base64Data] = match;
  const allowed = kind === "audio" ? config.allowedAudioTypes : config.allowedImageTypes;
  const ext = allowed[mimeType];
  if (!ext) {
    throw new Error(`Unsupported ${kind} MIME type: ${mimeType}`);
  }

  const buffer = Buffer.from(base64Data, "base64");
  if (buffer.length > config.maxUploadBytes) {
    throw new Error(`File exceeds maximum allowed size (${config.maxUploadBytes} bytes)`);
  }

  ensureUploadsDir();
  const filename = `${kind}-${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
  const fullPath = path.join(config.uploadsDir, filename);
  fs.writeFileSync(fullPath, buffer);

  return {
    filename,
    mimeType,
    size: buffer.length,
    url: `/uploads/${filename}`,
  };
}

export function isValidUploadUrl(url) {
  if (typeof url !== "string") return false;
  return /^\/uploads\/[a-zA-Z0-9._-]+$/.test(url);
}
