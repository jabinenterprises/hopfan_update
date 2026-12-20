/**
 * Browser-side representative video frame extractor.
 *
 * Used automatically when server-side FFmpeg is unavailable (common on cPanel
 * shared hosting) or fails to extract a frame. Operates directly on the local
 * selected File (zero CORS / zero network re-download) or on a playable video
 * URL with CORS enabled.
 */

export interface ExtractedFrameResult {
  blob: Blob;
  width: number;
  height: number;
  timestampSeconds: number;
  isLikelyBlank: boolean;
}

const MAX_THUMB_WIDTH = 1280;
const MAX_THUMB_HEIGHT = 720;
const DEFAULT_JPEG_QUALITY = 0.85;
const LOAD_TIMEOUT_MS = 12000;
const SEEK_TIMEOUT_MS = 6000;

function computeScaledDimensions(srcWidth: number, srcHeight: number): { width: number; height: number } {
  const safeW = Math.max(srcWidth || 1280, 1);
  const safeH = Math.max(srcHeight || 720, 1);
  const scale = Math.min(MAX_THUMB_WIDTH / safeW, MAX_THUMB_HEIGHT / safeH, 1);
  return {
    width: Math.max(Math.round(safeW * scale), 1),
    height: Math.max(Math.round(safeH * scale), 1),
  };
}

function buildCandidateTimestamps(duration: number, explicitTimestamp?: number): number[] {
  const validDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;

  if (typeof explicitTimestamp === "number" && Number.isFinite(explicitTimestamp) && explicitTimestamp >= 0) {
    if (validDuration > 0) {
      return [Math.min(explicitTimestamp, Math.max(validDuration - 0.1, 0))];
    }
    return [explicitTimestamp];
  }

  if (validDuration === 0) {
    return [2, 1, 0.5, 0];
  }

  const maxSeek = Math.max(validDuration - 0.5, 0);
  const raw: number[] = [];

  if (validDuration > 10) {
    raw.push(Math.min(Math.max(validDuration * 0.15, 4), maxSeek));
    raw.push(Math.min(2, maxSeek));
    raw.push(Math.min(validDuration * 0.35, maxSeek));
    raw.push(Math.min(0.5, maxSeek));
    raw.push(0);
  } else if (validDuration > 3) {
    raw.push(Math.min(validDuration * 0.25, maxSeek));
    raw.push(Math.min(1, maxSeek));
    raw.push(0);
  } else {
    raw.push(Math.min(validDuration * 0.3, Math.max(validDuration - 0.1, 0)));
    raw.push(0);
  }

  const seen = new Set<string>();
  return raw.filter((t) => {
    const key = t.toFixed(1);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function analyzeFramePixels(ctx: CanvasRenderingContext2D, width: number, height: number): {
  mean: number;
  stdDev: number;
  isBlank: boolean;
} {
  // Sample a small downscaled region or strided pixels for fast analysis
  const sampleW = Math.min(width, 64);
  const sampleH = Math.min(height, 64);
  const tmp = document.createElement("canvas");
  tmp.width = sampleW;
  tmp.height = sampleH;
  const tctx = tmp.getContext("2d");
  if (!tctx) {
    return { mean: 128, stdDev: 50, isBlank: false };
  }
  tctx.drawImage(ctx.canvas, 0, 0, width, height, 0, 0, sampleW, sampleH);
  const data = tctx.getImageData(0, 0, sampleW, sampleH).data;

  const pixelCount = sampleW * sampleH;
  let sum = 0;
  let opaqueCount = 0;
  const luminances = new Float32Array(pixelCount);

  for (let i = 0; i < pixelCount; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const a = data[i * 4 + 3];
    if (a > 10) opaqueCount++;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    luminances[i] = lum;
    sum += lum;
  }

  if (opaqueCount < pixelCount * 0.1) {
    return { mean: 0, stdDev: 0, isBlank: true };
  }

  const mean = sum / pixelCount;
  let variance = 0;
  for (let i = 0; i < pixelCount; i++) {
    const d = luminances[i] - mean;
    variance += d * d;
  }
  const stdDev = Math.sqrt(variance / pixelCount);

  // Reject near-black, near-white, or completely uniform frames
  const isBlank = mean < 12 || mean > 248 || stdDev < 4;
  return { mean, stdDev, isBlank };
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = DEFAULT_JPEG_QUALITY): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob || blob.size <= 0) {
          reject(new Error("Could not encode video frame as JPEG image."));
          return;
        }
        resolve(blob);
      },
      "image/jpeg",
      quality
    );
  });
}

function waitForEvent(
  element: HTMLVideoElement,
  eventName: string,
  timeoutMs: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const onSuccess = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const onError = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("The browser could not decode this video format to capture a thumbnail."));
    };
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(`Timed out waiting for video ${eventName}.`));
    }, timeoutMs);

    const cleanup = () => {
      window.clearTimeout(timer);
      element.removeEventListener(eventName, onSuccess);
      element.removeEventListener("error", onError);
    };

    element.addEventListener(eventName, onSuccess, { once: true });
    element.addEventListener("error", onError, { once: true });
  });
}

/**
 * Extracts a representative JPEG frame from a video File or playable URL.
 * Automatically tries multiple timestamps to avoid black/blank frames.
 */
export async function extractVideoThumbnailBlob(
  source: File | string,
  options?: { timestampSeconds?: number }
): Promise<ExtractedFrameResult> {
  const isFile = source instanceof File;
  const objectUrl = isFile ? URL.createObjectURL(source) : null;
  const srcUrl = objectUrl ?? (source as string);

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  if (!isFile) {
    video.crossOrigin = "anonymous";
  }

  try {
    const metadataReady = waitForEvent(video, "loadedmetadata", LOAD_TIMEOUT_MS);
    video.src = srcUrl;
    video.load();
    await metadataReady;

    if (!video.videoWidth || !video.videoHeight) {
      // Wait for loadeddata if dimensions weren't populated yet
      await waitForEvent(video, "loadeddata", SEEK_TIMEOUT_MS);
    }

    if (!video.videoWidth || !video.videoHeight) {
      throw new Error("Video dimensions could not be determined (codec may not be supported by this browser).");
    }

    const { width, height } = computeScaledDimensions(video.videoWidth, video.videoHeight);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas rendering context is unavailable.");
    }

    const isExplicit = typeof options?.timestampSeconds === "number" && options.timestampSeconds >= 0;
    const candidates = buildCandidateTimestamps(video.duration, options?.timestampSeconds);

    let bestBlob: Blob | null = null;
    let bestTimestamp = 0;
    let bestStdDev = -1;
    let bestBlank = true;

    for (const targetTime of candidates) {
      try {
        const needsSeek = Math.abs(video.currentTime - targetTime) > 0.05;
        if (needsSeek) {
          const seekPromise = waitForEvent(video, "seeked", SEEK_TIMEOUT_MS);
          video.currentTime = targetTime;
          await seekPromise;
        } else if (video.readyState < 2) {
          await waitForEvent(video, "loadeddata", SEEK_TIMEOUT_MS);
        }

        // Small animation-frame yield so decoded frame buffers are flushed to the GPU/canvas
        await new Promise((r) => window.requestAnimationFrame(() => r(undefined)));

        ctx.drawImage(video, 0, 0, width, height);

        // Detect CORS taint early before reading pixel stats
        const analysis = analyzeFramePixels(ctx, width, height);
        const blob = await canvasToJpegBlob(canvas);

        if (isExplicit || !analysis.isBlank) {
          return {
            blob,
            width,
            height,
            timestampSeconds: targetTime,
            isLikelyBlank: analysis.isBlank,
          };
        }

        if (analysis.stdDev > bestStdDev) {
          bestBlob = blob;
          bestTimestamp = targetTime;
          bestStdDev = analysis.stdDev;
          bestBlank = analysis.isBlank;
        }
      } catch (frameErr) {
        // SecurityError means canvas is tainted by CORS — fail fast instead of retrying all timestamps
        if (frameErr instanceof DOMException && frameErr.name === "SecurityError") {
          throw new Error(
            "Unable to capture a frame from this video URL due to cross-origin (CORS) restrictions."
          );
        }
        // Otherwise continue trying remaining candidate timestamps
      }
    }

    if (bestBlob) {
      return {
        blob: bestBlob,
        width,
        height,
        timestampSeconds: bestTimestamp,
        isLikelyBlank: bestBlank,
      };
    }

    throw new Error(
      "Could not capture a valid frame from this video. The codec may not be supported by your browser."
    );
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

/**
 * Checks whether a URL points to a locally hosted uploaded sermon video file.
 */
export function isUploadedLocalVideoUrl(url?: string | null): boolean {
  if (!url || typeof url !== "string") return false;
  const clean = url.trim().split("?")[0].split("#")[0];
  return (
    clean.startsWith("/api/v1/videos/") ||
    clean.startsWith("/videos/") ||
    /\/api\/v1\/videos\/[^/]+$/.test(clean)
  );
}
