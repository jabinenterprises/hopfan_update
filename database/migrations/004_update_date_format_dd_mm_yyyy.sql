-- Migration 004: Update sermon_date and verified_date to store DD-MM-YYYY dates
-- This alters sermon_date and verified_date columns to VARCHAR(32) to support the DD-MM-YYYY format,
-- and converts any existing DATE/YYYY-MM-DD values into DD-MM-YYYY.

-- 1. Sermons table: update column to VARCHAR(32)
ALTER TABLE sermons
  MODIFY COLUMN sermon_date VARCHAR(32) NULL COMMENT 'Date in DD-MM-YYYY format';

-- Convert any existing YYYY-MM-DD formatted values to DD-MM-YYYY
UPDATE sermons
  SET sermon_date = DATE_FORMAT(STR_TO_DATE(sermon_date, '%Y-%m-%d'), '%d-%m-%Y')
  WHERE sermon_date IS NOT NULL
    AND sermon_date REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';

-- Clean up invalid zero dates
UPDATE sermons
  SET sermon_date = NULL
  WHERE sermon_date = '0000-00-00'
     OR sermon_date = '00-00-0000'
     OR sermon_date = '1899-11-30';

-- 2. History Milestones table: update verified_date to VARCHAR(32)
ALTER TABLE history_milestones
  MODIFY COLUMN verified_date VARCHAR(32) NULL COMMENT 'Verified date in DD-MM-YYYY format';

-- Convert any existing YYYY-MM-DD formatted values in display_year or verified_date to DD-MM-YYYY
UPDATE history_milestones
  SET verified_date = DATE_FORMAT(STR_TO_DATE(verified_date, '%Y-%m-%d'), '%d-%m-%Y')
  WHERE verified_date IS NOT NULL
    AND verified_date REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';

UPDATE history_milestones
  SET display_year = DATE_FORMAT(STR_TO_DATE(display_year, '%Y-%m-%d'), '%d-%m-%Y')
  WHERE display_year IS NOT NULL
    AND display_year REGEXP '^[0-9]{4}-[0-9]{2}-[0-9]{2}$';

-- Clean up invalid zero dates
UPDATE history_milestones
  SET verified_date = NULL
  WHERE verified_date = '0000-00-00'
     OR verified_date = '00-00-0000';

-- 3. Track migration
CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(191) NOT NULL,
  applied_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO schema_migrations (version) VALUES ('004_update_date_format_dd_mm_yyyy');
