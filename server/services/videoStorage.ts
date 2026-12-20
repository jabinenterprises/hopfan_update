import fs from "fs";
import path from "path";
import crypto from "crypto";
import { Request, Response } from "express";
import multer from "multer";

export const MAX_VIDEO_SIZE_BYTES = 200 * 1024 * 1024; // 200 MB

/**
 * Resolve the videos upload directory dynamically so UPLOAD_BASE_DIR from .env
 * is always honoured regardless of ES module import evaluation order.
 */
export function getUploadDir(): string {
  const base = process.env.UPLOAD_BASE_DIR
    ? path.resolve(process.env.UPLOAD_BASE_DIR)
    : path.resolve(process.cwd(), "uploads");
  const dir = path.join(base, "videos");
  if (!fs.existsSync(dir)) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      console.log(`[Video Storage] Created upload directory: ${dir}`);
    } catch (mkdirErr) {
      console.error(`[Video Storage] FATAL: Cannot create upload directory ${dir}:`, mkdirErr);
    }
  }
  return dir;
}

// Retained for backward compatibility with existing imports
export const UPLOAD_DIR = getUploadDir();

// Allowed MIME types and extensions
const ALLOWED_MIME_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime", // .mov
  "video/x-m4v",
  "application/octet-stream", // Some browsers/cPanel proxies omit video MIME; magic-byte check enforces validity
]);

const ALLOWED_EXTENSIONS = new Set([".mp4", ".webm", ".mov"]);

function stripQueryAndHash(raw: string): string {
  return raw.split("?")[0].split("#")[0];
}

function getSafeVideoFilename(raw: string): string {
  return path.basename(stripQueryAndHash(raw));
}

function resolveVideoMimeType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".webm") return "video/webm";
  if (ext === ".mov") return "video/quicktime";
  return "video/mp4";
}

/**
 * Normalize uploaded MIME type from extension when browser sends a generic value.
 */
export function normalizeVideoMimeType(originalName: string, reportedMime?: string): string {
  if (reportedMime && reportedMime !== "application/octet-stream") {
    if (reportedMime === "video/x-m4v") return "video/mp4";
    if (["video/mp4", "video/webm", "video/quicktime"].includes(reportedMime)) {
      return reportedMime;
    }
  }
  return resolveVideoMimeType(originalName);
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      cb(null, getUploadDir());
    } catch (err) {
      cb(err as Error, UPLOAD_DIR);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : ".mp4";
    const uniqueName = `sermon-${Date.now()}-${crypto.randomBytes(8).toString("hex")}${safeExt}`;
    cb(null, uniqueName);
  },
});

export const videoUpload = multer({
  storage,
  limits: {
    fileSize: MAX_VIDEO_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const reportedMime = (file.mimetype || "").toLowerCase();
    const isMimeAllowed = ALLOWED_MIME_TYPES.has(reportedMime);
    const isExtAllowed = ALLOWED_EXTENSIONS.has(ext);

    if (!isExtAllowed || !isMimeAllowed) {
      return cb(
        new Error(
          "Unsupported video format. Only MP4 (H.264/AAC recommended), WebM, and MOV formats up to 200 MB are accepted."
        )
      );
    }
    cb(null, true);
  },
});

/**
 * Validate magic bytes of uploaded video file to prevent malicious disguised files.
 */
export async function validateVideoMagicBytes(filePath: string): Promise<boolean> {
  return new Promise((resolve) => {
    let fd: number | null = null;
    try {
      fd = fs.openSync(filePath, "r");
      const buffer = Buffer.alloc(16);
      fs.read(fd, buffer, 0, 16, 0, (err, bytesRead) => {
        if (fd !== null) {
          try {
            fs.closeSync(fd);
          } catch {}
        }
        if (err || bytesRead < 8) {
          return resolve(false);
        }

        // Check WebM / Matroska (1A 45 DF A3)
        if (
          buffer[0] === 0x1a &&
          buffer[1] === 0x45 &&
          buffer[2] === 0xdf &&
          buffer[3] === 0xa3
        ) {
          return resolve(true);
        }

        // Check MP4 / QuickTime (bytes 4-8 contain ISO BMFF / QT box type)
        const sub = buffer.subarray(4, 8).toString("ascii");
        if (
          sub === "ftyp" ||
          sub === "moov" ||
          sub === "wide" ||
          sub === "mdat" ||
          sub === "free" ||
          sub === "skip"
        ) {
          return resolve(true);
        }

        resolve(false);
      });
    } catch (error) {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {}
      }
      console.error("[Video Storage] Error reading video magic bytes:", error);
      resolve(false);
    }
  });
}

/**
 * Stream video file with HTTP 206 Partial Content (byte-range) support for smooth seeking.
 * Supports GET, HEAD, open-ended ranges, and suffix ranges safely.
 */
export function streamVideoFile(req: Request, res: Response, filename: string) {
  // Sanitize filename to prevent directory traversal
  const safeFilename = getSafeVideoFilename(filename);
  const filePath = path.join(getUploadDir(), safeFilename);

  if (!safeFilename || !fs.existsSync(filePath)) {
    return res.status(404).json({
      error: { message: "The requested sermon video could not be found." },
    });
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
    if (!stat.isFile()) {
      return res.status(404).json({
        error: { message: "The requested sermon video could not be found." },
      });
    }
  } catch (err) {
    console.error("[Video Storage] Failed to stat video file:", err);
    return res.status(500).json({
      error: { message: "Could not access the requested sermon video." },
    });
  }

  const fileSize = stat.size;
  const contentType = resolveVideoMimeType(safeFilename);
  const baseHeaders: Record<string, string | number> = {
    "Accept-Ranges": "bytes",
    "Content-Type": contentType,
    "Cache-Control": "public, max-age=31536000, immutable",
    "Cross-Origin-Resource-Policy": "cross-origin",
  };

  const range = req.headers.range;

  if (range && fileSize > 0) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match) {
      res.status(416).setHeader("Content-Range", `bytes */${fileSize}`);
      return res.end();
    }

    let start: number;
    let end: number;

    if (match[1] === "" && match[2] !== "") {
      // Suffix byte range: bytes=-500
      const suffixLength = parseInt(match[2], 10);
      if (Number.isNaN(suffixLength) || suffixLength <= 0) {
        res.status(416).setHeader("Content-Range", `bytes */${fileSize}`);
        return res.end();
      }
      start = Math.max(fileSize - suffixLength, 0);
      end = fileSize - 1;
    } else if (match[1] !== "") {
      start = parseInt(match[1], 10);
      end = match[2] !== "" ? parseInt(match[2], 10) : fileSize - 1;
    } else {
      res.status(416).setHeader("Content-Range", `bytes */${fileSize}`);
      return res.end();
    }

    if (
      Number.isNaN(start) ||
      Number.isNaN(end) ||
      start < 0 ||
      end < 0 ||
      start >= fileSize ||
      start > end
    ) {
      res.status(416).setHeader("Content-Range", `bytes */${fileSize}`);
      return res.end();
    }

    // Clamp end to fileSize - 1 per RFC 9110
    end = Math.min(end, fileSize - 1);
    const chunksize = end - start + 1;

    res.writeHead(206, {
      ...baseHeaders,
      "Content-Range": `bytes ${start}-${end}/${fileSize}`,
      "Content-Length": chunksize,
    });

    if (req.method === "HEAD") {
      return res.end();
    }

    const fileStream = fs.createReadStream(filePath, { start, end });
    fileStream.on("error", (streamErr) => {
      console.error("[Video Storage] Stream read error:", streamErr);
      if (!res.headersSent) {
        res.status(500).end();
      } else {
        res.destroy();
      }
    });
    res.on("close", () => {
      fileStream.destroy();
    });
    fileStream.pipe(res);
  } else {
    res.writeHead(200, {
      ...baseHeaders,
      "Content-Length": fileSize,
    });

    if (req.method === "HEAD") {
      return res.end();
    }

    const fileStream = fs.createReadStream(filePath);
    fileStream.on("error", (streamErr) => {
      console.error("[Video Storage] Stream read error:", streamErr);
      if (!res.headersSent) {
        res.status(500).end();
      } else {
        res.destroy();
      }
    });
    res.on("close", () => {
      fileStream.destroy();
    });
    fileStream.pipe(res);
  }
}

/**
 * Safely delete an uploaded video file from disk when replaced or sermon is deleted.
 */
export function deleteVideoFile(videoUrlOrFilename?: string | null) {
  if (!videoUrlOrFilename) return;
  try {
    const filename = getSafeVideoFilename(videoUrlOrFilename);
    if (!filename) return;
    const filePath = path.join(getUploadDir(), filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      console.log(`[Video Storage] Removed old video file: ${filename}`);
    }
  } catch (error) {
    console.error("[Video Storage] Error deleting video file:", error);
  }
}
