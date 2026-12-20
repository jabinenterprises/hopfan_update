# HOPFAN — Production Deployment Guide for cPanel & Live MySQL

This guide provides project-specific, step-by-step instructions for deploying the **House of Prayer for All Nations (HOPFAN)** church web application to a cPanel-hosted environment running Apache and MySQL/MariaDB.

---

## Table of Contents

1. [Architecture Overview & Hosting Discovery](#1-architecture-overview--hosting-discovery)
2. [Completed Antigravity Actions vs. Manual cPanel Steps](#2-completed-antigravity-actions-vs-manual-cpanel-steps)
3. [Production Prerequisites & Runtime Support](#3-production-prerequisites--runtime-support)
4. [Recommended cPanel Directory Structure](#4-recommended-cpanel-directory-structure)
5. [Frontend Build & Deployment (`dist/` → `public_html`)](#5-frontend-build--deployment-dist--public_html)
6. [Backend Deployment & cPanel Node.js App Manager](#6-backend-deployment--cpanel-nodejs-app-manager)
7. [Production Environment Variables Configuration](#7-production-environment-variables-configuration)
8. [Production MySQL Database Verification & Compatibility](#8-production-mysql-database-verification--compatibility)
9. [Database Migrations: Safe & Reviewed Execution](#9-database-migrations-safe--reviewed-execution)
10. [Media Storage, Video Streaming & Thumbnail Processing](#10-media-storage-video-streaming--thumbnail-processing)
11. [Apache Configuration (`.htaccess`), SPA Routing & Reverse Proxy](#11-apache-configuration-htaccess-spa-routing--reverse-proxy)
12. [SSL / HTTPS Enforcement & Security Headers](#12-ssl--https-enforcement--security-headers)
13. [Process Management, Startup & Restart Mechanisms](#13-process-management-startup--restart-mechanisms)
14. [End-to-End Post-Deployment Verification Checklist](#14-end-to-end-post-deployment-verification-checklist)
15. [Troubleshooting Common Production Issues](#15-troubleshooting-common-production-issues)
16. [Backup & Safe Rollback Procedures](#16-backup--safe-rollback-procedures)

---

## 1. Architecture Overview & Hosting Discovery

The HOPFAN application is composed of two primary layers designed to operate seamlessly on a standard cPanel Linux host:

1. **Frontend**: A React 19 Single Page Application (SPA) compiled by Vite 8 with Tailwind CSS v4.
   - Hosted statically under Apache's web root (`public_html/`).
   - Client-side routing managed by React Router v8 with an Apache `.htaccess` fallback.
   - Uses relative API requests (`/api/v1/...`) by default, eliminating hardcoded hostnames or ports in client bundles.
2. **Backend API**: An Express 5 application written in TypeScript and compiled to Node.js CommonJS (`dist-server/`).
   - Run under cPanel's **Setup Node.js App** (Phusion Passenger) via the entry point `app.js`.
   - Communicates with the MySQL database pool (`mysql2/promise`) using UTF-8 mb4.
   - Handles password hashing via `bcryptjs`, session tracking, video chunk streaming (HTTP 206 partial content), and graceful thumbnail processing.
3. **Database**: MySQL 8.0 or MariaDB 10.4+ database (`houseof3_hopfan`) managed through cPanel MySQL Databases and phpMyAdmin.

---

## 2. Completed Antigravity Actions vs. Manual cPanel Steps

| Area | Status | Executed by Antigravity | Required Action by Administrator in cPanel |
| :--- | :---: | :--- | :--- |
| **Backend Build** | ✅ Done | Created `tsconfig.server.json`, `app.js`, `server/scripts/postbuild.js`, and `npm run build:server` | Upload compiled backend files to `/home/<user>/hopfan_backend/` |
| **Frontend Build** | ✅ Done | Tested and compiled production bundle via `npm run build` | Upload files from `dist/` directly into `public_html/` |
| **CORS & Startup Security** | ✅ Done | Hardened `server/index.ts`: fail-fast secret checks, sanitized production errors, production CORS | Set production domain in `CORS_ORIGIN` env variable |
| **cPanel Entry Point** | ✅ Done | Created `app.js` and `dist-server/package.json` for seamless Passenger execution | Set "Application startup file" to `app.js` in cPanel Node.js App |
| **Upload Directory Config** | ✅ Done | Updated `videoStorage.ts` & `thumbnailService.ts` to respect `UPLOAD_BASE_DIR` | Create persistent directory in home directory with 755 permissions |
| **Apache .htaccess** | ✅ Done | Created `public/.htaccess` (copied automatically into `dist/`) with SPA rewrites, API proxy, caching, and security rules | Ensure `.htaccess` is present in `public_html/` |
| **Database Migrations** | ✅ Done | Sanitized migration 001/002 to remove hardcoded DB names; prepared idempotent migration 003 | Run migration 002 & 003 in phpMyAdmin if not already present |
| **Environment Template** | ✅ Done | Created `.env.example` with clear production documentation | Fill out production environment variables in cPanel Node.js manager |
| **Live Database Setup** | ⏳ Manual | Local database schema inspected and verified compatible | Assign user `houseof3_hopfan_user` with ALL PRIVILEGES to `houseof3_hopfan` |
| **SSL / HTTPS** | ⏳ Manual | Configured secure cookies (`COOKIE_SECURE=true`) and HTTPS directives in `.htaccess` | Enable cPanel AutoSSL (Let's Encrypt / Sectigo) for your domain |

---

## 3. Production Prerequisites & Runtime Support

* **cPanel Platform**: CloudLinux or CentOS/AlmaLinux/Ubuntu with cPanel & WHM.
* **cPanel Features Required**:
  - **Setup Node.js App** (Phusion Passenger integration).
  - **MySQL Database Wizard** / **phpMyAdmin**.
  - **File Manager** or SFTP/SSH access.
  - **SSL/TLS Status** (AutoSSL or commercial certificate).
  - Apache with `mod_rewrite`, `mod_headers`, and `mod_proxy` / `mod_proxy_http` (standard on modern cPanel).
* **Node.js Version**: **v20.x LTS** or **v22.x LTS** (Node 18.x also supported).
* **Database**: MySQL 8.0+ or MariaDB 10.4+.
* **Disk Space**: At least 500 MB for application files and dependencies, plus sufficient space for sermon videos (200 MB per sermon video).

---

## 4. Recommended cPanel Directory Structure

To keep application source code, configuration files, and uploaded video files secure from direct public web crawling, deploy files using this structure:

```text
/home/<cpanel_user>/
├── public_html/                          <-- FRONTEND & PUBLIC ASSETS
│   ├── .htaccess                         <-- Apache routing, reverse proxy & security headers
│   ├── index.html                        <-- Built React SPA entry
│   ├── robots.txt
│   ├── assets/                           <-- Hashed JS/CSS chunks & built icons
│   └── images/                           <-- Static church photos & leadership images
│
├── hopfan_backend/                       <-- BACKEND APPLICATION (OUTSIDE public_html)
│   ├── app.js                            <-- Passenger entry point
│   ├── package.json                      <-- Project dependencies
│   ├── .env                              <-- Production secrets (NOT web accessible)
│   ├── dist-server/                      <-- Compiled Node.js server
│   │   ├── package.json                  <-- CommonJS boundary marker
│   │   └── server/
│   │       ├── index.js                  <-- Express entry
│   │       ├── config/
│   │       ├── routes/
│   │       ├── services/
│   │       └── utils/
│   └── uploads/                          <-- PERSISTENT STORAGE
│       ├── videos/                       <-- Uploaded sermon MP4/WebM files
│       └── thumbnails/                   <-- Generated or uploaded JPG thumbnails
```

> **Security Note**: Notice that `hopfan_backend/` is placed at `/home/<cpanel_user>/hopfan_backend/`, which is **outside** `public_html/`. This prevents visitors from directly requesting `.env`, server source files, or database credentials over HTTP.

---

## 5. Frontend Build & Deployment (`dist/` → `public_html`)

### Step 5.1: Build Frontend Locally

Ensure the API mode is configured for production. In your development environment or CI runner:

```bash
# 1. Compile the production React build
npm run build
```

This compiles optimized assets into the `dist/` directory, including:
- `dist/index.html`
- `dist/assets/` (bundled JS and CSS)
- `dist/images/` (church photos, leadership pictures)
- `dist/.htaccess` (production Apache configuration)

### Step 5.2: Upload to `public_html`

1. Open **cPanel File Manager** and navigate to `public_html/` (or the document root of your addon/subdomain).
2. If there is a default `index.html` (e.g., cPanel placeholder page), delete it or back it up.
3. Compress the contents of your local `dist/` folder into a ZIP file (`frontend-dist.zip`).
   *(Note: zip the contents of `dist/`, not the `dist` folder itself).*
4. Upload `frontend-dist.zip` to `public_html/` using File Manager or SFTP.
5. In File Manager, right-click `frontend-dist.zip` and select **Extract**.
6. Verify that `public_html/.htaccess` and `public_html/index.html` exist in the root of `public_html/`.
7. Delete the uploaded ZIP file to save disk space.

---

## 6. Backend Deployment & cPanel Node.js App Manager

### Step 6.1: Compile the Backend Server

Run the production server compilation locally:

```bash
# Compiles TypeScript into dist-server/ and outputs CommonJS boundary
npm run build:server
```

### Step 6.2: Package Backend Files for Upload

Prepare an archive containing only the necessary backend files:
- `app.js`
- `package.json`
- `package-lock.json` (or `pnpm-lock.yaml`)
- `dist-server/` (entire compiled folder)
- `uploads/` (with empty `videos/` and `thumbnails/` subfolders)

*(Do NOT include `node_modules/`, `src/`, `server/` TypeScript files, `.git/`, or local `.env` in this zip).*

### Step 6.3: Upload Backend to cPanel

1. In cPanel File Manager, navigate to `/home/<cpanel_user>/`.
2. Create a folder named `hopfan_backend`.
3. Upload and extract your backend zip archive into `/home/<cpanel_user>/hopfan_backend/`.
4. Ensure directory permissions:
   - `hopfan_backend/`: `755`
   - `hopfan_backend/uploads/`: `755`
   - `hopfan_backend/uploads/videos/`: `755`
   - `hopfan_backend/uploads/thumbnails/`: `755`

### Step 6.4: Configure cPanel Setup Node.js App

1. In cPanel, search for and open **Setup Node.js App**.
2. Click **Create Application**.
3. Fill in the configuration fields:
   - **Node.js version**: Select `20.x` or `22.x` (LTS recommended).
   - **Application mode**: `Production`.
   - **Application root**: `hopfan_backend` (relative to your cPanel home directory).
   - **Application URL**: `api.yourdomain.com` (or your primary domain if running reverse proxy on a dedicated sub-path).
   - **Application startup file**: `app.js`.
4. Click **Create**.
5. Once created, click **Run NPM Install** (or access via cPanel Terminal and run `npm install --omit=dev`).
   - Essential production packages installed: `express`, `mysql2`, `bcryptjs`, `cookie-parser`, `cors`, `dotenv`, `multer`.

---

## 7. Production Environment Variables Configuration

Set these variables in cPanel under **Setup Node.js App** > **Environment Variables** (or create a `.env` file inside `/home/<cpanel_user>/hopfan_backend/` with `600` permissions):

```ini
# --- Runtime ---
NODE_ENV=production
PORT=5000

# --- MySQL Production Database ---
DB_HOST=localhost
DB_PORT=3306
DB_NAME=houseof3_hopfan
DB_USER=houseof3_hopfan_user
DB_PASSWORD=YOUR_STRONG_PRODUCTION_DB_PASSWORD

# --- Session & Security ---
# Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
SESSION_SECRET=YOUR_SECURE_RANDOM_SESSION_SECRET_AT_LEAST_64_CHARACTERS
COOKIE_SECURE=true

# --- Domains & CORS ---
# Replace with your actual live domain (https)
CORS_ORIGIN=https://yourchurchdomain.com
APP_URL=https://yourchurchdomain.com

# --- Persistent Media Storage ---
# Use the absolute path to the persistent uploads folder
UPLOAD_BASE_DIR=/home/cpanelusername/hopfan_backend/uploads

# --- FFmpeg (Optional for Auto-Thumbnails) ---
# If your cPanel host provides ffmpeg (check with 'which ffmpeg'):
FFMPEG_PATH=/usr/bin/ffmpeg
```

> **Security Rules for Environment Variables**:
> - Never commit `.env` into Git repositories.
> - `SESSION_SECRET` must be at least 32 characters long and cannot contain `"hopfan-dev"` or `"REPLACE"`. The server will fail to start if an insecure secret is detected.
> - Ensure `COOKIE_SECURE=true` once SSL is active so that authentication cookies cannot be transmitted over plain HTTP.

---

## 8. Production MySQL Database Verification & Compatibility

The production database `houseof3_hopfan` has already been created in cPanel and populated from the local development database.

### Step 8.1: Verify User Privileges in cPanel

1. In cPanel, open **MySQL Databases**.
2. Scroll down to **Add User To Database**.
3. Select User: `houseof3_hopfan_user`.
4. Select Database: `houseof3_hopfan`.
5. Click **Add**.
6. Under **Manage User Privileges**, select **ALL PRIVILEGES**.
7. Click **Make Changes**.

### Step 8.2: Verify Database Tables in phpMyAdmin

1. Open **phpMyAdmin** from cPanel.
2. Select `houseof3_hopfan` in the left sidebar.
3. Confirm that all 17 expected application tables exist:
   - `roles`
   - `users`
   - `user_roles`
   - `sessions`
   - `content_items`
   - `sermons`
   - `ministries`
   - `events`
   - `leadership_profiles`
   - `history_milestones`
   - `gallery_items`
   - `prayer_requests`
   - `contact_messages`
   - `audit_logs`
   - `site_settings`
   - `media`
   - `schema_migrations`

---

## 9. Database Migrations: Safe & Reviewed Execution

### Current Schema Status:
The following migrations are present in `database/migrations/`:

| Migration File | Description | Impact |
| :--- | :--- | :--- |
| `001_initial_schema_mariadb.sql` | Base schema for all 17 tables | Non-destructive (`CREATE TABLE IF NOT EXISTS`) |
| `002_sermon_video_metadata.sql` | Adds `video_file_name`, `video_size_bytes`, `video_mime_type` to `sermons` | Safe, idempotent (`ADD COLUMN IF NOT EXISTS`) |
| `003_sermon_thumbnail_url.sql` | Adds optional `thumbnail_url` column to `sermons` | Safe, idempotent (`ADD COLUMN IF NOT EXISTS`) |

### How to Check and Apply Migrations via phpMyAdmin:

1. In phpMyAdmin, click on the **SQL** tab for `houseof3_hopfan`.
2. Check the current status by executing:
   ```sql
   SELECT * FROM schema_migrations;
   ```
3. If `002_sermon_video_metadata` is not listed, run the contents of [002_sermon_video_metadata.sql](file:///c:/Users/Josephine/Documents/ReactApps/hopfan/database/migrations/002_sermon_video_metadata.sql):
   ```sql
   ALTER TABLE sermons
     ADD COLUMN IF NOT EXISTS video_file_name VARCHAR(255) NULL AFTER video_url,
     ADD COLUMN IF NOT EXISTS video_size_bytes BIGINT UNSIGNED NULL AFTER video_file_name,
     ADD COLUMN IF NOT EXISTS video_mime_type VARCHAR(100) NULL AFTER video_size_bytes;

   CREATE TABLE IF NOT EXISTS schema_migrations (
     version VARCHAR(191) NOT NULL,
     applied_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
     PRIMARY KEY (version)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

   INSERT IGNORE INTO schema_migrations (version) VALUES ('002_sermon_video_metadata');
   ```
4. If you wish to enable the explicit `thumbnail_url` column in the `sermons` table, run [003_sermon_thumbnail_url.sql](file:///c:/Users/Josephine/Documents/ReactApps/hopfan/database/migrations/003_sermon_thumbnail_url.sql):
   ```sql
   ALTER TABLE sermons
     ADD COLUMN IF NOT EXISTS thumbnail_url VARCHAR(2048) NULL
       COMMENT 'Relative API path or external URL of the sermon thumbnail image'
       AFTER video_mime_type;

   INSERT IGNORE INTO schema_migrations (version) VALUES ('003_sermon_thumbnail_url');
   ```

> **Safety Assurance**: These scripts use `IF NOT EXISTS` and `INSERT IGNORE`. They will **never** drop tables, delete records, or truncate existing sermon entries.

---

## 10. Media Storage, Video Streaming & Thumbnail Processing

### Upload Directories
Uploaded sermon videos and thumbnails are stored on the server's local filesystem:
- Videos: `$UPLOAD_BASE_DIR/videos/`
- Thumbnails: `$UPLOAD_BASE_DIR/thumbnails/`

The server automatically creates these subdirectories on startup if they do not exist.

### Video Upload & Streaming Limits:
1. **Frontend Limit**: Max 200 MB per video file (enforced in `src/admin/ContentManager.tsx`).
2. **Backend Limit**: Max 200 MB (enforced by `multer` in `server/services/videoStorage.ts`).
3. **cPanel Server Limit**:
   - In cPanel, navigate to **Select PHP Version** > **Options** or **MultiPHP INI Editor**. Even though the backend is Node.js, web server buffers (e.g. Apache `LimitRequestBody`) must allow at least 200 MB requests.
   - If Apache returns `413 Request Entity Too Large`, add `LimitRequestBody 209715200` to `.htaccess`.

### Video Streaming (HTTP 206 Byte Ranges):
- The backend implements standard HTTP Range requests (`bytes=start-end/total`) via `streamVideoFile()` in `server/services/videoStorage.ts`.
- This enables instant seeking in browser video players and smooth mobile streaming without buffering the entire file.

### FFmpeg Thumbnail Generation:
- If FFmpeg is installed on your server (e.g., at `/usr/bin/ffmpeg`), the backend will automatically extract a high-quality frame from uploaded videos and store it in `$UPLOAD_BASE_DIR/thumbnails/`.
- **Graceful Fallback**: If FFmpeg is not available on your cPanel plan, the backend logs a warning, skips generation, and allows the admin to either upload a custom thumbnail image or provide a photo URL. Uploads and sermon creation will **never** fail due to FFmpeg being unavailable.

### Migrating Existing Local Media (Optional):
If you have videos uploaded during local testing in your local `uploads/` folder that you want on production:
1. Upload local `uploads/videos/*` files to `/home/<cpanel_user>/hopfan_backend/uploads/videos/`.
2. Upload local `uploads/thumbnails/*` files to `/home/<cpanel_user>/hopfan_backend/uploads/thumbnails/`.
3. Set file permissions to `644`.

---

## 11. Apache Configuration (`.htaccess`), SPA Routing & Reverse Proxy

The project includes a production `.htaccess` file in `public/.htaccess`, which is automatically placed in `public_html/`:

### Key Directives Included:

1. **SPA Client Routing**:
   ```apache
   RewriteEngine On
   RewriteCond %{REQUEST_FILENAME} !-f
   RewriteCond %{REQUEST_FILENAME} !-d
   RewriteCond %{REQUEST_URI} !^/api/
   RewriteRule ^ index.html [L]
   ```
   Ensures that URLs like `/sermons`, `/about`, `/admin`, and `/give` load `index.html` directly rather than causing Apache 404 errors on browser refresh.

2. **API Reverse Proxy (Same-Domain Setup)**:
   ```apache
   RewriteCond %{REQUEST_URI} ^/api/
   RewriteRule ^api/(.*)$ http://localhost:5000/api/$1 [P,L]
   ```
   *Note: If your cPanel host uses Phusion Passenger to mount the Node.js app at a subdomain or port, adjust the port (`5000`) to match your Passenger listener or configure Passenger via cPanel's Node.js selector.*

3. **Sensitive File Protection**:
   Blocks web visitors from accessing `.env`, `.git`, `.json`, `.sql`, or markdown files:
   ```apache
   <FilesMatch "(^\.env|\.git|tsconfig.*\.json|package.*\.json|pnpm-lock\.yaml|MYSQL_SETUP_GUIDE\.md|CPANEL_PRODUCTION_DEPLOYMENT_GUIDE\.md)">
     Order allow,deny
     Deny from all
   </FilesMatch>
   ```

4. **Security Headers**:
   ```apache
   <IfModule mod_headers.c>
     Header always set X-Content-Type-Options "nosniff"
     Header always set X-Frame-Options "SAMEORIGIN"
     Header always set Referrer-Policy "strict-origin-when-cross-origin"
   </IfModule>
   ```

---

## 12. SSL / HTTPS Enforcement & Security Headers

1. In cPanel, navigate to **SSL/TLS Status**.
2. Ensure your domain has an active SSL certificate (click **Run AutoSSL** if needed).
3. Once the certificate is installed and active, uncomment lines 7–9 in `public_html/.htaccess` to force HTTPS:
   ```apache
   RewriteEngine On
   RewriteCond %{HTTPS} off
   RewriteRule ^(.*)$ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
   ```
4. Verify that `COOKIE_SECURE=true` is set in your backend `.env` so that login session cookies are marked `Secure`.

---

## 13. Process Management, Startup & Restart Mechanisms

### To Start or Restart the Backend:
- In cPanel, go to **Setup Node.js App**.
- Locate your `hopfan_backend` application.
- Click the **Restart** button (🔄) to reload the application.
- Alternatively, via SSH or File Manager, trigger a restart by creating or touching the restart file:
  ```bash
  touch /home/<cpanel_user>/hopfan_backend/tmp/restart.txt
  ```

### Inspecting Backend Logs:
- In cPanel **Setup Node.js App**, click on your application and review the **Log File** field.
- By default, Passenger writes application errors to:
  ```text
  /home/<cpanel_user>/hopfan_backend/stderr.log
  ```
- Startup logs and database connection status messages (`[HOPFAN Backend] Server running on port...`) will appear in this log file.

---

## 14. End-to-End Post-Deployment Verification Checklist

Once deployed, perform the following tests in your browser:

### 1. Public Pages & Client Routing
- [ ] Open `https://yourdomain.com/` — Home page renders with correct typography, images, and scriptures.
- [ ] Open `https://yourdomain.com/sermons` directly in a new tab (tests SPA deep routing).
- [ ] Open `https://yourdomain.com/give` — Verify that M-Pesa Paybill (247247, Account 1190282585415), Bank details, PayPal, and Western Union details match approved church information.
- [ ] Open `https://yourdomain.com/about`, `/ministries`, `/events`, `/leadership`, `/contact`.

### 2. User Authentication & Role-Based Authorization
- [ ] Visit `https://yourdomain.com/admin/sign-in`.
- [ ] Click **"Don't have an account? Sign Up"** and register a new test member.
- [ ] Verify that registration assigns the `member` role and restricts access to administrative management.
- [ ] Sign in with the administrator account (`admin@hopfan.org` or your created admin account).
- [ ] Verify that the admin dashboard loads sermon lists, events, inbox messages, and settings.

### 3. Sermon Upload, Video Playback & Thumbnails
- [ ] In the admin dashboard, create a new sermon.
- [ ] Select and upload a test sermon video (MP4 format).
- [ ] Check thumbnail: either confirm auto-generation via FFmpeg or upload a custom image.
- [ ] Save the sermon and ensure the sermon appears in both the admin list and public `/sermons` page.
- [ ] Click the sermon on the public site and test playback: verify video plays and seeking works smoothly.

### 4. Interactive Forms
- [ ] Fill out the **Contact Us** form on the public site and submit. Verify success toast appears.
- [ ] Fill out a **Prayer Request** form and submit.
- [ ] In the admin dashboard under **Inbox**, confirm that the submitted messages appear.

---

## 15. Troubleshooting Common Production Issues

### Problem 1: 502 Bad Gateway / Application Not Responding
- **Cause**: Node.js backend failed to start or crashed on unhandled exception.
- **Remedy**:
  1. Inspect `/home/<cpanel_user>/hopfan_backend/stderr.log`.
  2. Check for missing environment variables: `DB_PASSWORD` or `SESSION_SECRET` must be set.
  3. Ensure `dist-server/package.json` contains `{"type": "commonjs"}`.

### Problem 2: 404 Not Found When Refreshing Inner Pages
- **Cause**: Apache `.htaccess` is missing from `public_html/` or `mod_rewrite` is not executing the SPA fallback rule.
- **Remedy**: Check that `public_html/.htaccess` exists (show hidden files in File Manager) and contains the `RewriteRule ^ index.html [L]` block.

### Problem 3: CORS Error in Browser Console
- **Cause**: `CORS_ORIGIN` in backend `.env` does not match the public website origin.
- **Remedy**: Ensure `CORS_ORIGIN=https://yourchurchdomain.com` (include `https://`, omit trailing slash).

### Problem 4: Database Connection Refused (`ECONNREFUSED`)
- **Cause**: Incorrect database host or credentials.
- **Remedy**: On most cPanel servers, `DB_HOST=localhost` (or `127.0.0.1`). Verify that `houseof3_hopfan_user` has been added to `houseof3_hopfan` with ALL PRIVILEGES.

### Problem 5: Video Upload Fails (413 Payload Too Large)
- **Cause**: Web server request size limit is smaller than 200 MB.
- **Remedy**: Add `LimitRequestBody 209715200` to `public_html/.htaccess`.

---

## 16. Backup & Safe Rollback Procedures

### Pre-Deployment Backup:
Before making any updates on the live server:
1. **Database Backup**: In cPanel, open **phpMyAdmin** > select `houseof3_hopfan` > click **Export** > **Quick** > **Format: SQL** > **Go**.
2. **Media Backup**: In File Manager, create a zip archive of `/home/<cpanel_user>/hopfan_backend/uploads/` and download it to your local machine.
3. **Frontend Backup**: Download a zip of `public_html/`.

### Deployment Rollback:
If an issue occurs after uploading a new version:
1. **Frontend**: Restore the previous `public_html/` zip archive.
2. **Backend**: Restore the previous `hopfan_backend/` zip archive and click **Restart** in Setup Node.js App.
3. **Database**: Since all migrations are non-destructive and backward-compatible, rolling back application code does not require rolling back the database schema.
