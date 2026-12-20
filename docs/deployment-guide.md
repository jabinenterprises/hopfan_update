Absolutely. Based on the deployment guide, checklist, and Antigravity's audit report you've shared, I'll walk you through deploying HOPFAN to your live cPanel hosting account, including getting the frontend, Node.js backend, MySQL database, administrator login, and sermon video uploads working together.

The most important thing is to proceed in stages. We will verify that each stage works before moving to the next, so that if something fails, we know exactly where to investigate.

# HOPFAN: Step-by-step production deployment guide

## First, understand what you are deploying

![The Best Church Websites of 2024 – Sunday Best | Custom Church Websites](https://images.openai.com/static-rsc-4/MAZr3LsdioIJ4dPMK0gNOP1FqPKpt7W4M2xv019ce7v7G6tTeg1l6DA-ygitz3K5eUn7XygCe3mmtGgBzeGlqwYMskEbIIFVyWQhidBlk2Asq_Up6oTQpzvc3HWUkcM7SRqit2OkQxmEj-6wAwoxnrCg-4QBBnLMxE4tzXLmr7w?purpose=inline)

Checking Favorites status

1. Frontend — your public website

Domain: `https://yourdomain.com`

Visitors will see the homepage, sermons, events, giving information, contact forms, and other pages. These files go into `public_html/`.

![ソフトウェア技術からお仕事を探す｜ライフエンジ](https://images.openai.com/static-rsc-4/0Oi0k1bmn7nTYvt7FwMobxgMf4ujPvFf3cwkc1-MQDc3qvEUYTNX6jxW89DxskA-BGVwukYw1pXVFSnmEyd4pMAsJOD9P4I0kRiakjLRG0E8o7xKeOpWWRKdtD3J_2fQ-sAYP1_Ubdq-4KqM54sZ43TB2EgMwNmk6SkaQEfMEXU?purpose=inline)

Checking Favorites status

2. Backend — the application server

Domain: `https://api.yourdomain.com`

This handles authentication, administrator operations, contact and prayer submissions, sermon uploads, and communication with MySQL. It runs as a Node.js application in cPanel.

![How is my database organized? - Wagon](https://images.openai.com/static-rsc-4/ZOP1vs2-moJd74D0q-tuDYfMVJBUDWIMM4jrz3SEjT9-FbPGpkd-C9hwHSRvJI_mvwPDUU_FWUKh0LQ7XTI5Cwq_C3lk1jI0mKrJmYqnyLnwLn0S522csKSPXh1KO5aLW6NVadt5BgejK5Pq3ZbFOkGBZn5Q9eCHd0y8FSlgxPc?purpose=inline)

Checking Favorites status

3. Database — persistent application data

Database: `houseof3_hopfan`

This stores member accounts, roles, sermons, events, contact messages, prayer requests, and other application records.

We will use a separate API subdomain, such as `api.yourdomain.com`, because it generally avoids the need for Apache reverse-proxy permissions on shared cPanel hosting.

The domain names above are examples. Replace them with your actual domain.

## Phase 1 — Prepare your hosting account

Do these tasks before uploading any files.

### Step 1.1: Log in to cPanel

Open your hosting provider's cPanel dashboard.

Confirm that you have access to these features:

* File Manager

* MySQL Databases

* phpMyAdmin

* Setup Node.js App

* Domains or Subdomains

* SSL/TLS Status

Stop here if Setup Node.js App is missing. Ask your hosting provider whether Node.js applications and the required Node.js version are supported by your hosting plan.

### Step 1.2: Confirm your domain and create the API subdomain

For example, suppose your church website uses:

* Main website: `hopfan.org`

* API: `api.hopfan.org`

In cPanel:

1. Open Domains or Subdomains, depending on your cPanel version.

2. Create `api.hopfan.org`.

3. Confirm that the subdomain belongs to your hosting account.

4. Check that its DNS record points to your hosting server.

5. Check that the API subdomain can receive an SSL certificate.

Do not proceed on the assumption that the subdomain is working merely because it appears in cPanel. DNS and HTTPS must eventually be verified.

### Step 1.3: Confirm the database

Open cPanel → MySQL Databases.

Your guide identifies these database details:

| Setting       | Value                  |
| ------------- | ---------------------- |
| Database      | `houseof3_hopfan`      |
| Database user | `houseof3_hopfan_user` |
| Database host | `localhost`            |
| Database port | `3306`                 |

Confirm that the database and user actually exist.

If the database already contains data, do not delete it or import a fresh schema over it. First take a backup.

If the database user is not associated with the database, add it and grant the required privileges. Your guide recommends `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `CREATE`, `ALTER`, `INDEX`, and `REFERENCES`; confirm the migration requirements before removing any other privileges.

### Step 1.4: Generate a production session secret

Your backend needs a strong, unique `SESSION_SECRET`.

On your local computer, open PowerShell and run:

PowerShell

```
-join ((1..32 | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256 }))
```

This generates a 64-character hexadecimal value. For stronger cryptographic randomness, you can instead use Node.js:

PowerShell

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Use the Node.js command where available. Store the resulting secret securely, and never commit it to Git or put it in frontend environment variables.

## Phase 2 — Prepare the application on your computer

These steps assume that the HOPFAN project is already on your computer and that you have the latest changes made by Antigravity.

### Step 2.1: Open the project folder

Open PowerShell in the HOPFAN project root — the folder containing `package.json`.

Run:

PowerShell

```
Get-Location
Test-Path package.json
Test-Path app.js
```

The last two commands should return `True`.

If either returns `False`, you are probably in the wrong folder.

### Step 2.2: Configure the frontend API address

Open the project's frontend `.env` file.

For the separate API subdomain, configure:

INI

```
VITE_API_MODE=real
VITE_API_BASE_URL=https://api.yourdomain.com/api/v1
```

Replace `yourdomain.com` with your actual domain.

Important: `VITE_API_BASE_URL` is embedded into the compiled frontend. Changing `.env` after building does not automatically change the deployed JavaScript. You must rebuild and repackage the frontend after changing it.

Never put database passwords or session secrets in variables beginning with `VITE_`.

### Step 2.3: Check the frontend and backend builds

In PowerShell, run:

PowerShell

```
npm run typecheck
```

If it succeeds, continue:

PowerShell

```
npm run build:all
```

Wait for the command to finish.

Confirm that both output folders exist:

PowerShell

```
Test-Path dist\index.html
Test-Path dist\.htaccess
Test-Path dist-server\package.json
```

All three should return `True`, assuming the project follows the structure described in your guide.

If a command fails, stop and resolve the error before packaging anything. Do not upload old ZIP files as a substitute for a failed build.

### Step 2.4: Package the frontend

Run this from the project root:

PowerShell

```
Add-Type -AssemblyName System.IO.Compression.FileSystem

Remove-Item ".\hopfan-frontend.zip" -Force -ErrorAction SilentlyContinue
Remove-Item ".\dist\*.zip" -Force -ErrorAction SilentlyContinue

$src = (Resolve-Path ".\dist").Path
$dest = Join-Path (Get-Location) "hopfan-frontend.zip"

[System.IO.Compression.ZipFile]::CreateFromDirectory(
    $src,
    $dest,
    [System.IO.Compression.CompressionLevel]::Optimal,
    $false
)
```

This creates `hopfan-frontend.zip` with the contents of `dist` at the ZIP root, rather than placing them under another `dist` folder.

Verify it:

PowerShell

```
$zip = [System.IO.Compression.ZipFile]::OpenRead(
    (Resolve-Path ".\hopfan-frontend.zip").Path
)

$entries = @($zip.Entries | ForEach-Object { $_.FullName })

"index.html at root: $($entries -contains 'index.html')"
".htaccess at root: $($entries -contains '.htaccess')"
"Nested dist folder: $(@($entries | Where-Object { $_ -like 'dist/*' -or $_ -like 'dist\*' }).Count -gt 0)"

$zip.Dispose()
```

Expected results:

```
index.html at root: True
.htaccess at root: True
Nested dist folder: False
```

If any result differs, stop and correct the archive.

### Step 2.5: Package the backend

First confirm that the backend build succeeded and that the project contains `app.js`, `package.json`, and `dist-server/`.

Then run:

PowerShell

```
Remove-Item ".\hopfan-backend.zip" -Force -ErrorAction SilentlyContinue

Compress-Archive `
    -Path app.js, package.json, dist-server, uploads `
    -DestinationPath hopfan-backend.zip `
    -Force
```

Confirm the archive exists:

PowerShell

```
Get-Item hopfan-frontend.zip, hopfan-backend.zip |
    Select-Object Name, Length
```

Important: This packaging command assumes `uploads/` exists and contains the intended files. If it does not exist, stop and adjust the packaging process deliberately. Do not accidentally omit existing sermon videos or overwrite production uploads.

Also, the backend ZIP must not contain production secrets such as `.env`.

## Phase 3 — Deploy the frontend to `public_html/`

Only begin after Phase 2 passes.

### Step 3.1: Back up the current website

In cPanel:

1. Open File Manager.

2. Navigate to the document root of your main domain, normally `public_html/`.

3. Enable Show Hidden Files (dotfiles) in File Manager settings.

4. Back up the existing website files before replacing anything.

If this is an existing production site, preserve the original `.htaccess`, uploads, and any unrelated files.

### Step 3.2: Upload and extract the frontend

1. Upload `hopfan-frontend.zip` into `public_html/`.

2. Select the ZIP and click Extract.

3. Extract it directly into the `public_html/` directory.

4. Verify these paths:

   public_html/
   ├── index.html
   ├── .htaccess
   ├── assets/
   ├── images/
   └── ...

There should not be an additional `public_html/dist/` directory containing the actual site.

5. Delete the ZIP from the publicly accessible directory after successful extraction.

### Step 3.3: Test the public website

Open these addresses in your browser, replacing the example domain:

* `https://yourdomain.com`

* `https://yourdomain.com/sermons`

* `https://yourdomain.com/give`

Refresh the `/sermons` page directly.

The pages should render correctly without a blank screen or Apache 404 error.

Checkpoint: If the homepage does not load, or refreshing `/sermons` fails, fix the frontend deployment and `.htaccess` before proceeding.

## Phase 4 — Deploy the Node.js backend

This is the most important phase for making the website functional. The frontend can load successfully even when the API is unavailable.

### Step 4.1: Create the backend directory

In cPanel File Manager, navigate to your home directory, for example:

```
/home/<cpanel_user>/
```

Create:

```
/home/<cpanel_user>/hopfan_backend/
```

Do not put the backend inside `public_html/`. Replace `<cpanel_user>` with your actual cPanel username.

### Step 4.2: Upload and extract the backend

1. Upload `hopfan-backend.zip` into `hopfan_backend/`.

2. Extract the archive inside that directory.

3. Confirm the following structure:

   hopfan_backend/
   ├── app.js
   ├── package.json
   ├── dist-server/
   └── uploads/
   ├── videos/
   └── thumbnails/

If the ZIP extracts into another nested directory, correct the layout before continuing.

Set appropriate directory permissions so the Node.js application can read its files and write to the upload directories. `755` is a reasonable starting point for directories, provided the hosting account owns them. Do not make the entire backend world-writable.

### Step 4.3: Create the Node.js application

In cPanel:

1. Open Setup Node.js App.

2. Click Create Application.

3. Select a supported Node.js LTS version compatible with your project.

4. Set Application mode to `Production`.

5. Set Application root to `hopfan_backend`.

6. Set Application URL to your API subdomain, such as `api.yourdomain.com`.

7. Set Application startup file to `app.js`.

8. Create the application.

Follow the activation instructions displayed by your hosting provider. Some cPanel environments require using a supplied virtual environment or running a specific command before installing packages.

### Step 4.4: Install production dependencies

Use Run NPM Install in the Node.js App interface, if available.

Otherwise, use the activation command and instructions displayed by cPanel, then run the project's production dependency installation command.

For example:

Bash

```
npm install --omit=dev
```

Do not run this blindly in a different directory. Confirm that the current directory is `hopfan_backend/` and that `package.json` is present.

If installation fails, inspect the output and resolve the dependency or Node.js version issue before restarting the app.

### Step 4.5: Configure environment variables

In Setup Node.js App → Environment variables, configure the following, replacing the placeholders with your actual values.

| Variable           | Value                                          |
| ------------------ | ---------------------------------------------- |
| `NODE_ENV`         | `production`                                   |
| `DB_HOST`          | `localhost`                                    |
| `DB_PORT`          | `3306`                                         |
| `DB_NAME`          | `houseof3_hopfan`                              |
| `DB_USER`          | `houseof3_hopfan_user`                         |
| `DB_PASSWORD`      | Your actual database password                  |
| `SESSION_SECRET`   | The random secret generated in Phase 1         |
| `COOKIE_SECURE`    | `true`                                         |
| `COOKIE_SAME_SITE` | `lax`, subject to cookie configuration testing |
| `CORS_ORIGIN`      | `https://yourdomain.com`                       |
| `APP_URL`          | `https://yourdomain.com`                       |
| `UPLOAD_BASE_DIR`  | `/home/<cpanel_user>/hopfan_backend/uploads`   |
| `FFMPEG_PATH`      | `/usr/bin/ffmpeg`, if installed                |

Two important cautions:

* Do not assume `PORT=5000` is required. Follow the port/socket configuration documented by your hosting provider and the actual implementation in `server/index.ts`. Passenger may manage the listening socket itself.

* A frontend on `yourdomain.com` and an API on `api.yourdomain.com` are different origins. Your CORS configuration must permit the frontend origin, and the browser's authentication cookie behavior must match the actual session implementation.

If the project uses cookies for authentication, confirm that the frontend API client sends credentials where required. Do not set `COOKIE_DOMAIN` or `SameSite=None` arbitrarily; choose them based on the implementation and test the browser's actual cookie behavior.

### Step 4.6: Restart the backend

Click Restart in cPanel's Node.js App interface.

Inspect the application logs, especially `stderr.log` if your host uses that location.

Look for startup errors involving:

* Missing modules

* Invalid environment variables

* Database connection failures

* Incorrect file paths

* Unsupported Node.js features

* Session-secret validation

Checkpoint: Do not continue until the Node.js app starts without crashing.

## Phase 5 — Connect and verify the MySQL database

### Step 5.1: Verify database privileges

Open cPanel → MySQL Databases.

Confirm that `houseof3_hopfan_user` is assigned to `houseof3_hopfan` with the privileges needed by the application.

Your guide lists these:

* `SELECT`

* `INSERT`

* `UPDATE`

* `DELETE`

* `CREATE`

* `ALTER`

* `INDEX`

* `REFERENCES`

The migration process may require schema privileges that the running application does not need. If practical, use a separate migration account and keep the runtime account restricted to normal application operations.

### Step 5.2: Check the schema

Open phpMyAdmin and select `houseof3_hopfan`.

Check the migration history:

SQL

```
SELECT * FROM schema_migrations;
```

If this table does not exist, do not immediately assume the database is empty. Inspect the existing schema and migration files first.

Check the sermon metadata column:

SQL

```
SHOW COLUMNS FROM sermons LIKE 'video_file_name';
```

If it is missing, review the project's actual Migration 002 file and the live schema before applying it.

Do not blindly rerun `ALTER TABLE` statements. Reconcile the live schema with the migration history and apply only missing changes. Back up the database before changing production tables.

### Step 5.3: Test the API health endpoint

Open:

`https://api.yourdomain.com/api/health`

Use the actual URL configured for your API application.

Your guide expects a response indicating:

JSON

```
{
  "status": "healthy",
  "database": "connected",
  "environment": "production"
}
```

The timestamp may vary.

If the endpoint returns an error:

* 502 / 503: Inspect the Node.js application status and logs.

* 404: Confirm the application URL, startup configuration, and health route.

* Database disconnected: Check credentials, hostname, database privileges, and the connection logs.

* SSL warning: Resolve the API subdomain's certificate or DNS issue.

Checkpoint: Do not test administrator login or submit production forms until the health endpoint and database connection work.

## Phase 6 — Verify authentication, administration, and media

Once the API and database are healthy, test the full application.

### Step 6.1: Test member registration

1. Open `https://yourdomain.com/admin/sign-in`.

2. Register a dedicated test account.

3. Confirm that registration succeeds.

4. Verify that the user is saved in the live database.

5. Confirm the assigned role is `member`.

Do not use an administrator's email address for the test account.

### Step 6.2: Test administrator access

Sign in with an existing administrator account or provision one using the project's documented admin-creation script, if that script is safe and supported in the production environment.

Verify that:

* The admin dashboard loads.

* Sermons and events can be managed.

* Contact and prayer submissions appear in the inbox.

* A normal member cannot access protected administrator functions.

Do not assume that hiding the admin page in the frontend is sufficient. Verify that protected API requests are rejected by the server.

### Step 6.3: Test sermon uploads and playback

1. Sign in as an administrator.

2. Upload a small test MP4 video within the application's 200 MB limit.

3. Confirm the file appears under `hopfan_backend/uploads/videos/`.

4. Check whether a thumbnail is generated.

5. If FFmpeg is unavailable, test the manual thumbnail option.

6. Open the sermon on the public website.

7. Play the video and seek to a later point.

If seeking fails, inspect the video endpoint's response headers and verify that byte-range requests are supported.

### Step 6.4: Test forms

Submit a test message through `/contact` and a test prayer request through `/prayer`.

Confirm that each submission is saved and visible in the administrator inbox.

### Step 6.5: Test persistence

Restart the Node.js application in cPanel.

Then verify that:

* The frontend still loads.

* The API health endpoint still works.

* Existing database records remain available.

* Uploaded sermon videos and thumbnails remain accessible.

## Phase 7 — Final security checks

Before declaring the site live:

* Confirm both the main domain and API subdomain use HTTPS.

* Confirm production secrets are not committed to source control or included in publicly accessible files.

* Confirm `.env` and other sensitive files cannot be downloaded.

* Confirm ordinary members cannot access protected administrator APIs.

* Confirm upload directories are writable by the application but not unnecessarily exposed to script execution.

* Confirm the database has a recent backup.

* Remove test accounts and test content that are no longer needed.

One important correction to your current checklist: an HTTP 403 response is not the only acceptable result for sensitive files. A proper `404 Not Found` or another secure denial may also be acceptable, provided the files cannot be retrieved.

Also, your current `.htaccess` rule for `LimitRequestBody` should not be added without checking Apache's configuration and the hosting provider's supported directives. If video uploads return HTTP 413, confirm whether the limit is imposed by Apache, Passenger, the reverse proxy, or application middleware before changing settings.

## Your deployment progress tracker

## Deployment stages

0 of 7 completed

1. Hosting preparation

Confirm cPanel access, API subdomain, database, DNS and SSL.

2. Local build and ZIP packages

Build successfully and verify both archives.

3. Frontend deployment

Extract into public_html and verify page refreshes.

4. Backend deployment

Create the Node.js app, install dependencies and set environment variables.

5. Database connectivity

Verify the health endpoint reports a connected database.

6. End-to-end tests

Test registration, admin authorization, forms and video playback.

7. Security and go-live

Verify HTTPS, secrets, backups and persistence.

ResetCopy progress

## Before you start, I need one important detail

Which hosting situation are you currently in? Your answer determines the exact next steps, especially for DNS, SSL, database setup, and Node.js.

1. Your current situation

I have cPanel hosting and can log in.

I have a domain, but I have not purchased or configured hosting.

I already have a live website that I need to replace or update.

My situation is different.

2. Your domain name (optional)

3. Do you see “Setup Node.js App” in cPanel?

Yes

No

I haven't checked yet

Continue with my setup

We'll proceed one checkpoint at a time. You do not need to complete every phase in one sitting, and we will not assume the deployment succeeded until the live server verifies it.
