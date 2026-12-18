import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, "..");

export const config = {
  port: Number(process.env.PORT) || 4000,
  host: process.env.HOST || "0.0.0.0",
  dbPath: process.env.DB_PATH || path.join(__dirname, "data", "auditflow.db"),
  uploadsDir: process.env.UPLOADS_DIR || path.join(__dirname, "uploads"),
  maxUploadBytes: 10 * 1024 * 1024, // 10 MB
  allowedImageTypes: {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
  },
  allowedAudioTypes: {
    "audio/webm": ".webm",
    "audio/mp4": ".m4a",
    "audio/mpeg": ".mp3",
    "audio/wav": ".wav",
    "audio/ogg": ".ogg",
  },
};
