# HOPFAN — MySQL Database Setup & Backend Integration Guide

This guide provides practical instructions for setting up, configuring, and verifying the **House of Prayer for All Nations (HOPFAN)** backend API with **MySQL/MariaDB via local XAMPP**.

---

## 1. Prerequisites & Environment Verification

### Verify XAMPP MySQL Service
1. Open the **XAMPP Control Panel**.
2. Click **Start** next to the **MySQL** module.
3. Verify that the port indicator shows `3306` (or your configured port) and that the status turns green.
4. Verify accessibility from the command line:
   ```powershell
   mysql -u root -e "SELECT VERSION();"
   ```
   *Confirmed environment in this repository:* MariaDB `10.4.32` running on port `3306` with user `root` and no password.

---

## 2. Database Creation & Schema Migration

### Step A: Create the Database
The project utilizes `hopfan_db` configured with `utf8mb4_unicode_ci` for MariaDB compatibility:
```powershell
mysql -u root -e "CREATE DATABASE IF NOT EXISTS hopfan_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

### Step B: Apply the Schema Migration
The repository includes an adapted migration file tailored for MariaDB 10.4+ and MySQL 8.0+:
- Schema file: [`database/migrations/001_initial_schema_mariadb.sql`](file:///c:/Users/Josephine/Documents/ReactApps/hopfan/database/migrations/001_initial_schema_mariadb.sql)

Run the migration from PowerShell:
```powershell
Get-Content database/migrations/001_initial_schema_mariadb.sql | mysql -u root hopfan_db
```

This creates all 17 tables:
- `roles`, `users`, `user_roles`, `sessions`
- `content_items`, `sermons`, `ministries`, `events`, `leadership_profiles`, `history_milestones`
- `media`, `gallery_items`
- `contact_messages`, `prayer_requests`
- `site_settings`, `audit_logs`, `schema_migrations`

---

## 3. Environment Configuration

Copy `.env.example` to `.env`:
```powershell
Copy-Item .env.example .env
```

Ensure your `.env` contains the required settings:
```ini
# Backend API Port & Runtime
PORT=5000
NODE_ENV=development

# MySQL Database (XAMPP default settings)
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=hopfan_db

# Security & Sessions
SESSION_SECRET=hopfan-dev-secret-key-32-chars-long-123456
COOKIE_SECURE=false

# Frontend Configuration (Vite)
VITE_API_MODE=real
VITE_API_BASE_URL=/api/v1
```

---

## 4. Install Dependencies & Seed Initial Content

### Install Packages
If you haven't already installed dependencies:
```powershell
pnpm install
```

### Seed Initial Content & Default Administrator
Run the database seed script:
```powershell
pnpm db:seed
```
This automatically seeds:
- System roles (`admin`, `member`)
- Initial administrator account:
  - **Email**: `admin@hopfan.org`
  - **Password**: `Admin@Hopfan2025!`
- Approved church ministries (Prayer & Worship, Children, Youth, Women, Community Care, Outreach)
- Church events (Sunday Worship Service, Women's Gathering, Village Crusade)
- Church leadership profiles (Apostle Stephen Karisa Iha)
- History milestones (2005, 2007, Today)
- Community & impact gallery items (8 items)
- Initial published sermons (3 items)

---

## 5. Provisioning Additional Administrators

To create an additional administrator account or update credentials:
```powershell
pnpm admin:create -- --email pastor@hopfan.org --password "SecurePassword123!" --name "Pastoral Lead"
```
The script hashes passwords with bcrypt (cost factor 10) and ensures the `admin` role is granted in `user_roles`.

---

## 6. Running the Application Locally

The application runs in two coordinated processes:

### Terminal 1: Backend Express Server
```powershell
pnpm server
```
*Runs on `http://localhost:5000`. Connects to MySQL pool and logs confirmation.*

For auto-reloading development mode:
```powershell
pnpm server:dev
```

### Terminal 2: Frontend Vite Development Server
```powershell
npm run dev
```
*Runs on `http://localhost:8443`. Proxies `/api` requests to `http://localhost:5000`.*

---

## 7. Verifying End-to-End Functionality

### Health Check
```powershell
curl http://localhost:5000/api/health
```
Expected response:
```json
{"status":"healthy","database":"connected","timestamp":"..."}
```

### Public Endpoints Verification
- Public content: `GET http://localhost:8443/api/v1/sermons`
- Public content: `GET http://localhost:8443/api/v1/ministries`
- Public content: `GET http://localhost:8443/api/v1/events`
- Public content: `GET http://localhost:8443/api/v1/leadership`

### Form Submissions
Submit test contact message:
```powershell
curl -X POST http://localhost:8443/api/v1/contact-messages -H "Content-Type: application/json" -d "{\"name\":\"Test Visitor\",\"email\":\"visitor@example.com\",\"subject\":\"General Enquiry\",\"message\":\"Testing database connection.\"}"
```

Submit test prayer request:
```powershell
curl -X POST http://localhost:8443/api/v1/prayer-requests -H "Content-Type: application/json" -d "{\"name\":\"Prayer Seeker\",\"contact\":\"seeker@example.com\",\"request\":\"Please pray for our family.\",\"confidential\":true}"
```

### Admin Authentication & Dashboard
1. Open `http://localhost:8443/admin/sign-in` in your browser.
2. Sign in with:
   - **Email:** `admin@hopfan.org`
   - **Password:** `Admin@Hopfan2025!`
3. Verify that `/admin` displays live metrics calculated directly from MySQL.
4. Navigate to `/admin/inbox/contact` to review and respond to incoming messages.
5. Navigate to `/admin/content/sermons` to add, edit, or publish sermons.

---

## 8. Common Troubleshooting & Diagnostics

| Issue | Cause | Solution |
| :--- | :--- | :--- |
| `ECONNREFUSED 127.0.0.1:3306` | MySQL service is stopped in XAMPP | Open XAMPP Control Panel and start MySQL. Check if port 3306 is blocked. |
| `Access denied for user 'root'@'localhost'` | Root password is not blank | Update `DB_PASSWORD` in `.env` to match your XAMPP root password. |
| Collation error `Unknown collation: 'utf8mb4_0900_ai_ci'` | MariaDB does not support MySQL 8 collation | Use `database/migrations/001_initial_schema_mariadb.sql` which uses `utf8mb4_unicode_ci`. |
| Admin session expires immediately | MariaDB implicit `ON UPDATE CURRENT_TIMESTAMP` on first TIMESTAMP column | `sessions.expires_at` is defined as `DATETIME(6)` to prevent automatic current timestamp updates. |
| Vite preview cannot reach `/api/v1` | Backend Express server is not running | Start backend with `pnpm server`. Verify proxy in `vite.config.ts`. |
