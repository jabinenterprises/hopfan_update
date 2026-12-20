-- Migration 003: Add thumbnail_url column to sermons table
-- This column stores the relative path or URL of the sermon's auto-generated
-- or manually uploaded thumbnail image.
-- Safe to run multiple times (ADD COLUMN IF NOT EXISTS).

ALTER TABLE sermons
  ADD COLUMN IF NOT EXISTS thumbnail_url VARCHAR(2048) NULL
    COMMENT 'Relative API path or external URL of the sermon thumbnail image'
    AFTER video_mime_type;

-- Track this migration
CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(191) NOT NULL,
  applied_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO schema_migrations (version) VALUES ('003_sermon_thumbnail_url');
