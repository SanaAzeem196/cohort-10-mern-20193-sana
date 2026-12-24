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
The backend also waits for the User email index before accepting requests.
The frontend supports signup, login, session restoration, and logout. Its
authenticated dashboard is a placeholder until Notes management is implemented.

Run `npm test` and `npm run build` in each package. Backend tests refuse to run
without both database settings or when their database names match. Authentication
tests connect to the separate Atlas test database and clean up only the test users
they create; they never use the development database.
