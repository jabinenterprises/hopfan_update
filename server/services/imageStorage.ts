import fs from "fs";
import path from "path";
import crypto from "crypto";
import { Request, Response } from "express";
import multer from "multer";
import { pool } from "../config/db";

// Resolve base uploads directory dynamically so UPLOAD_BASE_DIR from .env is always honoured
export function getImagesDir(): string {
  const uploadBase = process.env.UPLOAD_BASE_DIR
    ? path.resolve(process.env.UPLOAD_BASE_DIR)
    : path.resolve(process.cwd(), "uploads");
  const dir = path.join(uploadBase, "images");
  if (!fs.existsSync(dir)) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      console.log(`[Image Storage] Created images directory: ${dir}`);
    } catch (err) {
      console.error(`[Image Storage] Failed to create images directory ${dir}:`, err);
    }
  }
  return dir;
}

export const IMAGES_DIR = getImagesDir();

// 5 MB maximum upload limit for general content images
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

const allowedExtensions = [".jpg", ".jpeg", ".png", ".webp", ".gif"];
const allowedMimes = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/**
 * Validates real file magic bytes to prevent masquerading non-image files.
 */
export function validateImageMagicBytes(filePath: string): boolean {
  try {
    const fd = fs.openSync(filePath, "r");
    const buffer = Buffer.alloc(16);
    fs.readSync(fd, buffer, 0, 16, 0);
    fs.closeSync(fd);

    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return true;
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    ) {
      return true;
    }
    // GIF: GIF87a or GIF89a (47 49 46 38)
    if (
      buffer[0] === 0x47 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x38
    ) {
      return true;
    }
    // WebP: RIFF .... WEBP
    if (
      buffer[0] === 0x52 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x46 &&
      buffer[8] === 0x57 &&
      buffer[9] === 0x45 &&
      buffer[10] === 0x42 &&
      buffer[11] === 0x50
    ) {
      return true;
    }

    return false;
  } catch (err) {
    console.error("[Image Storage] Error checking magic bytes:", err);
    return false;
  }
}

/**
 * Multer disk storage configuration for content images.
 */
const imageDiskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, getImagesDir());
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = allowedExtensions.includes(ext) ? ext : ".jpg";
    const uniqueName = `img-${Date.now()}-${crypto.randomBytes(6).toString("hex")}${safeExt}`;
    cb(null, uniqueName);
  },
});

export const imageUpload = multer({
  storage: imageDiskStorage,
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    if (!allowedMimes.includes(file.mimetype.toLowerCase())) {
      return cb(
        new Error(
          "Unsupported image format. Allowed formats: JPEG, PNG, WebP, GIF (max 5 MB)."
        )
      );
    }
    cb(null, true);
  },
});

/**
 * Record an uploaded image in the database media table.
 */
export async function recordMediaEntry(
  filename: string,
  originalName: string,
  mimeType: string,
  byteSize: number,
  userId?: string
): Promise<string> {
  const mediaId = crypto.randomUUID();
  const publicUrl = `/api/v1/images/${filename}`;

  try {
    await pool.query(
      `INSERT INTO media (id, storage_key, public_url, original_name, mime_type, byte_size, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [mediaId, filename, publicUrl, originalName, mimeType, byteSize, userId || null]
    );
  } catch (err) {
    console.warn("[Image Storage] Warning: Could not record media entry in database:", err);
  }

  return publicUrl;
}

/**
 * Serve an uploaded image file with caching headers and safe pathing.
 */
export function serveImageFile(req: Request, res: Response, filename: string) {
  const safeFilename = path.basename(filename.split("?")[0].split("#")[0]);
  const filePath = path.join(getImagesDir(), safeFilename);

  if (!safeFilename || !fs.existsSync(filePath)) {
    return res.status(404).json({
      error: { message: "The requested image could not be found." },
    });
  }

  const ext = path.extname(safeFilename).toLowerCase();
  let contentType = "image/jpeg";
  if (ext === ".png") contentType = "image/png";
  if (ext === ".webp") contentType = "image/webp";
  if (ext === ".gif") contentType = "image/gif";

  const stat = fs.statSync(filePath);
  res.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": stat.size,
    "Cache-Control": "public, max-age=31536000, immutable",
    "Cross-Origin-Resource-Policy": "cross-origin",
  });

  if (req.method === "HEAD") {
    return res.end();
  }

  const stream = fs.createReadStream(filePath);
  stream.on("error", (err) => {
    console.error("[Image Storage] Stream error:", err);
    if (!res.headersSent) res.status(500).end();
    else res.destroy();
  });
  stream.pipe(res);
}

/**
 * Clean up a stored image file from disk if it was hosted locally.
 */
export function deleteImageFile(imageUrlOrFilename?: string | null) {
  if (!imageUrlOrFilename) return;
  try {
    const filename = path.basename(imageUrlOrFilename.split("?")[0].split("#")[0]);
    if (!filename) return;
    const filePath = path.join(getImagesDir(), filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      console.log(`[Image Storage] Removed old image: ${filename}`);
    }
  } catch (err) {
    console.error("[Image Storage] Error removing image file:", err);
  }
}
