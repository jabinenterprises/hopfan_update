# HOPFAN — Localhost Setup & Operations Guide

This guide provides clear, practical instructions for running the complete **House of Prayer for All Nations (HOPFAN)** church application locally on your Windows machine, including the React frontend, Node.js/Express backend API, and MySQL database.

---

## Table of Contents

1. [Understanding Why You Saw "database: disconnected"](#1-understanding-why-you-saw-database-disconnected)
2. [Local Application Architecture](#2-local-application-architecture)
3. [Prerequisites Checklist](#3-prerequisites-checklist)
4. [Pre-Flight Check: Clearing Orphaned Background Processes](#4-pre-flight-check-clearing-orphaned-background-processes)
5. [Step-by-Step: How to Run the Application on Localhost](#5-step-by-step-how-to-run-the-application-on-localhost)
6. [Verified Local Administrator Credentials](#6-verified-local-administrator-credentials)
7. [Testing and Verifying Full Local Functionality](#7-testing-and-verifying-full-local-functionality)
8. [How to Stop the Servers Cleanly](#8-how-to-stop-the-servers-cleanly)
9. [Localhost Troubleshooting](#9-localhost-troubleshooting)

---

## 1. Understanding Why You Saw "database: disconnected"

When you ran `curl http://localhost:5000/api/health` and received:

```json
{"status":"degraded","database":"disconnected","environment":"development","timestamp":"2026-10-15T20:16:33.109Z"}
```

Here is exactly what happened under the hood:

1. **The Windows "Zombie Process" Pitfall**: On Windows PowerShell, when you close a terminal window or stop a command, child Node.js processes sometimes do not shut down completely. They continue running invisibly in the background.
2. **Port 5000 Was Blocked**: A stale Node process was running on port 5000 from an earlier session (started when MySQL was offline).
3. **The New Server Could Not Bind**: When you ran `pnpm server:dev`, it could not bind to port 5000 because the old zombie process was already holding that port.
4. **Curl Talked to the Zombie Process**: When you sent the curl request to port 5000, you were actually receiving responses from the old stale process with the broken connection, not your newly launched server!

We have identified and killed the orphan background process and verified that the database connection test returns:

```json
{"status":"healthy","database":"connected","environment":"development"}
```

---

## 2. Local Application Architecture

To run the complete web app on localhost, **two active servers** must run alongside MySQL:

```text
┌─────────────────────────────────────────────────────────────┐
│                       BROWSER                               │
│              http://localhost:8443                          │
└──────────────┬───────────────────────────────┬──────────────┘
               │                               │
               │ (1) UI / HTML / CSS / JS       │ (2) API Requests (/api/*)
               ▼                               ▼
┌─────────────────────────────┐   ┌───────────────────────────┐
│   VITE DEV SERVER           │   │    EXPRESS BACKEND        │
│   Port: 8443                │──►│    Port: 5000             │
│   (Terminal 2: npm run dev) │   │    (Terminal 1: pnpm server)│
└─────────────────────────────┘   └─────────────┬─────────────┘
                                                │ (3) Database Pool
                                                ▼
                                  ┌───────────────────────────┐
                                  │    XAMPP MYSQL            │
                                  │    Port: 3306 (hopfan_db) │
                                  └───────────────────────────┘
```

1. **XAMPP MySQL (`localhost:3306`)**: Stores sermons, events, ministries, contact messages, user roles, and member records in the `hopfan_db` database.
2. **Express Backend API (`localhost:5000`)**: Connects to MySQL, handles authentication, sermon video streaming (HTTP 206), uploads, and form submissions.
3. **Vite Frontend Server (`localhost:8443`)**: Serves the React 19 Single Page Application and automatically proxies any request starting with `/api` to `http://localhost:5000`.

---

## 3. Prerequisites Checklist

Before running any terminal commands, ensure the following:

- [ ] **XAMPP MySQL is Running**: Open **XAMPP Control Panel** and ensure MySQL has a green indicator and is listening on port `3306`.
- [ ] **Database `hopfan_db` Exists**: In phpMyAdmin (`http://localhost/phpmyadmin`), confirm `hopfan_db` exists and has tables.
- [ ] **Local `.env` File Exists**: Verify `.env` in the project root has the following verified local settings:

```ini
# HOPFAN Local Development Environment
PORT=5000
NODE_ENV=development

# MySQL Database (XAMPP default)
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=hopfan_db

# Security & Sessions
SESSION_SECRET=hopfan-dev-secret-key-32-chars-long-123456
COOKIE_SECURE=false

# Frontend Configuration
VITE_API_MODE=real
VITE_API_BASE_URL=/api/v1
```

---

## 4. Pre-Flight Check: Clearing Orphaned Background Processes

Whenever you restart development, run this quick check in PowerShell to make sure ports `5000` and `8443` are free:

```powershell
# Check if port 5000 or 8443 is in use
Get-NetTCPConnection -LocalPort 5000, 8443 -ErrorAction SilentlyContinue | Select-Object LocalPort, State, OwningProcess
```

If any process is listed, kill it with this one-line command:

```powershell
# Kill any leftover node processes on port 5000
Get-NetTCPConnection -LocalPort 5000 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }

# Kill any leftover processes on port 8443
Get-NetTCPConnection -LocalPort 8443 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

---

## 5. Step-by-Step: How to Run the Application on Localhost

Follow these exact steps in order:

### Step 1: Start MySQL in XAMPP
1. Open the **XAMPP Control Panel**.
2. Click the **Start** button next to **MySQL**.
3. Verify that the word "MySQL" turns green and displays Port `3306`.

---

### Step 2: Start the Backend API (Terminal 1)
Open PowerShell in the project root (`c:\Users\Josephine\Documents\ReactApps\hopfan`) and run:

```powershell
pnpm server
```
*(Or use `pnpm server:dev` if you want auto-reloading when you edit server files).*

**Expected Terminal 1 Output**:
```text
◇ injected env (12) from .env
[HOPFAN Backend] Server running on port 5000 (development)
[HOPFAN Backend] Database connection: OK
```

> **Verification**: Open a second terminal or browser and check:
> `http://localhost:5000/api/health`
> It should return:
> `{"status":"healthy","database":"connected","environment":"development"}`

---

### Step 3: Start the Frontend Vite Server (Terminal 2)
Open a **new** PowerShell terminal in the project root and run:

```powershell
npm run dev
```
*(Or `pnpm dev`).*

**Expected Terminal 2 Output**:
```text
  VITE v8.0.5  ready in ... ms

  ➜  Local:   http://localhost:8443/
  ➜  Network: use --host to expose
```

---

### Step 4: Open the Website in Your Browser
Navigate to:
* **Public Website**: [http://localhost:8443/](http://localhost:8443/)
* **Admin Sign-In**: [http://localhost:8443/admin/sign-in](http://localhost:8443/admin/sign-in)

---

## 6. Verified Local Administrator Credentials

The local database (`hopfan_db`) contains the following pre-seeded administrator account:

| Field | Value |
| :--- | :--- |
| **Login URL** | [http://localhost:8443/admin/sign-in](http://localhost:8443/admin/sign-in) |
| **Email** | `admin@hopfan.org` |
| **Password** | `Admin@Hopfan2025!` |
| **Role** | `admin` |

*(Note: Do not use `SecurePassword123!` for `admin@hopfan.org`; that was only an example in the setup documentation. The actual seeded password in MySQL is `Admin@Hopfan2025!`)*.

### How to Create a New Custom Administrator
If you ever want to create another administrator account:
```powershell
npx tsx server/scripts/create-admin.ts --email pastor@hopfan.org --password "MyPassword123!" --name "Pastoral Lead"
```

---

## 7. Testing and Verifying Full Local Functionality

Run these quick checks in your browser to verify that the entire stack is working end-to-end:

### 1. Public Content Loads from MySQL
* Visit `http://localhost:8443/sermons`. You should see the sermons loaded directly from the MySQL database.
* Visit `http://localhost:8443/ministries` and `http://localhost:8443/events`.

### 2. Admin Login & Dashboard
* Go to `http://localhost:8443/admin/sign-in`.
* Enter `admin@hopfan.org` and `Admin@Hopfan2025!`.
* You will be logged in and taken to the **Admin Dashboard** (`/admin`), where you can manage sermons, events, and view incoming messages.

### 3. Contact & Prayer Submissions
* Go to `http://localhost:8443/contact` and submit a test message.
* Then log into the Admin Dashboard and click **Inbox**. Your submitted message will be visible in the inbox table!

### 4. Sermon Video Uploads
* In the Admin Dashboard, click **Sermons** > **Add Sermon**.
* Select a test MP4 video file from your computer.
* Click **Save Sermon**. The video is saved to `uploads/videos/` and is immediately playable on `http://localhost:8443/sermons` with working seek bar streaming.

---

## 8. How to Stop the Servers Cleanly

When you are done developing:
1. In Terminal 1 (Backend), press `Ctrl + C`. Type `Y` if prompted.
2. In Terminal 2 (Frontend), press `Ctrl + C`. Type `Y` if prompted.
3. In XAMPP Control Panel, you can click **Stop** next to MySQL if you want to shut down MySQL.

---

## 9. Localhost Troubleshooting

### Problem: `EADDRINUSE: address already in use :::5000`
* **Cause**: An orphaned background Node.js process is holding port 5000.
* **Fix**: Run in PowerShell:
  ```powershell
  Get-NetTCPConnection -LocalPort 5000 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
  ```
  Then restart `pnpm server`.

### Problem: `database: disconnected` on `/api/health`
* **Cause 1**: MySQL is not running in XAMPP. (Check XAMPP Control Panel; start MySQL).
* **Cause 2**: `.env` has an incorrect `DB_PORT`, `DB_NAME`, or password. Verify `DB_HOST=127.0.0.1` and `DB_NAME=hopfan_db`.
* **Cause 3**: A zombie process was holding port 5000 before MySQL started. Kill the process on port 5000 and run `pnpm server` again.

### Problem: Browser Shows 401 Unauthorized on Admin Login
* **Cause**: Incorrect password entered. Use `Admin@Hopfan2025!` for `admin@hopfan.org`.

### Problem: Browser Shows Mock Data Instead of Real Database Data
* **Cause**: Frontend is running in mock mode.
* **Fix**: Open `.env` and verify:
  ```ini
  VITE_API_MODE=real
  VITE_API_BASE_URL=/api/v1
  ```
  Restart `npm run dev` in Terminal 2.
