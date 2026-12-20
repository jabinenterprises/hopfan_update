import { Router, Request, Response } from "express";
import { listContent, ContentType } from "../services/content";
import { submitContact, submitPrayer } from "../services/submissions";
import { streamVideoFile } from "../services/videoStorage";
import { serveThumbnailFile } from "../services/thumbnailService";
import { serveImageFile } from "../services/imageStorage";

export const publicRouter = Router();

// Stream uploaded sermon videos with HTTP 206 byte-range seeking
publicRouter.get("/videos/:filename", (req: Request, res: Response) => {
  streamVideoFile(req, res, String(req.params.filename));
});

// Serve generated sermon thumbnails
publicRouter.get("/thumbnails/:filename", (req: Request, res: Response) => {
  serveThumbnailFile(req, res, String(req.params.filename));
});

// Serve uploaded content images (Ministries, Events, Leadership, History, Community)
publicRouter.get("/images/:filename", (req: Request, res: Response) => {
  serveImageFile(req, res, String(req.params.filename));
});

const validTypes: ContentType[] = [
  "sermons",
  "ministries",
  "events",
  "leadership",
  "history",
  "community",
];

// Public content endpoints: GET /sermons, /ministries, etc.
publicRouter.get("/:type", async (req: Request, res: Response) => {
  try {
    const typeParam = req.params.type as ContentType;
    if (!validTypes.includes(typeParam)) {
      return res.status(404).json({
        error: {
          message: `Unknown content category: ${req.params.type}`,
        },
      });
    }

    const result = await listContent(typeParam, {
      publicOnly: true,
      pageSize: 100,
    });

    res.json({
      data: result.data,
    });
  } catch (error) {
    console.error(`Error loading public ${req.params.type}:`, error);
    res.status(500).json({
      error: {
        message: "Failed to retrieve content records.",
      },
    });
  }
});

// POST /contact-messages
publicRouter.post("/contact-messages", async (req: Request, res: Response) => {
  try {
    const { name, email, phone, subject, message } = req.body || {};
    const fields: Record<string, string> = {};

    if (!name || !String(name).trim()) {
      fields.name = "Please provide your name.";
    }
    if (!email || !String(email).trim() || !String(email).includes("@")) {
      fields.email = "Please provide a valid email address.";
    }
    if (!message || !String(message).trim()) {
      fields.message = "Please enter your message.";
    }

    if (Object.keys(fields).length > 0) {
      return res.status(400).json({
        error: {
          message: "Please fill in all required fields correctly.",
          fields,
        },
      });
    }

    const submission = await submitContact({
      name: String(name),
      email: String(email),
      phone: phone ? String(phone) : undefined,
      subject: subject ? String(subject) : undefined,
      message: String(message),
    });

    res.status(201).json({
      data: submission,
    });
  } catch (error) {
    console.error("Error submitting contact message:", error);
    res.status(500).json({
      error: {
        message: "Your message could not be processed. Please try again later.",
      },
    });
  }
});

// POST /prayer-requests
publicRouter.post("/prayer-requests", async (req: Request, res: Response) => {
  try {
    const { name, contact, request, confidential } = req.body || {};
    const fields: Record<string, string> = {};

    if (!name || !String(name).trim()) {
      fields.name = "Please provide your name.";
    }
    if (!request || !String(request).trim()) {
      fields.request = "Please describe your prayer request.";
    }

    if (Object.keys(fields).length > 0) {
      return res.status(400).json({
        error: {
          message: "Please fill in all required fields.",
          fields,
        },
      });
    }

    const submission = await submitPrayer({
      name: String(name),
      contact: contact ? String(contact) : undefined,
      request: String(request),
      confidential: Boolean(confidential),
    });

    res.status(201).json({
      data: submission,
    });
  } catch (error) {
    console.error("Error submitting prayer request:", error);
    res.status(500).json({
      error: {
        message: "Your prayer request could not be saved. Please try again later.",
      },
    });
  }
});
