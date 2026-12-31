# cohort-10-mern-20193-sana
Cohort 10 — MERN (NodeJS+ReactJS) assignment for Sana Azeem

## Project setup

Prerequisites: Node.js 24 and npm, plus a MongoDB Atlas deployment.
The backend and frontend are separate npm packages. From the repository root:

```powershell
cd backend
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Edit `backend/.env` locally and set `MONGODB_URI` to your Atlas development connection
string and `MONGODB_URI_TEST` to a separate Atlas test database connection string.
Both must explicitly name different databases, such as `notes_app` and `notes_app_test`.
Configure Atlas database access and network access for
your machine. Do not share or commit your URI or `.env` file.
The backend always loads `backend/.env`, regardless of the launch directory.
If an inherited `MONGODB_URI` or `MONGODB_URI_TEST` differs from that file, startup
and tests stop with a configuration error rather than silently switching databases.
Set `JWT_SECRET` to a unique, cryptographically random secret of at least 32 bytes.
Set `JWT_EXPIRES_IN` to a duration such as `30m`, `12h`, or `1d` (maximum `7d`).
Set `JWT_REMEMBER_EXPIRES_IN` to the remembered-login duration (default `30d`).
Restart the backend after updating the environment. Authentication cookies are
HTTP-only, SameSite=Lax, and Secure when `NODE_ENV=production` (which requires HTTPS).
Registration requires `acceptTerms: true` and stores the acceptance time. Login accepts
an optional boolean `rememberMe`: when true, the cookie and JWT use the remembered-login
duration; otherwise, the JWT uses `JWT_EXPIRES_IN` and the cookie is a browser-session cookie.
The Terms and Privacy pages contain sample text for a learning project, not production policies.
A successful logout clears the browser cookie; previously copied tokens remain usable until expiry.
If the session has already expired, signing out returns to the login page; other
logout errors are shown so the user can retry.
By default, the backend uses system DNS. If your network requires other DNS
resolvers, set the optional `DNS_SERVERS` variable to comma-separated resolver
IP addresses in `backend/.env`; this changes DNS resolution for the Node process.

```powershell
npm run dev
```

In another terminal, from the repository root:

```powershell
cd frontend
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Open the Vite URL shown in the terminal. The development server proxies `/api`
to the backend; adjust `VITE_API_PROXY_TARGET` if necessary. Set `CLIENT_ORIGIN`
in the backend `.env` to the frontend's actual origin. The backend waits for a
MongoDB connection before listening. `GET /api/health` returns the API health
envelope; it is not an ongoing database readiness check.
The backend also waits for the User, Category, and Note indexes before accepting requests.
Registration creates Personal, Work, Ideas, and Study categories atomically with the
account. Existing users with no categories get them on successful login or their next
authenticated request. MongoDB Atlas must support transactions.
The frontend supports signup, login, session restoration, logout, and notes
management. `/` redirects to `/notes`; `/dashboard` shows recently edited notes.
My Notes supports search, category and tag filters, pinning, sorting, pagination,
and remembered grid/list views. The New Note menu can preselect a category.
The editor supports rich-text formatting, categories, tags, pinning, character
counts, and unsaved-change warnings. Category creation takes effect immediately;
new notes are saved manually, and existing notes can use the optional autosave setting.
Pages load on demand; the rich-text dependencies load when an editor route is opened.
Deleting a note moves it to Trash for 30 days. The Trash page supports restoring
or permanently deleting individual notes, restoring all notes, and emptying Trash.

Run `npm test` and `npm run build` in each package. Backend tests refuse to run
without both database settings or when their database names match. Authentication
tests connect to the separate Atlas test database and clean up only the test users
and their associated notes and categories they create; they never use the development database.

HTTP logs include the request ID, method, response status and duration, but omit URLs,
headers and bodies. Unexpected errors are logged by category and request ID without
their messages or stacks to avoid recording sensitive data.

## Coverage

From `backend`, run `npm run test:coverage` to generate `coverage/lcov.info`.
From `frontend`, run `npm run test:coverage` to generate `coverage/lcov.info`.
Both reports are ignored by Git. The backend C8 summary includes executed files;
SonarQube can also report zero coverage for source files the tests never loaded.

## Dependency audit

Production dependency audits show 0 findings in both packages. Remaining `npm audit`
findings are development-only test tooling: C8, Mocha, Glob, Minimatch and Test-Exclude
in the backend; Jest, jsdom, Parse5, Glob, Minimatch and Test-Exclude in the frontend.
No fixes were applied because the available fixes can break test tooling. Previewing
the fixes with `npm audit fix --dry-run --ignore-scripts` proposed major-version changes:
Mocha 11 for the backend and older Jest/jsdom-related packages for the frontend.
The dependency upgrades are to be revisited later. `npm audit fix --force` was not run,
and no dependency or lockfile changes were made.

## SonarQube

SonarQube requires Docker Desktop or Docker Engine. Install Docker Desktop on Windows,
start Docker, and verify it with `docker --version`.

Start a local SonarQube server:

```powershell
docker run -d --name sonarqube --restart unless-stopped -p 9000:9000 sonarqube:community
```

For an existing stopped container, run `docker start sonarqube` instead. Wait for
SonarQube to become available before running the scanner.

Open `http://localhost:9000`, generate a project token in SonarQube, and keep the token
out of source files and shell history where possible. Generate coverage first:

```powershell
cd backend
npm run test:coverage
cd ../frontend
npm run test:coverage
cd ..
```

Run the scanner:

```powershell
$env:SONAR_TOKEN="<your-sonar-token>"
docker run --rm -v "${PWD}:/usr/src" -w /usr/src `
  -e SONAR_HOST_URL="http://host.docker.internal:9000" `
  -e SONAR_TOKEN sonarsource/sonar-scanner-cli
Remove-Variable SONAR_TOKEN
```

The scanner reads `sonar-project.properties` and uploads both LCOV reports.

## Notes compatibility and backfill

Note content may be empty when a title is provided. Note responses include derived `contentText`, `pinned`, `category`, `tags`,
`deletedAt`, and `purgeAt`. Raw HTML input is capped at
300,000 UTF-16 code units, extracted sanitized text at 50,000 Unicode grapheme clusters,
and JSON requests at 1 MB. Block boundaries and line breaks in extracted text count
toward the text limit.

Before enabling search and previews for existing notes, back up the development
database, then run this from `backend`:

```powershell
npm run backfill:notes
```

The command uses `MONGODB_URI` and fills only missing `contentText`, `pinned`, and
`tags` fields without changing timestamps. It is safe to rerun. If notes change
while the command runs, it reports skipped records and exits unsuccessfully; rerun
it to process those records. It does not print note contents or database URIs.

## Notes, categories, and tags API

All endpoints below require authentication and operate only on the current user's data.
`GET /api/notes` returns active notes with `meta: { page, limit, total }`. Optional query
parameters are `q` (up to 100 trimmed characters), `category` (owned ID or `none`),
`tag`, `pinned` (`true` or `false`), `sort` (`updated_desc`, `updated_asc`,
`created_desc`, or `title_asc`), `page` (positive integer), and `limit` (1–100).
The defaults are `updated_desc`, page 1, and limit 20. Search treats punctuation
literally and matches titles, extracted text, and tags without regard to case.
My Notes requests one page at a time; the Dashboard requests up to six recently
updated notes.

`POST /api/notes` and `PUT /api/notes/:id` accept optional `category` (an owned ID
or null), `tags` (at most ten trimmed, lowercase, space-free strings of 1–30
characters), and `pinned` (boolean). `PATCH /api/notes/:id/pin` accepts
`{ "pinned": true }` or `{ "pinned": false }`. A category that is missing or belongs
to another user returns 404.

`GET /api/categories` lists categories; `POST /api/categories` accepts a trimmed
1–30 character `name` and optional `color` from `#2C533E`, `#5A8367`, `#738E79`,
or `#8B795D` (default `#2C533E`). Names are case-insensitively unique per user;
duplicates return 409. `GET /api/tags` returns `{ tag, count }` items, counting
each active note once per tag.

### Trash API

`DELETE /api/notes/:id` moves an active note to Trash, setting `deletedAt` and
`purgeAt` 30 days apart. Active list, read, update, pin, and tag queries exclude
trashed notes. `GET /api/notes/trash` returns the user's trashed notes with an
integer `daysRemaining` (rounded up, minimum zero). Restore one with
`POST /api/notes/:id/restore`, or permanently delete one with
`DELETE /api/notes/:id/permanent`. Both return 404 for active, missing, or
other users' notes. `POST /api/notes/trash/restore-all` returns
`data: { restoredCount }`; `DELETE /api/notes/trash` returns
`data: { deletedCount }`. Bulk operations affect only the caller's trashed notes.
Restoring clears both retention dates.

MongoDB's TTL index removes notes after their `purgeAt` date; deletion is
asynchronous and may happen later than the exact expiration time. Until MongoDB
removes an expired note, it remains in Trash with zero days remaining and can
still be restored. Creating the TTL index also applies to any existing documents
with a `purgeAt` date.

### Profile and settings API

`GET /api/auth/me` includes `phone`, `location`, `avatar`, `createdAt`, and
`settings: { autosave, defaultCategory }` alongside the existing user details.
Older accounts default to empty phone and location, no avatar or default category,
and autosave off. Registration and login return the same profile shape.

`PUT /api/users/me` updates any supplied `name` (1–100 characters), `phone`
(up to 30), `location` (up to 100), or `settings` fields. `autosave` is a
boolean and `defaultCategory` is an owned category ID or null. Email is
read-only; an unavailable or another user's category returns 404.
`GET /api/users/me/stats` returns `totalNotes` and `pinnedNotes` for active
notes, `categories`, the number of distinct active `tags`, and `trashNotes`.

`PUT /api/users/me/password` takes `currentPassword` and `newPassword`; both
follow the existing 8-character minimum and 72-byte bcrypt limit. Password
changes are rate limited and existing sessions remain active.
`PUT /api/users/me/avatar` accepts `{ "dataUrl": "..." }`; canonical base64
JPEG, PNG, and WebP data URLs are limited to 150 KiB decoded and checked for
matching file signatures. `DELETE /api/users/me/avatar` removes the image.
Profile and avatar updates return the updated public profile; password updates
return a message. All these endpoints require authentication.

On the profile page, changes to personal details and settings are saved
separately. Photos are cropped and resized to 256 × 256 pixels in the browser;
the original selection must be JPEG, PNG, or WebP and at most 10 MiB.
Autosave applies only to existing notes, after two seconds without changes;
new notes require their first manual save. Failed autosaves leave changes
unsaved so they can be retried manually. New notes use the saved default
category unless a category was selected when opening the editor.

### Notifications API

`GET /api/notifications` requires authentication and returns
`data: { notifications: [{ id, title, daysRemaining }], count }` for the
current user's trashed notes with `purgeAt` from the request time through
three days later, inclusive. Items are ordered by earliest purge time and then
ID; days remaining are rounded up. Notes past their purge time are excluded,
even if asynchronous TTL deletion has not removed them yet. Notifications
are derived on each request; there is no read state or notification collection.
The top-bar bell opens a panel with restore actions. Its count refreshes when the
workspace opens, when the panel opens, and after Trash changes in that workspace;
it does not update in real time across browser tabs.
