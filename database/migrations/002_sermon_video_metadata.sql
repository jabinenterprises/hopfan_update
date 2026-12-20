-- Migration 002: Add sermon video metadata columns
-- Run this against the production database: houseof3_hopfan
-- It is safe to run multiple times (uses ADD COLUMN IF NOT EXISTS).
-- Replace 'hopfan_db' with your database name if running locally.

ALTER TABLE sermons
  ADD COLUMN IF NOT EXISTS video_file_name VARCHAR(255) NULL AFTER video_url,
  ADD COLUMN IF NOT EXISTS video_size_bytes BIGINT UNSIGNED NULL AFTER video_file_name,
  ADD COLUMN IF NOT EXISTS video_mime_type VARCHAR(100) NULL AFTER video_size_bytes;

-- Track applied migrations (create if missing)
CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(191) NOT NULL,
  applied_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO schema_migrations (version) VALUES ('002_sermon_video_metadata');
