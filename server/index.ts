import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from "path";
import fs from "fs";
import { testConnection } from "./config/db";
import { attachUser } from "./middleware/auth";
import { authRouter } from "./routes/auth";
import { adminRouter } from "./routes/admin";
import { publicRouter } from "./routes/public";

// ─── Production startup guard ──────────────────────────────────────────────
const NODE_ENV = process.env.NODE_ENV || "development";
const isProduction = NODE_ENV === "production";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    const msg = `[HOPFAN] FATAL: Required environment variable "${name}" is not set. Set it in your .env file or hosting environment before starting the server.`;
    console.error(msg);
    process.exit(1);
  }
  return value.trim();
}

// Environment variable validation
requireEnv("DB_USER");
requireEnv("DB_NAME");

if (isProduction) {
  requireEnv("DB_PASSWORD");
  requireEnv("SESSION_SECRET");
  const secret = process.env.SESSION_SECRET!;
  if (secret.length < 32 || secret.startsWith("REPLACE") || secret.includes("hopfan-dev")) {
    console.error("[HOPFAN] FATAL: SESSION_SECRET appears to be a development placeholder. Set a strong unique secret (>= 32 chars) in production.");
    process.exit(1);
  }
  if (process.env.COOKIE_SECURE !== "true") {
    console.warn("[HOPFAN] WARNING: COOKIE_SECURE is not 'true'. Session cookies will not be marked Secure in production. Set COOKIE_SECURE=true when HTTPS is enabled.");
  }
} else {
  // In development, provide a fallback session secret if not set
  if (!process.env.SESSION_SECRET) {
    process.env.SESSION_SECRET = "hopfan-dev-fallback-session-secret-change-in-production";
  }
}

// ─── CORS ──────────────────────────────────────────────────────────────────
function buildCorsOrigin(): string | string[] | boolean {
  if (!isProduction) {
    // In development allow any origin (Vite proxy handles it)
    return true;
  }
  const raw = process.env.CORS_ORIGIN || "";
  if (!raw.trim() || raw === "https://yourdomain.com") {
    console.warn("[HOPFAN] WARNING: CORS_ORIGIN is not configured for production. Defaulting to restricted (same-origin only).");
    return false;
  }
  // Support comma-separated list
  const origins = raw.split(",").map((o) => o.trim()).filter(Boolean);
  return origins.length === 1 ? origins[0] : origins;
}

const app = express();
const rawPort = process.env.PORT || "5000";
const port = !isNaN(Number(rawPort)) ? Number(rawPort) : rawPort;

app.use(
  cors({
    origin: buildCorsOrigin(),
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(cookieParser());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// ─── Security headers ──────────────────────────────────────────────────────
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  if (isProduction) {
    res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  }
  next();
});

// Attach authenticated session if present
app.use(attachUser);

// ─── API Routes ────────────────────────────────────────────────────────────
// Health check (safe — exposes no internals)
app.get("/api/health", async (req, res) => {
  const dbOk = await testConnection();
  res.json({
    status: dbOk ? "healthy" : "degraded",
    database: dbOk ? "connected" : "disconnected",
    environment: NODE_ENV,
    timestamp: new Date().toISOString(),
  });
});

// Mount routes
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/admin", adminRouter);
app.use("/api/v1", publicRouter);

// ─── Static frontend (production mode) ─────────────────────────────────────
// When the backend is run as a standalone Node process that also serves the
// built frontend, uncomment this block.  In cPanel configurations where
// Apache serves the frontend separately, leave it commented.
//
// const distDir = path.resolve(process.cwd(), "dist");
// if (fs.existsSync(distDir)) {
//   app.use(express.static(distDir));
//   app.get("*", (req, res) => {
//     if (!req.path.startsWith("/api")) {
//       res.sendFile(path.join(distDir, "index.html"));
//     }
//   });
// }

// ─── Centralised error handler ─────────────────────────────────────────────
app.use(
  (
    err: any,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    // In production, never leak internal error details
    if (isProduction) {
      console.error(`[HOPFAN] Unhandled error on ${req.method} ${req.path}:`, err?.message || err);
      return res.status(err.status || 500).json({
        error: {
          message: err.status < 500
            ? (err.message || "Request could not be processed.")
            : "An unexpected server error occurred. Please try again later.",
        },
      });
    }
    // In development, include the full error
    console.error("Unhandled error:", err);
    res.status(err.status || 500).json({
      error: {
        message: err.message || "An unexpected error occurred.",
        fields: err.fields,
      },
    });
  }
);

// ─── Start server ──────────────────────────────────────────────────────────
app.listen(port, async () => {
  console.log(`[HOPFAN Backend] Server running on port ${port} (${NODE_ENV})`);
  const dbConnected = await testConnection();
  if (dbConnected) {
    console.log("[HOPFAN Backend] Database connection: OK");
  } else {
    console.error(
      "[HOPFAN Backend] ERROR: Could not connect to MySQL. Check DB_HOST, DB_USER, DB_NAME, DB_PASSWORD."
    );
    if (isProduction) {
      process.exit(1);
    }
  }
});

export default app;
