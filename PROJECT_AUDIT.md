# HOPFAN Project Audit

**Audit date:** 2026-10-22  
**Scope:** Read-only review of the current worktree. Existing uncommitted changes were preserved. No application files, configuration, dependencies, database records, or existing documentation were changed.

## 1. Project Overview

HOPFAN is a React 19 and TypeScript single-page church website built with Vite, React Router, and Tailwind CSS. Public pages combine static church data and assets with API-backed sermons, ministries, events, leadership, history, and community content. Contact and prayer forms post to the API.

The backend is an Express 5 TypeScript service using `mysql2` with a MariaDB/MySQL connection pool. SQL migrations define accounts and roles, sessions, content tables, gallery entries, submissions, media metadata, settings, and audit logs. Authentication uses bcrypt password hashes and random, hashed database session identifiers. The browser receives an HttpOnly session cookie; `/api/v1/admin/*` is guarded server-side by the `admin` role.

Admin content and inbox operations use the API client in `src/api/client.ts`; the admin interface is under `src/admin/`. Images, thumbnails, and sermon videos are stored on local disk under `UPLOAD_BASE_DIR` (or `<cwd>/uploads`) and served through public API routes. Uploaded video playback supports byte ranges, and FFmpeg thumbnail generation is optional.

Relevant setup/deployment material reviewed included `docs/backend-readiness.md`, `docs/deployment-guide.md`, `MYSQL_SETUP_GUIDE.md`, `LOCALHOST_RUN_GUIDE.md`, `PRODUCTION_DEPLOYMENT_GUIDE.md`, `CPANEL_PRODUCTION_DEPLOYMENT_GUIDE.md`, and `PRODUCTION_DEPLOYMENT_CHECKLIST.md`. Implementation is treated as authoritative where documentation and code differ.

## 2. Key Workflows

- **Admin access:** `AdminSessionProvider` checks `/auth/me`; login posts credentials and receives a session cookie. The frontend guards `/admin`, while `requireAdmin` protects all admin API routes. Registration assigns the `member` role; it does not grant admin access.
- **Content and inbox:** Content lists/creates/updates/deletes use `/api/v1/admin/:type` and `/api/v1/admin/content/:id`. Contact and prayer submissions are inserted by public routes, then listed and triaged by admin routes. Metrics and a limited audit-log feed populate the dashboard.
- **Media lifecycle:** Admin-only Multer routes accept content images (5 MB), thumbnails (10 MB), and videos (200 MB). General images and videos receive basic signature checks; files are written to disk. Upload responses return URLs for later content saves. Public image, thumbnail, and video routes serve those files; video responses support HTTP range requests. `resolveMediaUrl` maps API media paths to a configured API origin.
- **Database and deployment:** Runtime queries use parameterized SQL and related-content writes generally use transactions. Production is documented as a static frontend plus a Node/Passenger API and MySQL/MariaDB. Deployment depends on applying the ordered SQL migrations, setting the correct Vite API mode/base URL, configuring persistent writable media storage, and allowing large uploads through the hosting proxy.

## 3. Findings

### Authentication and privacy

1. **HIGH — Confirmed: the seed script installs and re-applies a fixed administrator password.**  
   Evidence: [`server/scripts/seed.ts:19`](server/scripts/seed.ts#L19) defines a fixed credential; [`server/scripts/seed.ts:29-42`](server/scripts/seed.ts#L29) updates the existing administrator’s password hash every time the seed is run. The value is intentionally not reproduced here.  
   **Impact:** Running `db:seed` against a production database can reset an administrator account to a source-known password, enabling account takeover.  
   **Next step:** Remove password reset behavior from general seeding; require a one-time secret supplied outside source control for initial provisioning, and block seed execution in production unless explicitly authorized.

2. **HIGH — Confirmed: confidential prayer requests are visible to every account with the admin role.**  
   Evidence: the form promises requests are shared “only with our prayer team” ([`src/pages/Prayer.tsx:200-218`](src/pages/Prayer.tsx#L200)); the entire admin router uses only `requireAdmin` ([`server/routes/admin.ts:36-40`](server/routes/admin.ts#L36)); the prayer inbox selects and returns request text and the confidentiality flag without a narrower permission filter ([`server/routes/admin.ts:303-316`](server/routes/admin.ts#L303), [`server/services/submissions.ts:198-212`](server/services/submissions.ts#L198)).  
   **Impact:** Any administrator account can read submissions marked confidential, which does not match the stated audience restriction.  
   **Next step:** Define and enforce a prayer-team permission/role on the server and filter confidential records accordingly, or revise the form’s privacy statement to accurately describe access.

### Admin and content management

3. **MEDIUM — Confirmed: event dates entered in the admin editor are not persisted.**  
   Evidence: the editor presents a “Date or verified year” field ([`src/admin/ContentManager.tsx:625-635`](src/admin/ContentManager.tsx#L625)); event creation inserts only `location`, `speaker`, and `category` ([`server/services/content.ts:420-425`](server/services/content.ts#L420)); event updates likewise omit `starts_at` ([`server/services/content.ts:618-620`](server/services/content.ts#L618)). Reads derive the event date from `events.starts_at` ([`server/services/content.ts:219-222`](server/services/content.ts#L219), [`server/services/content.ts:270-273`](server/services/content.ts#L270)).  
   **Impact:** Newly entered dates disappear after save/reload and public events can display the fallback date instead.  
   **Next step:** Define the event date/time input contract and persist it to `starts_at` on both create and update; cover reload and public display with an API integration test.

4. **MEDIUM — Confirmed: several admin areas are placeholders rather than functioning management tools.**  
   Evidence: Media Library renders static fixture copy rather than listing uploaded assets ([`src/admin/AdminResources.tsx:8-16`](src/admin/AdminResources.tsx#L8)); User Management explicitly says it is awaiting a server response ([`src/admin/AdminResources.tsx:212-218`](src/admin/AdminResources.tsx#L212)); Site Settings provides password change only, despite the settings and user-management tables existing in the schema. The API exposes upload and audit operations but no user-management, settings-management, or media-library list endpoints ([`server/routes/admin.ts:265-439`](server/routes/admin.ts#L265)).  
   **Impact:** Administrators cannot browse/reuse uploaded media, manage accounts or roles, or edit site settings through the advertised sections. The readiness documentation’s claims of completed admin coverage overstate these surfaces.  
   **Next step:** Decide which modules are in scope for release. Add protected server APIs and real UI workflows, or hide/defer the placeholder routes and correct their descriptions.

5. **MEDIUM — Confirmed: admin and public content lists have no pagination UI and stop at 100 rows.**  
   Evidence: the content editor and inbox always request `pageSize: 100` ([`src/admin/ContentManager.tsx:128`](src/admin/ContentManager.tsx#L128), [`src/admin/Inbox.tsx:19`](src/admin/Inbox.tsx#L19)); public content requests 100 records ([`server/routes/public.ts:46-49`](server/routes/public.ts#L46)); the shared service caps page size at 100 ([`server/services/content.ts:118-122`](server/services/content.ts#L118)). No subsequent page is requested by these screens.  
   **Impact:** Records beyond the first 100 are not discoverable or manageable in these screens; sermon detail also searches only the returned list.  
   **Next step:** Add page controls/infinite loading and detail-by-id retrieval, or an explicit product limit with matching server validation and UI messaging.

6. **MEDIUM — Confirmed: empty successful API responses leave stale static fallback content visible.**  
   Evidence: the events page replaces its bundled defaults only when the API returns a non-empty array ([`src/pages/Events.tsx:8-25`](src/pages/Events.tsx#L8)); the homepage sermon section follows the same pattern ([`src/components/sections/SermonsSection.tsx:11-25`](src/components/sections/SermonsSection.tsx#L11)).  
   **Impact:** If administrators remove or unpublish all records, visitors can continue seeing locally bundled events/sermons that are no longer in the database.  
   **Next step:** Distinguish loading/error from a successful empty result and render an empty state for the latter.

### Media handling and data integrity

7. **MEDIUM — Confirmed: disk files and database records can diverge during upload, replacement, or deletion.**  
   Evidence: `recordMediaEntry` logs and suppresses insert failures, then still returns a usable URL ([`server/services/imageStorage.ts:124-145`](server/services/imageStorage.ts#L124)); the upload route can consequently return success without a media row ([`server/routes/admin.ts:237-250`](server/routes/admin.ts#L237)). Content replacement/deletion removes files separately from database updates/deletes ([`server/services/content.ts:484-485`](server/services/content.ts#L484), [`server/services/content.ts:531-545`](server/services/content.ts#L531), [`server/services/content.ts:694-736`](server/services/content.ts#L694)). `content_items.cover_media_id` exists, but current content writes store image URLs instead of linking the media row ([`database/migrations/001_initial_schema_mariadb.sql:48-86`](database/migrations/001_initial_schema_mariadb.sql#L48)).  
   **Impact:** Failed saves can leave orphan uploads; database failures after file removal can leave content pointing to missing media; reused files may be removed while other records still reference them; media metadata can become stale.  
   **Next step:** Make media registration failures fail the upload, associate media rows with content, and use reference-aware cleanup after a successful database commit. Add cleanup for uploads that are never attached.

8. **LOW — Confirmed: custom thumbnail uploads do not verify file signatures.**  
   Evidence: thumbnail Multer validation checks only the client-provided MIME type and size ([`server/services/thumbnailService.ts:223-248`](server/services/thumbnailService.ts#L223)); unlike general image uploads, the thumbnail route does not call a magic-byte validator ([`server/routes/admin.ts:158-190`](server/routes/admin.ts#L158)).  
   **Impact:** An authenticated uploader can store non-image bytes under an image extension/content type, resulting in broken thumbnails and inconsistent media data.  
   **Next step:** Apply signature validation (and remove the rejected temporary file) to uploaded thumbnails.

### API reliability and abuse controls

9. **MEDIUM — Confirmed: public submissions and login have no application-level throttling.**  
   Evidence: server middleware configures CORS, body parsing, headers, and session attachment but no rate limiter ([`server/index.ts:71-96`](server/index.ts#L71)); contact and prayer routes accept public submissions ([`server/routes/public.ts:65-110`](server/routes/public.ts#L65), [`server/routes/public.ts:111-155`](server/routes/public.ts#L111)). The readiness assessment itself lists rate limiting as remaining work ([`docs/backend-readiness.md:94-105`](docs/backend-readiness.md#L94)).  
   **Impact:** Automated form spam can increase database/storage load, and unrestricted login attempts increase brute-force risk.  
   **Next step:** Add bounded per-IP and account-aware throttling at the API or trusted edge; monitor rate-limit responses and database growth.

## 4. Production Risk Assessment

- **API mode is fail-open to mock behavior:** `src/api/client.ts` defaults `VITE_API_MODE` to `"mock"` when not set. A production build missing this variable can show demo/sample admin behavior and fail to persist changes. The UI labels mock mode, but that is not an adequate deployment guard. Require `VITE_API_MODE=real` in the build pipeline and verify the deployed bundle/API target.
- **Media is local-disk only:** `UPLOAD_BASE_DIR` supports a persistent directory, but the application does not use object storage. Production reliability depends on a writable persistent volume, sufficient capacity, backup/restore of the uploads directory alongside database backups, and keeping the configured path consistent across process restarts/instances. Deployment guides correctly identify this as a production dependency; live persistence was not verified.
- **Large upload path is hosting-dependent:** the app accepts videos up to 200 MB, while the deployment guide says the Apache request-body limit may need explicit adjustment. The checked-in `.htaccess` does not set `LimitRequestBody`; the host’s proxy limit, timeout, temporary disk, concurrency behavior, and range responses require deployment verification.
- **HTTPS is a manual deployment gate:** the checked-in Apache HTTPS redirect is commented out. Production `COOKIE_SECURE=true` and TLS are documented but were not verified against a live host. The server warns rather than failing when secure cookies are disabled in production.
- **Migrations are manual:** `build:server` compiles the backend but there is no application migration runner. The production checklist instructs operators to apply schema migrations manually; missing migrations (including sermon metadata) can cause runtime SQL failures. Verify the exact migration set before startup.
- **External integrations are incomplete:** no email notification service or cloud media store is implemented; contact/prayer follow-up is manual. Production impact depends on operational expectations and backup/retention policy.
- **Build configuration:** `npm run typecheck` uses `tsconfig.json`, which includes `src` and `vite.config.ts` but excludes `server`. The separate server TypeScript build was not run because it writes `dist-server`.
- **No live environment verification:** actual `.env` values were not inspected, and no live database, deployed API, browser session, mail provider, or media host was exercised.

## 5. Testing and Verification

- `npm run typecheck` — passed. This checks the frontend and Vite config, not the backend TypeScript project.
- `npm run test:media` — passed all 14 media URL resolver assertions.
- No dependencies were installed and no build output was generated.
- Backend/E2E scripts and live database workflows were not run because they may change database or browser state. Thus route behavior, migrations, production headers/proxy limits, authentication cookies, file permissions, restart persistence, FFmpeg availability, and actual 206 playback remain unverified.
- Existing deployment/readiness documents report prior local verification, but those claims were not independently reproduced in this read-only audit.

## 6. Recommended Action Plan

1. **Remove the fixed administrator credential from seeding** and prevent production seeding from resetting an existing account.
2. **Resolve the confidential prayer-request access mismatch** with server-enforced prayer-team authorization or an accurate privacy disclosure.
3. **Fix event date persistence** for create and update, then verify the value after API reload and on the public page.
4. **Make media lifecycle consistency reliable:** fail on media-row errors, associate media metadata with content, clean up unattached uploads, and delete files only when no records reference them and the database mutation has committed.
5. **Lock down production build/deploy gates:** require real API mode, apply all migrations, configure persistent storage and upload limits, require HTTPS/secure cookies, and verify a production upload/restart/restore cycle.
6. **Finish or remove placeholder admin sections** and add server authorization and APIs for any retained user, settings, and media-library workflows.
7. **Add abuse controls and regression coverage** for login/forms, event CRUD, media failure/rollback cases, pagination beyond 100 records, empty public content, and confidential inbox access.
