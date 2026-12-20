# HOPFAN — Production Deployment Checklist & Stop-and-Check Gates

Use this checklist during deployment to track your progress step-by-step.

> **CRITICAL RULE**: Each major phase ends with a **⛔ STOP & CHECK CHECKPOINT**.
> **Do NOT proceed to the next stage if any verification item at a checkpoint fails.**
> Investigate and resolve the issue before continuing.

---

## Pre-Deployment Decisions

- [ ] **Architecture Decision Confirmed**:
  - [ ] **Option B (Recommended for cPanel)**: Backend on subdomain (e.g., `api.yourdomain.com`), Frontend on main domain (`yourdomain.com`).
  - [ ] **Option A**: Same-domain with reverse proxy (`yourdomain.com/api` -> local port/socket). *(Requires confirming `mod_proxy` support with host).*
- [ ] **Database Credentials Ready**:
  - Database: `houseof3_hopfan`
  - User: `houseof3_hopfan_user`
  - Password: Secure production password ready to enter into server environment.
- [ ] **Domain & cPanel Access Verified**:
  - cPanel login credentials tested.
  - Primary domain and/or API subdomain created.

---

## Phase 1: Local Build & Package Verification

- [ ] **1.1 Configure Frontend API Target**:
  - In `.env` (or build environment):
    - If using Option B: `VITE_API_BASE_URL=https://api.yourdomain.com/api/v1`
    - If using Option A: `VITE_API_BASE_URL=/api/v1`
    - `VITE_API_MODE=real`
- [ ] **1.2 Run Local Typecheck**:
  ```powershell
  npm run typecheck
  ```
  *(Must exit with 0 errors).*
- [ ] **1.3 Run Local Full Build**:
  ```powershell
  npm run build:all
  ```
  *(Generates `dist/` and `dist-server/` with `dist-server/package.json`).*
- [ ] **1.4 Create Frontend Package**:
  ```powershell
  powershell -NoProfile -Command "& { Remove-Item 'dist\*.zip' -Force -ErrorAction SilentlyContinue; Add-Type -AssemblyName System.IO.Compression.FileSystem; `$src = (Resolve-Path 'dist').Path; `$dest = (Join-Path (Get-Location) 'hopfan-frontend.zip'); if (Test-Path `$dest) { Remove-Item `$dest -Force }; [System.IO.Compression.ZipFile]::CreateFromDirectory(`$src, `$dest, [System.IO.Compression.CompressionLevel]::Optimal, `$false); Write-Host 'hopfan-frontend.zip ready.' }"
  ```
- [ ] **1.5 Verify Frontend Package Contents**:
  ```powershell
  powershell -NoProfile -Command "& { Add-Type -AssemblyName System.IO.Compression.FileSystem; `$zip = [System.IO.Compression.ZipFile]::OpenRead('hopfan-frontend.zip'); Write-Host ('Entries: ' + `$zip.Entries.Count); Write-Host ('.htaccess present: ' + ((`$zip.Entries | Where-Object { `$_.FullName -eq '.htaccess' }) -ne `$null)); Write-Host ('index.html at root: ' + ((`$zip.Entries | Where-Object { `$_.FullName -eq 'index.html' }) -ne `$null)); Write-Host ('Nested dist/: ' + ((`$zip.Entries | Where-Object { `$_.FullName -like 'dist/*' -or `$_.FullName -like 'dist\*' }) -ne `$null)); `$zip.Dispose() }"
  ```
- [ ] **1.6 Create Backend Package**:
  ```powershell
  powershell -NoProfile -Command "& { Add-Type -AssemblyName System.IO.Compression.FileSystem; `$dest = (Join-Path (Get-Location) 'hopfan-backend.zip'); if (Test-Path `$dest) { Remove-Item `$dest -Force }; Compress-Archive -Path app.js, package.json, dist-server, uploads -DestinationPath `$dest -Force; Write-Host 'hopfan-backend.zip ready.' }"
  ```

---

### ⛔ STOP & CHECK CHECKPOINT 1: Local Build & Package Gate
| Check | Requirement | Pass? |
| :--- | :--- | :---: |
| `npm run typecheck` | 0 errors | [ ] |
| `npm run build:all` | Generated `dist/` and `dist-server/` | [ ] |
| `hopfan-frontend.zip` | `.htaccess` present = True | [ ] |
| `hopfan-frontend.zip` | `index.html` at root = True | [ ] |
| `hopfan-frontend.zip` | Nested `dist/` prefix = False | [ ] |
| `hopfan-backend.zip` | Contains `app.js`, `package.json`, `dist-server`, `uploads` | [ ] |

**DO NOT UPLOAD FILES TO CPANEL UNTIL ALL CHECKPOINT 1 ITEMS PASS.**

---

## Phase 2: Frontend Deployment (`public_html/`)

- [ ] **2.1 Document Root Confirmed**: Document root verified in cPanel (typically `public_html/`).
- [ ] **2.2 Existing Content Backed Up**: Any pre-existing files in `public_html/` compressed to `backup-frontend-previous.zip`.
- [ ] **2.3 Upload `hopfan-frontend.zip`**: Uploaded to `public_html/` via File Manager or SFTP.
- [ ] **2.4 Extract Archive**: Extracted directly to `/public_html`.
- [ ] **2.5 Delete Archive**: `hopfan-frontend.zip` deleted after extraction.
- [ ] **2.6 Verify File Locations (Show Hidden Files)**:
  - [ ] `public_html/index.html` exists at root.
  - [ ] `public_html/.htaccess` exists at root.
  - [ ] `public_html/assets/` folder exists.
  - [ ] `public_html/images/` folder exists.
  - [ ] **NO** `public_html/dist/` subfolder exists.

---

### ⛔ STOP & CHECK CHECKPOINT 2: Frontend Deployment Gate
| Check | Requirement | Pass? |
| :--- | :--- | :---: |
| Browser: `https://yourdomain.com` | Homepage renders HOPFAN styling, scriptures, and header | [ ] |
| Browser: `https://yourdomain.com/sermons` | Direct navigation renders Sermons page | [ ] |
| Browser: Refresh on `/sermons` (`F5`) | Page reloads without Apache 404 Not Found error | [ ] |
| Browser: `https://yourdomain.com/give` | Giving page renders M-Pesa, Bank, PayPal, Western Union info | [ ] |

**DO NOT PROCEED TO BACKEND SETUP UNTIL FRONTEND LOADS AND SPA ROUTING WORKS.**

---

## Phase 3: Backend Process Setup (Node.js App Manager)

- [ ] **3.1 Create Backend Directory**: `/home/<cpanel_user>/hopfan_backend` created outside `public_html`.
- [ ] **3.2 Upload `hopfan-backend.zip`**: Uploaded to `/home/<cpanel_user>/hopfan_backend/`.
- [ ] **3.3 Extract Backend Archive**: Extracted inside `hopfan_backend/`.
- [ ] **3.4 Verify Directory Permissions**:
  - `hopfan_backend/`: `755`
  - `hopfan_backend/uploads/`: `755`
  - `hopfan_backend/uploads/videos/`: `755`
  - `hopfan_backend/uploads/thumbnails/`: `755`
- [ ] **3.5 Configure Setup Node.js App in cPanel**:
  - Node.js version: `20.x` or `22.x` (LTS).
  - Application mode: `Production`.
  - Application root: `hopfan_backend`.
  - Application URL: Assigned to API domain/subdomain.
  - Application startup file: `app.js`.
- [ ] **3.6 Install Production Dependencies**: Click **Run NPM Install** in cPanel Node.js interface.
- [ ] **3.7 Configure Environment Variables in Node.js App Manager**:
  - [ ] `NODE_ENV=production`
  - [ ] `PORT=5000` *(or platform-assigned)*
  - [ ] `DB_HOST=localhost`
  - [ ] `DB_PORT=3306`
  - [ ] `DB_NAME=houseof3_hopfan`
  - [ ] `DB_USER=houseof3_hopfan_user`
  - [ ] `DB_PASSWORD=YOUR_ACTUAL_PRODUCTION_PASSWORD`
  - [ ] `SESSION_SECRET=RANDOM_64_CHAR_HEX_STRING`
  - [ ] `COOKIE_SECURE=true`
  - [ ] `COOKIE_SAME_SITE=lax` *(or `none` if subdomain without shared cookie domain)*
  - [ ] `CORS_ORIGIN=https://yourdomain.com`
  - [ ] `APP_URL=https://yourdomain.com`
  - [ ] `UPLOAD_BASE_DIR=/home/<cpanel_user>/hopfan_backend/uploads`
  - [ ] `FFMPEG_PATH=/usr/bin/ffmpeg` *(optional)*
- [ ] **3.8 Restart Application**: Click **Restart** button (🔄) in Node.js App Manager.

---

### ⛔ STOP & CHECK CHECKPOINT 3: Backend Process Gate
| Check | Requirement | Pass? |
| :--- | :--- | :---: |
| Process Status in cPanel | Shows "Running" | [ ] |
| Log File: `stderr.log` | No unhandled exception or crash | [ ] |
| Log Output | Shows `[HOPFAN Backend] Server running on port ...` | [ ] |

**DO NOT PROCEED UNTIL THE NODE.JS APPLICATION IS RUNNING WITHOUT CRASHING.**

---

## Phase 4: Live MySQL Database Integration

- [ ] **4.1 Verify User Privileges in cPanel MySQL Databases**:
  - `houseof3_hopfan_user` added to `houseof3_hopfan`.
  - Data privileges granted: `SELECT, INSERT, UPDATE, DELETE`.
  - Structure privileges granted: `CREATE, ALTER, INDEX, REFERENCES`.
  - Destructive privileges withheld: `DROP`, `GRANT OPTION`, `SUPER`.
- [ ] **4.2 Pre-Check Migration Status (phpMyAdmin)**:
  - Run in phpMyAdmin: `SELECT * FROM schema_migrations;`
  - Check sermons columns: `SHOW COLUMNS FROM sermons LIKE 'video_file_name';`
  - If `video_file_name` column is missing, apply `002_sermon_video_metadata.sql`.
- [ ] **4.3 Test Health Endpoint in Browser/Curl**:
  - Request: `https://api.yourdomain.com/api/health` (or `https://yourdomain.com/api/health`)

---

### ⛔ STOP & CHECK CHECKPOINT 4: Database Connection Gate
| Check | Requirement | Pass? |
| :--- | :--- | :---: |
| `GET /api/health` Response | `"status": "healthy"` | [ ] |
| `GET /api/health` Database Field | `"database": "connected"` | [ ] |
| `stderr.log` | Shows `[HOPFAN Backend] Database connection: OK` | [ ] |

**DO NOT ATTEMPT TO SIGN IN OR USE ADMIN FUNCTIONS IF DATABASE IS DISCONNECTED.**

---

## Phase 5: End-to-End Application & Go-Live Verification

- [ ] **5.1 Public Member Registration**:
  - Visit `/admin/sign-in` > click **Sign Up**.
  - Register test member: `testmember@hopfan.org`.
  - Verify account creates successfully.
- [ ] **5.2 Role-Based Access Enforcement**:
  - Sign in as `testmember@hopfan.org`.
  - Attempt to navigate to `/admin`.
  - Verify member cannot modify sermons, events, or view inbox messages.
- [ ] **5.3 Administrator Login**:
  - Sign in with church administrator account (`admin@hopfan.org` or your created admin).
  - Verify admin dashboard loads metrics, sermons, events, and inbox.
- [ ] **5.4 Sermon Video Upload & Storage**:
  - Create a new sermon and upload a test MP4 video (< 200 MB).
  - Verify upload succeeds.
  - Check File Manager: file stored persistently in `hopfan_backend/uploads/videos/`.
- [ ] **5.5 Thumbnail Display**:
  - Verify auto-generated thumbnail appears, or upload a custom image.
- [ ] **5.6 Public Sermon Playback & Video Seeking**:
  - Open sermon on public `/sermons` page.
  - Press play; jump to the middle of the video.
  - Verify video seeks immediately (HTTP 206 byte-range streaming).
- [ ] **5.7 Contact Form & Prayer Request Submission**:
  - Submit test contact message at `/contact`.
  - Submit test prayer request at `/prayer`.
  - In Admin Dashboard > **Inbox**, confirm both submissions appear.
- [ ] **5.8 Security Audit**:
  - Browser request to `https://yourdomain.com/.env` returns **403 Forbidden**.
  - Browser request to `https://yourdomain.com/package.json` returns **403 Forbidden**.
- [ ] **5.9 Application Restart Persistence**:
  - Restart Node.js app in cPanel.
  - Refresh public site and verify uploaded sermon video and database records persist intact.

---

### 🏁 FINAL GO-LIVE STATUS
When all Phase 5 items are checked, the HOPFAN church website is **fully production-ready and live**.
