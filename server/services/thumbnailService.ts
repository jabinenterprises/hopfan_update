import fs from "fs";
import path from "path";
import crypto from "crypto";
import { spawn, spawnSync } from "child_process";
import { Request, Response } from "express";
import multer from "multer";
import { validateImageMagicBytes } from "./imageStorage";

export const MAX_THUMBNAIL_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * Resolve thumbnails directory dynamically so UPLOAD_BASE_DIR from .env
 * is always honoured regardless of ES module import order.
 */
export function getThumbnailsDir(): string {
  const base = process.env.UPLOAD_BASE_DIR
    ? path.resolve(process.env.UPLOAD_BASE_DIR)
    : path.resolve(process.cwd(), "uploads");
  const dir = path.join(base, "thumbnails");
  if (!fs.existsSync(dir)) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      console.log(`[Thumbnail Service] Created thumbnails directory: ${dir}`);
    } catch (mkdirErr) {
      console.error(`[Thumbnail Service] FATAL: Cannot create thumbnails directory ${dir}:`, mkdirErr);
    }
  }
  return dir;
}

export const THUMBNAILS_DIR = getThumbnailsDir();

function stripQueryAndHash(raw: string): string {
  return raw.split("?")[0].split("#")[0];
}

function safeUnlink(filePath: string) {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Best-effort cleanup
  }
}

/**
 * Locate FFmpeg executable in the system.
 * Checks FFMPEG_PATH env variable, common Linux/cPanel & Windows locations, and PATH.
 */
export function getFfmpegPath(): string | null {
  // 1. Check FFMPEG_PATH from env (strip outer quotes if any)
  const envPath = process.env.FFMPEG_PATH?.replace(/^"|"$/g, "").trim();
  if (envPath) {
    if (envPath === "ffmpeg") {
      try {
        const res = spawnSync("ffmpeg", ["-version"], { stdio: "ignore", timeout: 3000 });
        if (res.status === 0) return "ffmpeg";
      } catch {}
    } else if (fs.existsSync(envPath)) {
      try {
        const res = spawnSync(envPath, ["-version"], { stdio: "ignore", timeout: 3000 });
        if (res.status === 0) return envPath;
      } catch {}
    }
  }

  // 2. Check standard Linux / cPanel and Windows locations
  const knownPaths = [
    "/usr/bin/ffmpeg",
    "/usr/local/bin/ffmpeg",
    "/opt/ffmpeg/bin/ffmpeg",
    "C:\\Program Files\\ShareX\\ffmpeg.exe",
    "C:\\ffmpeg\\bin\\ffmpeg.exe",
    "C:\\ProgramData\\chocolatey\\bin\\ffmpeg.exe",
  ];
  for (const candidate of knownPaths) {
    if (fs.existsSync(candidate)) {
      try {
        const res = spawnSync(candidate, ["-version"], { stdio: "ignore", timeout: 3000 });
        if (res.status === 0) return candidate;
      } catch {}
    }
  }

  // 3. Check system PATH
  try {
    const res = spawnSync("ffmpeg", ["-version"], { stdio: "ignore", timeout: 3000 });
    if (res.status === 0) {
      return "ffmpeg";
    }
  } catch {
    // Ignore error if not in PATH or child_process is restricted
  }

  return null;
}

/**
 * Probe video duration in seconds using FFmpeg.
 */
function probeVideoDuration(ffmpegPath: string, videoFilePath: string): Promise<number | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };

    let proc;
    try {
      proc = spawn(ffmpegPath, ["-i", videoFilePath], {
        stdio: ["ignore", "ignore", "pipe"],
      });
    } catch {
      return finish(null);
    }

    const timer = setTimeout(() => {
      try {
        proc.kill("SIGKILL");
      } catch {}
      finish(null);
    }, 5000);

    let stderrData = "";
    proc.stderr?.on("data", (chunk) => {
      stderrData += chunk.toString();
    });

    proc.on("close", () => {
      const match = stderrData.match(/Duration:\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/);
      if (match) {
        const hours = parseFloat(match[1]);
        const minutes = parseFloat(match[2]);
        const seconds = parseFloat(match[3]);
        const total = hours * 3600 + minutes * 60 + seconds;
        return finish(Number.isFinite(total) && total > 0 ? total : null);
      }
      finish(null);
    });

    proc.on("error", () => finish(null));
  });
}

function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, seconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = (safe % 60).toFixed(3);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(6, "0")}`;
}

/**
 * Inspect luminance statistics of a generated thumbnail JPEG by piping a 16x16 grayscale sample.
 * Returns { mean, stdDev } or null if inspection fails.
 */
function measureImageBrightness(
  ffmpegPath: string,
  imageFilePath: string
): Promise<{ mean: number; stdDev: number } | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val: { mean: number; stdDev: number } | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };

    let proc;
    try {
      proc = spawn(
        ffmpegPath,
        ["-loglevel", "error", "-i", imageFilePath, "-vf", "scale=16:16", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
        { stdio: ["ignore", "pipe", "ignore"] }
      );
    } catch {
      return finish(null);
    }

    const timer = setTimeout(() => {
      try {
        proc.kill("SIGKILL");
      } catch {}
      finish(null);
    }, 3000);

    const chunks: Buffer[] = [];
    proc.stdout?.on("data", (chunk: Buffer) => chunks.push(chunk));
    proc.on("error", () => finish(null));
    proc.on("close", (code) => {
      if (code !== 0) return finish(null);
      const pixels = Buffer.concat(chunks);
      if (pixels.length === 0) return finish(null);

      let sum = 0;
      for (let i = 0; i < pixels.length; i++) sum += pixels[i];
      const mean = sum / pixels.length;

      let variance = 0;
      for (let i = 0; i < pixels.length; i++) {
        const diff = pixels[i] - mean;
        variance += diff * diff;
      }
      const stdDev = Math.sqrt(variance / pixels.length);
      finish({ mean, stdDev });
    });
  });
}

function isLikelyBlankFrame(stats: { mean: number; stdDev: number } | null): boolean {
  if (!stats) return false; // Do not reject if brightness probe itself failed
  // Near-black, near-white, or completely uniform flat frame
  return stats.mean < 12 || stats.mean > 248 || stats.stdDev < 4;
}

function runFfmpegExtract(
  ffmpegPath: string,
  videoFilePath: string,
  outputFilePath: string,
  seekSeconds: number,
  options: { useThumbnailFilter: boolean; accurateSeek?: boolean }
): Promise<boolean> {
  return new Promise((resolve) => {
    const seekTimeStr = formatTimestamp(seekSeconds);
    const vf = options.useThumbnailFilter
      ? "thumbnail=n=30,scale='min(1280,iw)':-2"
      : "scale='min(1280,iw)':-2";

    const args = options.accurateSeek
      ? ["-y", "-i", videoFilePath, "-ss", seekTimeStr, "-vf", vf, "-frames:v", "1", "-q:v", "3", outputFilePath]
      : ["-y", "-ss", seekTimeStr, "-i", videoFilePath, "-vf", vf, "-frames:v", "1", "-q:v", "3", outputFilePath];

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutTimer);
      if (!ok) safeUnlink(outputFilePath);
      resolve(ok);
    };

    let proc;
    try {
      proc = spawn(ffmpegPath, args, { stdio: "ignore" });
    } catch (err) {
      console.error("[Thumbnail Service] FFmpeg spawn error:", err);
      return finish(false);
    }

    const timeoutTimer = setTimeout(() => {
      try {
        proc.kill("SIGKILL");
      } catch {}
      console.warn(`[Thumbnail Service] FFmpeg extraction timed out at ${seekTimeStr}.`);
      finish(false);
    }, 12000);

    proc.on("close", (code) => {
      if (
        code === 0 &&
        fs.existsSync(outputFilePath) &&
        fs.statSync(outputFilePath).size > 200 &&
        validateImageMagicBytes(outputFilePath)
      ) {
        finish(true);
      } else {
        finish(false);
      }
    });

    proc.on("error", (err) => {
      console.error("[Thumbnail Service] FFmpeg process execution error:", err);
      finish(false);
    });
  });
}

function buildCandidateTimestamps(duration: number | null, explicit?: number): number[] {
  if (typeof explicit === "number" && Number.isFinite(explicit) && explicit >= 0) {
    if (duration && duration > 0) {
      return [Math.min(explicit, Math.max(duration - 0.1, 0))];
    }
    return [explicit];
  }

  if (!duration || duration <= 0) {
    return [3, 1.5, 0.5, 0];
  }

  const maxSeek = Math.max(duration - 0.5, 0);
  const candidates: number[] = [];

  if (duration > 10) {
    candidates.push(Math.min(Math.max(duration * 0.15, 4), maxSeek));
    candidates.push(Math.min(2, maxSeek));
    candidates.push(Math.min(duration * 0.35, maxSeek));
    candidates.push(Math.min(0.5, maxSeek));
    candidates.push(0);
  } else if (duration > 3) {
    candidates.push(Math.min(duration * 0.25, maxSeek));
    candidates.push(Math.min(1, maxSeek));
    candidates.push(0);
  } else {
    candidates.push(Math.min(duration * 0.3, Math.max(duration - 0.1, 0)));
    candidates.push(0);
  }

  // Deduplicate timestamps rounded to 1 decimal place
  const seen = new Set<string>();
  return candidates.filter((t) => {
    const key = t.toFixed(1);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export interface ThumbnailResult {
  thumbnailFilename: string;
  thumbnailUrl: string;
  timestampSeconds?: number;
  width?: number;
  height?: number;
}

export type ThumbnailGenerationStatus = "generated" | "ffmpeg_unavailable" | "failed";

export interface ThumbnailGenerationOutcome {
  status: ThumbnailGenerationStatus;
  result: ThumbnailResult | null;
  reason?: string;
}

/**
 * Detailed thumbnail generator returning both the result and why generation succeeded/failed.
 * Automatically skips black/blank frames by probing candidate timestamps.
 */
export async function generateThumbnailFromVideoWithStatus(
  videoFilePath: string,
  options?: { timestampSeconds?: number }
): Promise<ThumbnailGenerationOutcome> {
  if (!fs.existsSync(videoFilePath)) {
    console.error(`[Thumbnail Service] Video file does not exist: ${videoFilePath}`);
    return { status: "failed", result: null, reason: "Target video file was not found on the server." };
  }

  const ffmpegPath = getFfmpegPath();
  if (!ffmpegPath) {
    console.warn("[Thumbnail Service] FFmpeg is not available in the current environment.");
    return {
      status: "ffmpeg_unavailable",
      result: null,
      reason: "Server-side FFmpeg is unavailable in this hosting environment.",
    };
  }

  const thumbnailsDir = getThumbnailsDir();
  const isExplicit = typeof options?.timestampSeconds === "number" && options.timestampSeconds >= 0;
  const duration = await probeVideoDuration(ffmpegPath, videoFilePath);
  const candidates = buildCandidateTimestamps(duration, options?.timestampSeconds);

  let bestFallbackPath: string | null = null;
  let bestFallbackFilename: string | null = null;
  let bestFallbackScore = -1;
  let bestFallbackTimestamp = 0;

  for (const seekSeconds of candidates) {
    const tempFilename = `sermon-thumb-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.jpg`;
    const tempPath = path.join(thumbnailsDir, tempFilename);

    // Attempt 1: Fast seek with representative frame batching (auto mode) or direct frame (explicit mode)
    let ok = await runFfmpegExtract(ffmpegPath, videoFilePath, tempPath, seekSeconds, {
      useThumbnailFilter: !isExplicit,
      accurateSeek: false,
    });

    // Attempt 2: Retry without thumbnail=n=30 filter (handles short clips or tricky GOP structures)
    if (!ok && !isExplicit) {
      ok = await runFfmpegExtract(ffmpegPath, videoFilePath, tempPath, seekSeconds, {
        useThumbnailFilter: false,
        accurateSeek: false,
      });
    }

    // Attempt 3: Output-side accurate seek fallback for containers with sparse keyframes
    if (!ok) {
      ok = await runFfmpegExtract(ffmpegPath, videoFilePath, tempPath, seekSeconds, {
        useThumbnailFilter: false,
        accurateSeek: true,
      });
    }

    if (!ok) {
      safeUnlink(tempPath);
      continue;
    }

    // If user explicitly picked a timestamp, accept it right away
    if (isExplicit) {
      return {
        status: "generated",
        result: {
          thumbnailFilename: tempFilename,
          thumbnailUrl: `/api/v1/thumbnails/${tempFilename}`,
          timestampSeconds: seekSeconds,
        },
      };
    }

    // Auto mode: avoid black, white, or completely flat frames
    const stats = await measureImageBrightness(ffmpegPath, tempPath);
    if (!isLikelyBlankFrame(stats)) {
      if (bestFallbackPath) safeUnlink(bestFallbackPath);
      return {
        status: "generated",
        result: {
          thumbnailFilename: tempFilename,
          thumbnailUrl: `/api/v1/thumbnails/${tempFilename}`,
          timestampSeconds: seekSeconds,
        },
      };
    }

    // Keep the most visually varied frame seen so far in case the whole video is dark
    const score = stats ? stats.stdDev : 0;
    if (score > bestFallbackScore) {
      if (bestFallbackPath) safeUnlink(bestFallbackPath);
      bestFallbackPath = tempPath;
      bestFallbackFilename = tempFilename;
      bestFallbackScore = score;
      bestFallbackTimestamp = seekSeconds;
    } else {
      safeUnlink(tempPath);
    }
  }

  if (bestFallbackPath && bestFallbackFilename && fs.existsSync(bestFallbackPath)) {
    return {
      status: "generated",
      result: {
        thumbnailFilename: bestFallbackFilename,
        thumbnailUrl: `/api/v1/thumbnails/${bestFallbackFilename}`,
        timestampSeconds: bestFallbackTimestamp,
      },
    };
  }

  return {
    status: "failed",
    result: null,
    reason: "Could not extract a valid video frame from the uploaded file.",
  };
}

/**
 * Backward-compatible wrapper returning ThumbnailResult | null.
 */
export async function generateThumbnailFromVideo(
  videoFilePath: string,
  options?: { timestampSeconds?: number }
): Promise<ThumbnailResult | null> {
  const outcome = await generateThumbnailFromVideoWithStatus(videoFilePath, options);
  return outcome.result;
}

/**
 * Multer storage for custom administrator thumbnail uploads.
 */
const thumbnailStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, getThumbnailsDir());
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || ".jpg";
    const safeExt = [".jpg", ".jpeg", ".png", ".webp"].includes(ext) ? ext : ".jpg";
    const filename = `sermon-thumb-${Date.now()}-${crypto.randomBytes(6).toString("hex")}${safeExt}`;
    cb(null, filename);
  },
});

export const thumbnailUpload = multer({
  storage: thumbnailStorage,
  limits: {
    fileSize: MAX_THUMBNAIL_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = ["image/jpeg", "image/png", "image/webp"];
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = [".jpg", ".jpeg", ".png", ".webp"];
    if (!allowedMimes.includes((file.mimetype || "").toLowerCase()) || (ext && !allowedExts.includes(ext))) {
      return cb(
        new Error("Unsupported image format. Please upload a JPEG, PNG, or WebP image up to 10 MB.")
      );
    }
    cb(null, true);
  },
});

/**
 * Public streaming handler for thumbnail images with browser cache headers.
 */
export function serveThumbnailFile(req: Request, res: Response, filename: string) {
  const safeFilename = path.basename(stripQueryAndHash(filename));
  const filePath = path.join(getThumbnailsDir(), safeFilename);

  if (!safeFilename || !fs.existsSync(filePath)) {
    return res.status(404).json({
      error: { message: "The requested thumbnail image could not be found." },
    });
  }

  const ext = path.extname(safeFilename).toLowerCase();
  let contentType = "image/jpeg";
  if (ext === ".png") contentType = "image/png";
  if (ext === ".webp") contentType = "image/webp";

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
    console.error("[Thumbnail Service] Stream error:", err);
    if (!res.headersSent) res.status(500).end();
    else res.destroy();
  });
  stream.pipe(res);
}

/**
 * Clean up stored thumbnail file if it exists in local storage.
 */
export function deleteThumbnailFile(thumbnailUrlOrFilename?: string | null) {
  if (!thumbnailUrlOrFilename) return;
  try {
    const filename = path.basename(stripQueryAndHash(thumbnailUrlOrFilename));
    if (!filename) return;
    const filePath = path.join(getThumbnailsDir(), filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      console.log(`[Thumbnail Service] Removed old thumbnail: ${filename}`);
    }
  } catch (error) {
    console.error("[Thumbnail Service] Error removing thumbnail file:", error);
  }
}
