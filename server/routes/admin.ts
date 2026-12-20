import { Router, Response } from "express";
import { AuthenticatedRequest } from "../middleware/auth";
import {
  listContent,
  createContent,
  updateContent,
  deleteContent,
  ContentType,
} from "../services/content";
import {
  listSubmissions,
  updateSubmission,
} from "../services/submissions";
import { getDashboardMetrics } from "../services/metrics";
import fs from "fs";
import path from "path";
import { listAuditLogs } from "../services/audit";
import {
  videoUpload,
  validateVideoMagicBytes,
  deleteVideoFile,
  getUploadDir,
  MAX_VIDEO_SIZE_BYTES,
  normalizeVideoMimeType,
} from "../services/videoStorage";
import {
  generateThumbnailFromVideoWithStatus,
  thumbnailUpload,
  getFfmpegPath,
  getThumbnailsDir,
  MAX_THUMBNAIL_SIZE_BYTES,
} from "../services/thumbnailService";
import {
  imageUpload,
  validateImageMagicBytes,
  deleteImageFile,
  recordMediaEntry,
} from "../services/imageStorage";
import { validateImageUrl } from "../utils/urlValidator";

export const adminRouter = Router();

// Admin authentication is disabled so /admin endpoints are accessible without login.
// Re-import and uncomment `requireAdmin` from ../middleware/auth to re-enable it.
// adminRouter.use(requireAdmin);

// Lightweight diagnostic endpoint describing server media capabilities (no filesystem paths leaked)
adminRouter.get("/sermons/media-capabilities", (_req: AuthenticatedRequest, res: Response) => {
  const ffmpegAvailable = Boolean(getFfmpegPath());
  let uploadsWritable = false;
  try {
    fs.accessSync(getUploadDir(), fs.constants.W_OK);
    fs.accessSync(getThumbnailsDir(), fs.constants.W_OK);
    uploadsWritable = true;
  } catch {
    uploadsWritable = false;
  }

  res.json({
    data: {
      ffmpegAvailable,
      uploadsWritable,
      maxVideoSizeBytes: MAX_VIDEO_SIZE_BYTES,
      maxThumbnailSizeBytes: MAX_THUMBNAIL_SIZE_BYTES,
      allowedVideoFormats: [".mp4", ".webm", ".mov"],
      allowedThumbnailFormats: [".jpg", ".jpeg", ".png", ".webp"],
    },
  });
});

// Sermon video upload endpoint with 200MB limit and format validation
adminRouter.post(
  "/sermons/upload-video",
  (req, res, next) => {
    videoUpload.single("video")(req, res, (err: any) => {
      if (err) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(413).json({
            error: {
              message:
                "The video exceeds the maximum limit of 200 MB. Please compress or select a smaller file.",
            },
          });
        }
        return res.status(400).json({
          error: {
            message: err.message || "Video upload failed.",
          },
        });
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: { message: "No video file was uploaded." },
        });
      }

      if (req.file.size <= 0) {
        deleteVideoFile(req.file.path);
        return res.status(400).json({
          error: { message: "The uploaded video file is empty." },
        });
      }

      // Validate magic bytes to ensure file is legitimate video
      const isValid = await validateVideoMagicBytes(req.file.path);
      if (!isValid) {
        deleteVideoFile(req.file.path);
        return res.status(400).json({
          error: {
            message:
              "Invalid video format signature. Please upload a valid MP4 (H.264/AAC), WebM, or MOV file.",
          },
        });
      }

      const videoUrl = `/api/v1/videos/${req.file.filename}`;
      const normalizedMime = normalizeVideoMimeType(req.file.originalname, req.file.mimetype);
      let thumbnailUrl: string | undefined = undefined;
      let thumbnailFileName: string | undefined = undefined;
      let thumbnailStatus: "generated" | "ffmpeg_unavailable" | "failed" = "failed";
      let thumbnailReason: string | undefined = undefined;

      try {
        const thumbOutcome = await generateThumbnailFromVideoWithStatus(req.file.path);
        thumbnailStatus = thumbOutcome.status;
        thumbnailReason = thumbOutcome.reason;
        if (thumbOutcome.result) {
          thumbnailUrl = thumbOutcome.result.thumbnailUrl;
          thumbnailFileName = thumbOutcome.result.thumbnailFilename;
        }
      } catch (thumbErr) {
        console.warn("[Admin] Auto thumbnail generation error:", thumbErr);
        thumbnailStatus = "failed";
        thumbnailReason = "Automatic server thumbnail generation failed.";
      }

      res.status(201).json({
        data: {
          videoUrl,
          videoFileName: req.file.originalname,
          videoSizeBytes: req.file.size,
          videoMimeType: normalizedMime,
          thumbnailUrl,
          thumbnailFileName,
          thumbnailStatus,
          thumbnailReason,
        },
      });
    } catch (error) {
      console.error("Video upload processing error:", error);
      if (req.file) deleteVideoFile(req.file.path);
      res.status(500).json({
        error: { message: "Failed to process uploaded video." },
      });
    }
  }
);

// Manually regenerate or extract thumbnail from existing uploaded video at timestamp
adminRouter.post("/sermons/generate-thumbnail", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { videoUrl, timestampSeconds } = req.body || {};
    if (!videoUrl || typeof videoUrl !== "string") {
      return res.status(400).json({ error: { message: "videoUrl is required." } });
    }

    const cleanUrl = videoUrl.trim().split("?")[0].split("#")[0];
    const isLocalVideo =
      cleanUrl.startsWith("/api/v1/videos/") ||
      cleanUrl.startsWith("/videos/") ||
      /\/api\/v1\/videos\/[^/]+$/.test(cleanUrl);

    if (!isLocalVideo) {
      return res.status(400).json({
        error: {
          code: "UNSUPPORTED_SOURCE",
          message:
            "Automatic server thumbnail extraction is only supported for uploaded sermon video files.",
        },
      });
    }

    const filename = path.basename(cleanUrl);
    const videoPath = path.join(getUploadDir(), filename);
    if (!filename || !fs.existsSync(videoPath)) {
      return res.status(404).json({
        error: {
          code: "VIDEO_NOT_FOUND",
          message: "Target sermon video file could not be found on the server.",
        },
      });
    }

    const outcome = await generateThumbnailFromVideoWithStatus(videoPath, {
      timestampSeconds: typeof timestampSeconds === "number" ? timestampSeconds : undefined,
    });

    if (outcome.status === "ffmpeg_unavailable") {
      return res.status(501).json({
        error: {
          code: "FFMPEG_UNAVAILABLE",
          message:
            "Server-side FFmpeg is unavailable on this host. Browser frame capture fallback will be used.",
        },
      });
    }

    if (!outcome.result) {
      return res.status(500).json({
        error: {
          code: "EXTRACTION_FAILED",
          message:
            outcome.reason ||
            "Failed to generate thumbnail from the video. You can retry or upload a custom image.",
        },
      });
    }

    res.json({
      data: outcome.result,
    });
  } catch (error) {
    console.error("Error generating thumbnail:", error);
    res.status(500).json({
      error: { message: "An unexpected error occurred during thumbnail generation." },
    });
  }
});

// Custom thumbnail upload (or browser canvas frame capture blob upload)
adminRouter.post(
  "/sermons/upload-thumbnail",
  (req, res, next) => {
    thumbnailUpload.single("thumbnail")(req, res, (err: any) => {
      if (err) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(413).json({
            error: { message: "The thumbnail image exceeds the 10 MB limit." },
          });
        }
        return res.status(400).json({
          error: { message: err.message || "Thumbnail upload failed." },
        });
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: { message: "No thumbnail image file was provided." },
        });
      }

      if (req.file.size <= 0 || !validateImageMagicBytes(req.file.path)) {
        try {
          if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        } catch {}
        return res.status(400).json({
          error: {
            message:
              "Invalid image file signature. Please upload a legitimate JPEG, PNG, or WebP image.",
          },
        });
      }

      res.status(201).json({
        data: {
          thumbnailUrl: `/api/v1/thumbnails/${req.file.filename}`,
          thumbnailFileName: req.file.filename,
          thumbnailSizeBytes: req.file.size,
          thumbnailMimeType: req.file.mimetype,
        },
      });
    } catch (error) {
      console.error("Thumbnail upload processing error:", error);
      if (req.file) {
        try {
          if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
        } catch {}
      }
      res.status(500).json({
        error: { message: "Failed to save uploaded thumbnail image." },
      });
    }
  }
);

// General content image upload endpoint (Ministries, Events, Leadership, Church History, Community Impact)
adminRouter.post(
  "/images/upload",
  (req, res, next) => {
    imageUpload.single("image")(req, res, (err: any) => {
      if (err) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({
            error: {
              message: "The image exceeds the maximum limit of 5 MB. Please select a smaller file.",
            },
          });
        }
        return res.status(400).json({
          error: {
            message: err.message || "Image upload failed.",
          },
        });
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          error: { message: "No image file was uploaded." },
        });
      }

      // Validate magic bytes to ensure file is legitimate image
      const isValid = validateImageMagicBytes(req.file.path);
      if (!isValid) {
        deleteImageFile(req.file.filename);
        return res.status(400).json({
          error: {
            message:
              "Invalid image file signature. Please upload a legitimate JPEG, PNG, WebP, or GIF image.",
          },
        });
      }

      const imageUrl = `/api/v1/images/${req.file.filename}`;

      // Record in media table
      await recordMediaEntry(
        req.file.filename,
        req.file.originalname,
        req.file.mimetype,
        req.file.size,
        req.user?.id
      );

      res.status(201).json({
        data: {
          url: imageUrl,
          filename: req.file.filename,
          originalName: req.file.originalname,
          size: req.file.size,
          mimeType: req.file.mimetype,
        },
      });
    } catch (error) {
      console.error("Image upload processing error:", error);
      if (req.file) deleteImageFile(req.file.filename);
      res.status(500).json({
        error: { message: "Failed to process uploaded image." },
      });
    }
  }
);

// Dashboard metrics
adminRouter.get("/metrics", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const metrics = await getDashboardMetrics();
    res.json({ data: metrics });
  } catch (error) {
    console.error("Error retrieving admin metrics:", error);
    res.status(500).json({ error: { message: "Could not load dashboard metrics." } });
  }
});

// Audit logs
adminRouter.get("/audit-logs", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const logs = await listAuditLogs(50);
    res.json({ data: logs });
  } catch (error) {
    console.error("Error retrieving audit logs:", error);
    res.status(500).json({ error: { message: "Could not load audit logs." } });
  }
});

// Submissions inboxes
adminRouter.get("/contact-messages", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { search, status, page, pageSize } = req.query;
    const result = await listSubmissions("contact", {
      search: search ? String(search) : undefined,
      status: status ? String(status) : undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
    res.json({ data: result.data, meta: result.meta });
  } catch (error) {
    console.error("Error listing contact messages:", error);
    res.status(500).json({ error: { message: "Could not load contact messages." } });
  }
});

adminRouter.get("/prayer-requests", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { search, status, page, pageSize } = req.query;
    const result = await listSubmissions("prayer", {
      search: search ? String(search) : undefined,
      status: status ? String(status) : undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
    res.json({ data: result.data, meta: result.meta });
  } catch (error) {
    console.error("Error listing prayer requests:", error);
    res.status(500).json({ error: { message: "Could not load prayer requests." } });
  }
});

adminRouter.patch("/submissions/:id", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const updated = await updateSubmission(id, req.body || {}, req.user?.id);
    if (!updated) {
      return res.status(404).json({ error: { message: "Submission not found." } });
    }
    res.json({ data: updated });
  } catch (error) {
    console.error(`Error updating submission ${req.params.id}:`, error);
    res.status(500).json({ error: { message: "Failed to update submission." } });
  }
});

// Content management: /admin/content/:id
adminRouter.patch("/content/:id", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = String(req.params.id);

    if (req.body?.image !== undefined && req.body?.image !== null && String(req.body.image).trim() !== "") {
      const urlCheck = validateImageUrl(req.body.image, false);
      if (!urlCheck.isValid) {
        return res.status(400).json({
          error: {
            message: urlCheck.error || "Invalid image URL or path.",
            fields: { image: urlCheck.error || "Invalid image URL or path." },
          },
        });
      }
    }

    const updated = await updateContent(id, req.body || {}, req.user?.id);
    if (!updated) {
      return res.status(404).json({ error: { message: "Content record not found." } });
    }
    res.json({ data: updated });
  } catch (error) {
    console.error(`Error updating content ${req.params.id}:`, error);
    res.status(500).json({ error: { message: "Failed to update content item." } });
  }
});

adminRouter.delete("/content/:id", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const success = await deleteContent(id, req.user?.id);
    if (!success) {
      return res.status(404).json({ error: { message: "Content record not found." } });
    }
    res.json({ data: { message: "Content deleted successfully." } });
  } catch (error) {
    console.error(`Error deleting content ${req.params.id}:`, error);
    res.status(500).json({ error: { message: "Failed to delete content item." } });
  }
});

// Content management by type: /admin/:type
const validTypes: ContentType[] = [
  "sermons",
  "ministries",
  "events",
  "leadership",
  "history",
  "community",
];

adminRouter.get("/:type", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const type = req.params.type as ContentType;
    if (!validTypes.includes(type)) {
      return res.status(404).json({ error: { message: `Unknown content type ${req.params.type}` } });
    }

    const { search, status, page, pageSize } = req.query;
    const result = await listContent(type, {
      search: search ? String(search) : undefined,
      status: status ? String(status) : undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
      publicOnly: false,
    });

    res.json({ data: result.data, meta: result.meta });
  } catch (error) {
    console.error(`Error listing admin content ${req.params.type}:`, error);
    res.status(500).json({ error: { message: "Could not load content list." } });
  }
});

adminRouter.post("/:type", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const type = req.params.type as ContentType;
    if (!validTypes.includes(type)) {
      return res.status(404).json({ error: { message: `Unknown content type ${req.params.type}` } });
    }

    const input = { ...req.body, type };
    if (!input.title || !String(input.title).trim()) {
      return res.status(400).json({
        error: {
          message: "A title is required.",
          fields: { title: "Title is required." },
        },
      });
    }

    if (input.image !== undefined && input.image !== null && String(input.image).trim() !== "") {
      const urlCheck = validateImageUrl(input.image, false);
      if (!urlCheck.isValid) {
        return res.status(400).json({
          error: {
            message: urlCheck.error || "Invalid image URL or path.",
            fields: { image: urlCheck.error || "Invalid image URL or path." },
          },
        });
      }
    }

    const created = await createContent(input, req.user?.id);
    res.status(201).json({ data: created });
  } catch (error) {
    console.error(`Error creating admin content ${req.params.type}:`, error);
    res.status(500).json({ error: { message: "Could not create content item." } });
  }
});
