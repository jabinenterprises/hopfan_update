# HOPFAN — Production Deployment & Live Server Operations Guide

This guide is an audited, project-specific operational manual for deploying the **House of Prayer for All Nations (HOPFAN)** church web application to a live cPanel hosting environment running Apache, Node.js, and MySQL/MariaDB.

---

## Table of Contents

1. [Technical Audit & Findings Classification](#1-technical-audit--findings-classification)
2. [Application Architecture & Hosting Topologies](#2-application-architecture--hosting-topologies)
3. [Stage A: Production Preparation & Build Verification](#3-stage-a-production-preparation--build-verification)
4. [Stage B: Frontend Packaging & cPanel Deployment (`public_html/`)](#4-stage-b-frontend-packaging--cpanel-deployment-public_html)
5. [Stage C: Backend Deployment & cPanel Node.js Application Manager](#5-stage-c-backend-deployment--cpanel-nodejs-application-manager)
6. [Stage D: Live MySQL Database Integration (`houseof3_hopfan`)](#6-stage-d-live-mysql-database-integration-houseof3_hopfan)
7. [Stage E: Persistent Media Storage, Videos & Thumbnails](#7-stage-e-persistent-media-storage-videos--thumbnails)
8. [Stage F: Domain, SSL/HTTPS, Routing & Apache `.htaccess`](#8-stage-f-domain-sslhttps-routing--apache-htaccess)
9. [Administrative Access & Authorization Verification](#9-administrative-access--authorization-verification)
10. [End-to-End Post-Deployment Verification Checklist](#10-end-to-end-post-deployment-verification-checklist)
11. [Troubleshooting Guide for Production Failures](#11-troubleshooting-guide-for-production-failures)
12. [Safe Backups, Updates, and Rollback Procedures](#12-safe-backups-updates-and-rollback-procedures)

---

## 1. Technical Audit & Findings Classification

Every instruction, command, and configuration in this guide has been audited against the HOPFAN codebase. Findings are classified as follows:

| Component / Claim | Classification | Status & Audit Detail |
| :--- | :---: | :--- |
| **Frontend Build Tools** (`npm run build`, `npm run typecheck`) | **[Verified]** | Confirmed in `package.json` and `vite.config.ts`. Compiles clean bundles to `dist/`. |
| **Server Build & CommonJS Boundary** (`npm run build:server`) | **[Verified]** | Uses `tsconfig.server.json` and `server/scripts/postbuild.js` to emit `dist-server/package.json` (`type: commonjs`). |
| **PowerShell ZIP Packaging** | **[Corrected]** | Naive `Compress-Archive -Path dist\*` can omit hidden files (`.htaccess`) and include stale artifacts. Replaced with verified .NET `ZipFile::CreateFromDirectory` procedure. |
| **Port Resolution for Passenger** | **[Corrected]** | `server/index.ts` previously used `parseInt(process.env.PORT)`. Phusion Passenger can supply socket paths or port strings. Updated to safely handle numbers, port strings, or socket paths. |
| **Apache `[P]` Reverse Proxy** | **[Requires Hosting Confirmation]** | Many shared cPanel hosts forbid `mod_proxy` in `.htaccess` (throws HTTP 500). Documented two hosting topologies: Subdomain routing (recommended) vs. Same-domain proxying. |
| **Database Identifier & User** | **[Verified]** | Configured for `houseof3_hopfan` and user `houseof3_hopfan_user`. Tested clean against local MySQL schema. |
| **Database Privileges** | **[Corrected]** | Replaced generic `ALL PRIVILEGES` recommendation with principle of least privilege (`SELECT, INSERT, UPDATE, DELETE` for runtime; `CREATE, ALTER, INDEX, REFERENCES` for migrations). |
| **Migration Syntax Compatibility** | **[Corrected]** | Added verification queries before running migrations, ensuring compatibility whether target is MariaDB 10.4+ or MySQL 8.0. |
| **Default Member Role on Registration** | **[Verified]** | `server/services/auth.ts` dynamically queries `roles` for `name = 'member'`. It does not hardcode role IDs. |
| **Server-Side Admin Enforcement** | **[Verified]** | `server/routes/admin.ts` enforces `requireAdmin` middleware on all endpoints (`HTTP 403` returned if non-admin). |
| **Sermon Video Streaming & Seeking** | **[Verified]** | `streamVideoFile()` in `videoStorage.ts` implements standard HTTP 206 Partial Content byte-range streaming. |
| **FFmpeg Thumbnail Graceful Fallback** | **[Verified]** | If FFmpeg is missing, `thumbnailService.ts` logs a warning and returns `null`; sermon save succeeds using image fallback. |
| **Live Database Connectivity & Playback** | **[Requires Manual Verification]** | Must be verified in the live hosting environment once credentials and media files are deployed. |

---

## 2. Application Architecture & Hosting Topologies

### Layer Breakdown

```text
┌────────────────────────────────────────────────────────────────────────┐
│                        VISITOR / BROWSER                               │
└───────────────────┬────────────────────────────────┬───────────────────┘
                    │ HTTPS Requests                 │ API Calls (/api/*)
                    ▼                                ▼
┌──────────────────────────────────────┐   ┌─────────────────────────────┐
│       APACHE (public_html/)          │   │  NODE.JS / PASSENGER        │
│  - Static React Single Page App      │   │  - Express 5 REST API       │
│  - Assets (hashed JS/CSS, images)    │   │  - Auth (bcrypt / sessions) │
│  - .htaccess (SPA fallback routing)  │   │  - Sermon streaming & upload│
└──────────────────────────────────────┘   └──────────────┬──────────────┘
                                                          │ Pool Queries
                                                          ▼
                                           ┌─────────────────────────────┐
                                           │       MYSQL DATABASE        │
                                           │     (houseof3_hopfan)       │
                                           └─────────────────────────────┘
```

---

### Choosing Your cPanel Architecture Topology

Before deploying, decide which of the following two architectures matches your cPanel account:

#### Topology 1: Subdomain API (Recommended & Most Reliable on cPanel)
* **Frontend**: Hosted on `https://yourdomain.com` (`public_html/`).
* **Backend**: Hosted on a subdomain, e.g. `https://api.yourdomain.com` (pointed to `/home/<user>/hopfan_backend`).
* **Why this is recommended**:
  - Requires **zero** Apache `mod_proxy` privileges in `.htaccess`.
  - Avoids port conflicts with other shared hosting users.
  - Phusion Passenger handles `api.yourdomain.com` natively.
  - The React build uses `VITE_API_BASE_URL=https://api.yourdomain.com/api/v1`.
  - Backend CORS allows `https://yourdomain.com` with `credentials: true`.

#### Topology 2: Same-Domain with Apache Reverse Proxy
* **Frontend**: Hosted on `https://yourdomain.com` (`public_html/`).
* **Backend**: Running on a local port (e.g. `5000`) or Passenger socket.
* **Apache Routing**: `.htaccess` rewrites `/api/*` to `http://127.0.0.1:5000/api/*` via `[P,L]`.
* **Important Hosting Prerequisite**: You **must confirm** with your hosting provider that Apache `mod_proxy` and `mod_proxy_http` are enabled and permitted in `.htaccess`. If forbidden, using `[P]` will cause an **HTTP 500 Internal Server Error**.

---

## 3. Stage A: Production Preparation & Build Verification

Perform these steps on your local machine before packaging anything.

### Step A.1: Configure Frontend API Target
Open `.env` (or configure your build environment variables):

* **For Topology 1 (Subdomain API)**:
  ```ini
  VITE_API_MODE=real
  VITE_API_BASE_URL=https://api.yourdomain.com/api/v1
  ```
* **For Topology 2 (Same-Domain Proxy)**:
  ```ini
  VITE_API_MODE=real
  VITE_API_BASE_URL=/api/v1
  ```

> **Security Rule**: `VITE_*` variables are baked into public JavaScript bundles during compilation. Never include database passwords or server secrets in `VITE_*` variables.

### Step A.2: Execute Local Verification & Compilation
Run the verified build commands from your project root:

```powershell
# 1. Typecheck the entire project (must pass with 0 errors)
npm run typecheck

# 2. Build both frontend and backend bundles
npm run build:all
```

**What this produces**:
1. `dist/`: Contains `index.html`, `assets/`, `images/`, `robots.txt`, and `dist/.htaccess`.
2. `dist-server/`: Contains compiled Node.js CommonJS server files and `dist-server/package.json` (`{"type": "commonjs"}`).

---

## 4. Stage B: Frontend Packaging & cPanel Deployment (`public_html/`)

### The Packaging Pitfalls Corrected:
1. **Directory Nesting**: Zipping the `dist` folder directly results in `public_html/dist/index.html`. Apache expects `public_html/index.html`.
2. **Hidden Dotfiles**: Windows PowerShell's standard `Compress-Archive` with wildcards can skip `.htaccess`.
3. **Stale Archives**: Any existing `dist.zip` inside `dist/` must be cleaned up before packaging.

---

### Step B.1: Reliable .NET Packaging Procedure (Local PowerShell)

Run this tested script from your project root:

```powershell
powershell -NoProfile -Command "& {
  # Clean up any stale zip inside dist
  Remove-Item 'dist\*.zip' -Force -ErrorAction SilentlyContinue
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  `$src = (Resolve-Path 'dist').Path
  `$dest = (Join-Path (Get-Location) 'hopfan-frontend.zip')
  if (Test-Path `$dest) { Remove-Item `$dest -Force }
  [System.IO.Compression.ZipFile]::CreateFromDirectory(`$src, `$dest, [System.IO.Compression.CompressionLevel]::Optimal, `$false)
  Write-Host 'Packaging complete: hopfan-frontend.zip'
}"
```

---

### Step B.2: Verify Archive Contents Before Upload
Run this verification command locally:

```powershell
powershell -NoProfile -Command "& {
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  `$zip = [System.IO.Compression.ZipFile]::OpenRead('hopfan-frontend.zip')
  Write-Host ('Total Entries: ' + `$zip.Entries.Count)
  Write-Host ('.htaccess present: ' + ((`$zip.Entries | Where-Object { `$_.FullName -eq '.htaccess' }) -ne `$null))
  Write-Host ('index.html at root: ' + ((`$zip.Entries | Where-Object { `$_.FullName -eq 'index.html' }) -ne `$null))
  Write-Host ('Nested dist/ prefix: ' + ((`$zip.Entries | Where-Object { `$_.FullName -like 'dist/*' -or `$_.FullName -like 'dist\*' }) -ne `$null))
  `$zip.Dispose()
}"
```

**Expected Verification Output**:
* `Total Entries`: > 80
* `.htaccess present`: **True**
* `index.html at root`: **True**
* `Nested dist/ prefix`: **False**

---

### Step B.3: Upload & Extract into `public_html` (cPanel)

1. Log into **cPanel** > open **File Manager**.
2. Navigate to `public_html/` (or your addon domain root).
3. If files exist, select them and click **Compress** to create a backup (e.g. `backup-frontend-old.zip`).
4. Click **Upload** and upload `hopfan-frontend.zip`.
5. In File Manager, right-click `hopfan-frontend.zip` > select **Extract** > extract to `/public_html`.
6. Enable **"Show Hidden Files (dotfiles)"** in File Manager Settings.
7. Confirm that `public_html/.htaccess` and `public_html/index.html` exist directly under `public_html/`.
8. Delete `hopfan-frontend.zip`.

---

## 5. Stage C: Backend Deployment & cPanel Node.js Application Manager

The backend is an active Express 5 application and must be deployed outside `public_html/`.

### Step C.1: Package the Backend Server (Local PowerShell)

Run this command from your project root:

```powershell
powershell -NoProfile -Command "& {
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  `$dest = (Join-Path (Get-Location) 'hopfan-backend.zip')
  if (Test-Path `$dest) { Remove-Item `$dest -Force }
  Compress-Archive -Path app.js, package.json, dist-server, uploads -DestinationPath `$dest -Force
  Write-Host 'Backend package created: hopfan-backend.zip'
}"
```

---

### Step C.2: Upload Backend to cPanel
1. In cPanel **File Manager**, navigate to your home directory: `/home/<cpanel_user>/`.
2. Click **+ Folder** and create `hopfan_backend`.
3. Open `hopfan_backend/` and upload `hopfan-backend.zip`.
4. Extract `hopfan-backend.zip` inside `/home/<cpanel_user>/hopfan_backend/`.
5. Set directory permissions:
   - `hopfan_backend/`: `755`
   - `hopfan_backend/uploads/`: `755`
   - `hopfan_backend/uploads/videos/`: `755`
   - `hopfan_backend/uploads/thumbnails/`: `755`

---

### Step C.3: Configure cPanel Setup Node.js App
1. In cPanel, search for and open **Setup Node.js App** (CloudLinux Node.js Selector).
2. Click **Create Application**.
3. Configure the application:
   - **Node.js version**: `20.x` or `22.x` (LTS).
   - **Application mode**: `Production`.
   - **Application root**: `hopfan_backend`.
   - **Application URL**: Select your API domain/subdomain (e.g. `api.yourdomain.com` or your primary domain).
   - **Application startup file**: `app.js`.
4. Click **Create**.
5. Click **Run NPM Install** (or access cPanel Terminal, enter the virtualenv, and run `npm install --omit=dev`).

---

### Step C.4: Configure Backend Environment Variables
In **Setup Node.js App** > **Environment variables** (or via a `.env` file inside `/home/<cpanel_user>/hopfan_backend/` with `600` permissions):

```ini
NODE_ENV=production
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_NAME=houseof3_hopfan
DB_USER=houseof3_hopfan_user
DB_PASSWORD=YOUR_ACTUAL_PRODUCTION_DB_PASSWORD
SESSION_SECRET=GENERATE_RANDOM_SECRET_AT_LEAST_64_CHARACTERS
COOKIE_SECURE=true
COOKIE_SAME_SITE=lax
COOKIE_DOMAIN=
CORS_ORIGIN=https://yourdomain.com
APP_URL=https://yourdomain.com
UPLOAD_BASE_DIR=/home/cpanelusername/hopfan_backend/uploads
FFMPEG_PATH=/usr/bin/ffmpeg
```

> **Verification Note**: `SESSION_SECRET` must be at least 32 characters long. In production, `server/index.ts` automatically halts if `SESSION_SECRET` is missing, short, or set to a development placeholder.

---

### Step C.5: Restart the Application
* Click the **Restart** button (🔄) in the cPanel Node.js interface.
* Or run: `touch /home/<cpanel_user>/hopfan_backend/tmp/restart.txt`.
* View `/home/<cpanel_user>/hopfan_backend/stderr.log` to confirm startup:
  ```text
  [HOPFAN Backend] Server running on port ... (production)
  [HOPFAN Backend] Database connection: OK
  ```

---

## 6. Stage D: Live MySQL Database Integration (`houseof3_hopfan`)

### Step D.1: Recommended Database Privileges (Least Privilege)
In cPanel > **MySQL Databases**, when adding `houseof3_hopfan_user` to `houseof3_hopfan`:

* **Required Data Privileges**: `SELECT`, `INSERT`, `UPDATE`, `DELETE`
* **Required Structure Privileges**: `CREATE`, `ALTER`, `INDEX`, `REFERENCES`
* **Withhold Administrative Privileges**: Do **not** grant `DROP`, `GRANT OPTION`, `SUPER`, `PROCESS`, or `FILE`. This safeguards production tables against accidental deletion.

---

### Step D.2: Confirm Schema & Apply Idempotent Migrations

Open **phpMyAdmin** > select `houseof3_hopfan`.

1. **Check Migration History**:
   ```sql
   SELECT * FROM schema_migrations;
   ```
2. **Pre-check Sermon Columns**:
   ```sql
   SHOW COLUMNS FROM sermons LIKE 'video_file_name';
   ```
3. **If `video_file_name` is missing**, execute Migration 002:
   ```sql
   ALTER TABLE sermons
     ADD COLUMN video_file_name VARCHAR(255) NULL AFTER video_url,
     ADD COLUMN video_size_bytes BIGINT UNSIGNED NULL AFTER video_file_name,
     ADD COLUMN video_mime_type VARCHAR(100) NULL AFTER video_size_bytes;

   CREATE TABLE IF NOT EXISTS schema_migrations (
     version VARCHAR(191) NOT NULL,
     applied_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
     PRIMARY KEY (version)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

   INSERT IGNORE INTO schema_migrations (version) VALUES ('002_sermon_video_metadata');
   ```
4. **Optional Migration 003 (Thumbnail Column)**:
   ```sql
   SHOW COLUMNS FROM sermons LIKE 'thumbnail_url';
   ```
   If missing and desired:
   ```sql
   ALTER TABLE sermons
     ADD COLUMN thumbnail_url VARCHAR(2048) NULL
       COMMENT 'Relative API path or external URL of the sermon thumbnail image'
       AFTER video_mime_type;

   INSERT IGNORE INTO schema_migrations (version) VALUES ('003_sermon_thumbnail_url');
   ```

---

### Step D.3: Test Health Endpoint
Browse to:
```text
https://api.yourdomain.com/api/health   (or https://yourdomain.com/api/health)
```
**Expected Response**:
```json
{
  "status": "healthy",
  "database": "connected",
  "environment": "production",
  "timestamp": "2026-10-13T17:00:00.000Z"
}
```

---

## 7. Stage E: Persistent Media Storage, Videos & Thumbnails

### Classification of Media Assets

| Asset Type | Storage Location | Persistence Rule | Transfer Method |
| :--- | :--- | :---: | :--- |
| **Static UI Assets** (Logos, icons, hero banners) | `public/images/` → `dist/images/` | Static | Bundled in frontend ZIP |
| **Church Gallery Photos** | `dist/images/` | Static | Bundled in frontend ZIP |
| **Uploaded Sermon Videos** (MP4/WebM) | `$UPLOAD_BASE_DIR/videos/` | Persistent | Kept in backend `uploads/videos/` |
| **Generated Thumbnails** | `$UPLOAD_BASE_DIR/thumbnails/` | Persistent | Kept in backend `uploads/thumbnails/` |

---

### Video Upload Limits & Playback
* **Application Size Limit**: Max 200 MB per video (enforced by frontend validator and backend Multer middleware).
* **Streaming (HTTP 206)**: Verified `streamVideoFile()` serves byte-range chunks. Video scrub/seeking works smoothly in all modern browsers.
* **FFmpeg Graceful Degradation**: If FFmpeg is not installed on your cPanel server, the backend catches the error, logs a warning, and returns `null`. The administrator can either upload a custom image or enter a photo URL. Sermon creation **never** crashes.

---

## 8. Stage F: Domain, SSL/HTTPS, Routing & Apache `.htaccess`

### Reviewing the Rules in `public_html/.htaccess`

1. **HTTPS Enforcement**: Once AutoSSL is active, uncomment lines 7–9:
   ```apache
   RewriteEngine On
   RewriteCond %{HTTPS} off
   RewriteRule ^(.*)$ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
   ```
2. **Sensitive File Protection**:
   Blocks direct browser download of `.env`, `.git`, `.json`, `.sql`, and markdown documents.
3. **React Single Page Application Routing**:
   ```apache
   RewriteEngine On
   RewriteCond %{REQUEST_FILENAME} !-f
   RewriteCond %{REQUEST_FILENAME} !-d
   RewriteCond %{REQUEST_URI} !^/api/
   RewriteRule ^ index.html [L]
   ```
   *Note the `RewriteCond %{REQUEST_URI} !^/api/` condition: This guarantees that failed API calls never silently return `index.html`.*

---

## 9. Administrative Access & Authorization Verification

### User Roles & Default Assignment
* **Member Role (Default)**: Public registration at `/admin/sign-in` > Sign Up assigns role `'member'` dynamically from the `roles` table.
* **Admin Role (Protected)**: Role `'admin'` grants full administrative access.
* **Server-Side Enforcement**: `server/routes/admin.ts` mounts `requireAdmin` across all routes. Even if an attacker attempts to forge API calls directly to `/api/v1/admin/*`, the server checks `req.user.roles.includes("admin")` and responds with **HTTP 403 Forbidden**.

### Creating an Administrator via Terminal
If you need to provision a new administrator:
```powershell
npx tsx server/scripts/create-admin.ts --email pastor@hopfan.org --password "YourStrongPassword123!" --name "Pastoral Lead"
```
*(Bcrypt cost factor 10 is applied automatically).*

---

## 10. End-to-End Post-Deployment Verification Checklist

Run this checklist immediately following deployment:

- [ ] **1. Public Website Loads over HTTPS**
  - Browse to `https://yourdomain.com`. Verify SSL lock icon.
- [ ] **2. Deep Routing & Page Refresh**
  - Navigate to `https://yourdomain.com/sermons` and press `Ctrl + F5`. Page must render correctly without returning Apache 404.
- [ ] **3. Backend Health Check**
  - Query `/api/health`. Expected response: `"status": "healthy"`, `"database": "connected"`.
- [ ] **4. Donation Information Integrity**
  - Check `/give`. Confirm church accounts:
    - **M-Pesa Paybill**: `247247`, Account: `1190282585415`
    - **Bank Transfer**: Spring Of Miracles Ministry / House Of Prayer For All Nations, Account: `1190282585415`
    - **PayPal**: `kkarisa810@gmail.com`
    - **Western Union**: `Stephen Karisa Iha`
- [ ] **5. Member Registration**
  - Register a new account. Verify user record is created in MySQL with role `'member'`.
- [ ] **6. Authorization Boundary Verification**
  - Log in with the test member account. Attempt to access `/admin`. Verify member is redirected or denied access.
- [ ] **7. Admin Login & Dashboard**
  - Log in with an administrator account. Confirm sermons, inbox, and events load.
- [ ] **8. Sermon Video Upload & Seeking**
  - Upload a test MP4 video. Confirm file is stored in `uploads/videos/`. On the public site, confirm playback and seek bar function properly.
- [ ] **9. Contact & Prayer Forms**
  - Submit test messages at `/contact` and `/prayer`. Confirm records appear in `contact_messages` and `prayer_requests`.
- [ ] **10. Security Audit**
  - Request `https://yourdomain.com/.env` or `https://yourdomain.com/package.json`. Confirm server returns **403 Forbidden**.

---

## 11. Troubleshooting Guide for Production Failures

| Symptom | Root Cause | Solution |
| :--- | :--- | :--- |
| **Blank White Screen** | Nested `dist/` directory or missing `index.html`. | Check `public_html/`. If files are inside `public_html/dist/`, move them to `public_html/`. |
| **404 on Refreshing `/sermons`** | Missing `public_html/.htaccess`. | Ensure `.htaccess` was extracted to `public_html/`. Check File Manager settings to show dotfiles. |
| **502 Bad Gateway on API** | Node.js backend crashed or stopped. | Inspect `/home/<user>/hopfan_backend/stderr.log`. Check for missing `DB_PASSWORD` or `SESSION_SECRET`. |
| **500 Internal Server Error on API** | `mod_proxy` flag `[P]` unsupported in `.htaccess`. | Switch to **Topology 1 (Subdomain API)** where Passenger handles the API domain natively without Apache proxy rules. |
| **Database `ECONNREFUSED`** | Incorrect `DB_HOST` or stopped MySQL service. | Ensure `DB_HOST=localhost`. Verify database user privileges in cPanel MySQL Databases. |
| **CORS Errors in Console** | Mismatch between browser URL and `CORS_ORIGIN`. | Ensure `CORS_ORIGIN=https://yourdomain.com` (include `https://`, no trailing slash). |
| **Video Upload Returns 413** | Web server request body limit exceeded. | Add `LimitRequestBody 209715200` to `public_html/.htaccess`. |
| **Missing Auto-Thumbnails** | FFmpeg binary not available on cPanel host. | Normal fallback behavior: upload custom thumbnail image or provide photo URL in the admin form. |

---

## 12. Safe Backups, Updates, and Rollback Procedures

### Updating Frontend in the Future:
1. Rebuild locally: `npm run build`.
2. Package using the .NET PowerShell script in [Step B.1](#step-b1-reliable-net-packaging-procedure-local-powershell).
3. In cPanel File Manager, compress current `public_html/` contents to `backup-frontend-old.zip`.
4. Upload and extract new `hopfan-frontend.zip` into `public_html/`.
5. *Note: This updates frontend files without modifying the database or uploaded videos.*

### Database Backup (phpMyAdmin):
1. In cPanel, open **phpMyAdmin** > select `houseof3_hopfan`.
2. Click **Export** > **Quick** > **SQL** > **Export**.

### Rollback Strategy:
* **Frontend**: Extract previous backup ZIP into `public_html/`.
* **Backend**: Restore previous `hopfan_backend` backup archive and click **Restart** in Setup Node.js App.
* **Database**: Migrations are strictly additive (`ADD COLUMN`). No destructive schema rollback is necessary.
