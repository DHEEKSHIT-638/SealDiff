# Sealdiff

**Find the configuration difference that could break production, without sending anyone your secrets.**

---

## 1. Status & Verification

- **Implementation Scope**: Both mandatory milestones **P0-A** (privacy foundation & browser workbench) and **P0-B** (CI tokens, release-gate API, `sealdiff check` CLI, and CI workflow) plus **P1** enhancements (fingerprint-bound self-lapsing waivers, snapshot history & seal-diff comparison, and one-click synthetic sample fixture onboarding via Glass Envelope) are implemented and verified locally.
- **CI Workflow**: Defined in [.github/workflows/ci.yml](.github/workflows/ci.yml) (passed on GitHub Actions with MongoDB `8.3.16` configured; runs `npm ci`, `npm run lint`, `npm test`, core coverage, `npm run build`, and Playwright privacy canary) alongside the release-gate template [.github/workflows/sealdiff-gate.example.yml](.github/workflows/sealdiff-gate.example.yml).
- **Demo & Evidence**: Tested locally against MongoDB Community `9.0.9` and isolated `MongoMemoryServer` instances; visual product, testing/CI, and CodeZero mission evidence is indexed in [evidence/README.md](evidence/README.md), with a step-by-step reviewer walkthrough and symbol reference in [docs/REVIEWER_GUIDE.md](docs/REVIEWER_GUIDE.md). No paid cloud hosting is required.

### Visual Walkthrough (Screenshots)

| Application Dashboard | Glass Envelope (Local vs. Outgoing JSON) |
|---|---|
| ![Application Dashboard](evidence/01-product/01-application-dashboard.png) | ![Glass Envelope](evidence/01-product/03-glass-envelope.png) |

| Release Gate `HOLD` + Finding Drawer | Release Gate `PASS` |
|---|---|
| ![Release Gate HOLD](evidence/01-product/06-release-gate-hold.png) | ![Release Gate PASS](evidence/01-product/07-release-gate-pass.png) |

Full gallery (18 screenshots covering Product, DevTools privacy proofs, local tests, GitHub Actions CI, and CodeZero missions): [evidence/README.md](evidence/README.md).

---

## 2. Check the Privacy Claim Yourself (DevTools Walkthrough)

You can independently verify that raw `.env` values and the `sdl1_` project key never leave the browser:

1. Start the application locally (`npm run dev:api` and `npm run dev:web`, or build and run `npm start`).
2. Open browser DevTools → **Network** tab (preserve log) and **Application** → **Local Storage / Session Storage / Cookies / IndexedDB**.
3. Register or sign in, create a project, and generate a `256-bit` project key (`sdl1_...`).
   - Inspect `PUT /api/v1/projects/:projectId/key-check`: the payload contains only `{ "keyCheck": "<64-hex>" }`.
   - Inspect Storage: `localStorage`, `sessionStorage`, `IndexedDB`, and cookies contain **zero** occurrences of the `sdl1_` key (only an `httpOnly`, `SameSite=Strict` session JWT cookie exists).
4. Select `samples/production.env.example` into the `production` column.
   - The **Glass Envelope** modal shows raw values on the left (**LOCAL ONLY — NEVER SENT**) and the exact JSON payload on the right.
5. Click **Confirm & Seal Upload** and inspect `POST /api/v1/projects/:projectId/environments/:environmentId/snapshots` in the Network tab:
   - Request body contains only `{ "source": "browser", "entries": [{ "name", "seal", "flags" }], "duplicates": [...] }`.
   - Neither `changeme`, `demo-shared-jwt-secret-002`, `localhost:4000`, filename, nor `sdl1_` appears anywhere in the request URL, headers, or body.

---

## 3. Problem & Core Features

Configuration drift across `local`, `staging`, and `production` causes production incidents (leftover `localhost` URLs, placeholder values, missing keys, or shared secrets). Traditional comparison tools require uploading plaintext `.env` files to a server.

Sealdiff solves this by keeping parsing and cryptographic sealing strictly local:

- **Local `.env` parsing & flag derivation (`@sealdiff/core`)**: Runs identically in browser memory and the Node CLI; handles BOM, LF/CRLF, `export `, quotes, multiline values, escapes, duplicate-key tracking, and line-number-only parse errors.
- **Project-scoped HMAC-SHA-256 seals**: Derives deterministic 64-char hex seals from a browser-generated 256-bit `sdl1_` key held in tab memory only.
- **Glass Envelope preview**: Displays parsed local values side-by-side with the exact JSON payload before upload.
- **Environment matrix & deterministic rule engine**: Evaluates `MISSING`, `EMPTY`, `PLACEHOLDER`, `LOCALHOST`, `SHARED_SECRET`, `MISMATCH`, `MUST_DIFFER`, `HASH_CUT`, `DUPLICATE_KEY`, and `WHITESPACE` with per-variable `any`, `match`, `differ`, and `requiredIn` rules.
- **Fail-closed release verdicts (`PASS` / `HOLD`)**: Protected environments fail closed if any unwaived `BLOCK` finding remains or no snapshot exists.
- **Mandatory P0-B CI release gate & CLI (`sealdiff check`)**: Evaluates candidate `.env` files locally in CI without persisting candidate snapshots, exiting `0` (`PASS`), `1` (`HOLD`), or `2` (evaluation error).

---

## 4. Privacy Architecture & Data Flow

```text
           LOCAL BROWSER (apps/web)                   LOCAL CI RUNNER (apps/cli)
      .env stays in browser tab memory               .env stays on runner filesystem
                      |                                              |
          @sealdiff/core parseEnv()                      @sealdiff/core parseEnv()
          deriveFlags() + computeSeal()                  deriveFlags() + computeSeal()
                      |                                              |
             Glass Envelope preview                         Local keyCheck verify
                      |                                              |
        POST .../snapshots (JSON only)               POST /api/v1/gate/check (Bearer token)
        { source, entries, duplicates }              { environment, source, entries, duplicates }
                      |                                              |
                      +----------------------+-----------------------+
                                             |
                                   Express 5 REST API (apps/api)
                       Helmet CSP / Origin check / Zod .strict() / Owner isolation
                           buildEnvironmentMatrix() over names, seals & flags
                                             |
                                          MongoDB
                  users | projects (embedded environments) | snapshots | rules | apiTokens | waivers (P1)
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/adr/](docs/adr/).

---

## 5. What the Server Learns vs. Never Receives

| Server can learn | Server never receives |
|---|---|
| Variable names (`^[A-Za-z_][A-Za-z0-9_]{0,127}$`) | Raw `.env` values |
| Which environments have a snapshot | `sdl1_` project key |
| Client-attested boolean flags (`empty`, `placeholder`, `localhost`, `whitespace`, `hashCut`) | Original `.env` file contents |
| Same-variable equality within a project (via equal HMAC seals) | Value length or value prefix |
| Duplicate variable names and occurrence counts | Local filesystem path or filename |
| Project owner, environment names, upload timestamps, CI token usage | Parsed source lines or parse excerpts |
| Gate `PASS` / `HOLD` verdict | Reversible encrypted copies of values |

---

## 6. Threat Model & Key Controls

- **HMAC over plain SHA-256**: Prevents offline dictionary guessing against low-entropy values if the database leaks without the 256-bit `sdl1_` key.
- **Client-attested flags trust boundary**: Value-derived flags (`empty`, `placeholder`, `localhost`, `whitespace`, `hashCut`) are computed locally and cannot be independently verified by the server without raw values. Cross-environment equality, missing variables, `match`/`differ` relations, and snapshot presence are verified server-side.
- **Strict schema & operator rejection**: Zod `.strict()` schemas plus recursive key filtering reject `value`, `raw`, `secret`, `contents`, `content`, `file`, `fileName`, `path`, `fileContent`, `projectKey`, `$`-prefixed MongoDB operators, and unknown fields with HTTP `400`.
- **Auth & CSRF**: `bcryptjs` async hashing (cost `12`), `httpOnly` `SameSite=Strict` (`Secure` in production) JWT cookie, `Origin` check on state-changing requests, auth rate limiting, and owner-scoped queries returning `404` on cross-user access.
- **CSP & zero third-party assets**: Helmet enforces `default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'` with zero remote fonts, telemetry, or scripts.

Full details: [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

---

## 7. MERN Technology Stack

| Layer | Technology (Verified in `docs/PACKAGE_COMPATIBILITY.md`) |
|---|---|
| Runtime | Node.js `24.15.0` LTS (pinned in `.nvmrc`), npm `11.13.0` workspaces (ESM) |
| Database | MongoDB (`9.0.9` local / MongoDB Atlas Free) + Mongoose `9.13.6` |
| Backend | Express `5.3.0`, Zod `4.6.7`, Helmet `9.0.0`, `bcryptjs` `3.0.3`, `jsonwebtoken` `9.0.3`, `express-rate-limit` `8.7.6`, `cookie-parser` `1.4.7` |
| Frontend | React `19.3.1`, Vite `8.4.4`, React Router `8.5.5`, TanStack Query `5.108.7`, `lucide-react` `1.94.0`, CSS Modules |
| Shared Core & CLI | `@sealdiff/core` (Web Crypto + pure-JS dotenv-compatible parser), `@sealdiff/cli` |
| Testing | Vitest `5.1.2`, `@vitest/coverage-v8` `5.1.2`, Supertest `7.3.2`, `mongodb-memory-server` `12.0.0`, `@testing-library/react` `16.3.3`, Playwright `1.66.0` |

---

## 8. Repository Structure

```text
sealdiff/
├── apps/
│   ├── api/                 # Express 5 REST API, Mongoose models, services, validators, Supertest suite
│   ├── cli/                 # Mandatory `sealdiff check` CLI and exit-code tests
│   └── web/                 # React 19 + Vite 8 browser workbench and unit tests
├── packages/
│   └── core/                # Shared parser, flags, sdl1_ key codec, Web Crypto HMAC, rule engine, tests
├── samples/                 # Synthetic .env.example fixtures (local, staging, production, production-fixed)
├── e2e/                     # Playwright privacy canary & isolated production test server
├── evidence/                # Screenshots for 01-product, 02-testing-and-ci, and 03-development-process
├── docs/                    # PLAN.md, IMPLEMENTATION_PLAN.md, REVIEWER_GUIDE.md, ARCHITECTURE.md, DATABASE_DESIGN.md, THREAT_MODEL.md, TESTING.md, LIMITATIONS.md, CODE0_LOG.md, adr/
├── .github/workflows/       # ci.yml and sealdiff-gate.example.yml
├── .env.example
├── .nvmrc
├── eslint.config.js
├── playwright.config.js
├── vitest.config.js
└── package.json
```

---

## 9. Installation & Environment Variables

1. Ensure Node.js `24.15.0` (matching [.nvmrc](.nvmrc)) and MongoDB Community Server (`mongodb://127.0.0.1:27017`) are installed.
2. Clone the repository and install dependencies cleanly:

```powershell
npm ci
```

3. Copy `.env.example` to `.env` at the repository root (or `apps/api/.env`, never commit either `.env`) and set a local `JWT_SECRET` (at least 32 characters in production):

| Variable | Purpose | Local Default (`.env.example`) |
|---|---|---|
| `PORT` | Express API port | `4000` |
| `NODE_ENV` | `development \| test \| production` | `development` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/sealdiff` |
| `JWT_SECRET` | HS256 cookie signing secret | Replace locally (min 32 chars in prod) |
| `APP_ORIGIN` | Allowed same-origin URL for `Origin` checks | `http://localhost:5173` |
| `DEMO_DATA_TTL_DAYS` | Retention window for optional seeded demo docs | `30` |

4. Initialize MongoDB collections and indexes:

```powershell
npm run db:indexes
```

---

## 10. Running Locally

### Quick Reviewer Demo (No Local MongoDB Setup Required)

```powershell
npm ci
npm run build
node e2e/startTestServer.mjs
```

Opens an isolated ephemeral `MongoMemoryServer` + Express 5 + built React workbench at `http://127.0.0.1:4100`. See [docs/REVIEWER_GUIDE.md](docs/REVIEWER_GUIDE.md) for a complete step-by-step UI/CLI evaluation script and codebase symbol map.

### Development mode (Vite dev server + Express API)

```powershell
# Terminal 1: API on http://localhost:4000
npm run dev:api

# Terminal 2: React workbench on http://localhost:5173 (proxies /api and /health)
npm run dev:web
```

### Production mode (single same-origin Express service)

```powershell
npm run build
$env:NODE_ENV='production'
$env:APP_ORIGIN='http://localhost:4000'
npm start
```

---

## 11. Synthetic Sample Workflow

Synthetic fixtures in [samples/](samples/) contain zero real credentials:

1. Register/sign in, create a project, and save the generated `sdl1_...` key.
2. Upload [samples/local.env.example](samples/local.env.example) into `local` and [samples/staging.env.example](samples/staging.env.example) into `staging`.
3. Add a rule for `JWT_SECRET` with `relation: differ` across `local`, `staging`, and `production`.
4. Upload [samples/production.env.example](samples/production.env.example) into `production` → produces **HOLD** with 4 blockers:
   - `API_URL`: `LOCALHOST` (`BLOCK`)
   - `FEATURE_FLAG_AUDIT`: `MISSING` (`BLOCK`)
   - `JWT_SECRET`: `SHARED_SECRET` (`BLOCK` due to `differ`)
   - `WEBHOOK_TOKEN`: `PLACEHOLDER` (`BLOCK`)
5. Upload [samples/production-fixed.env.example](samples/production-fixed.env.example) into `production` → produces **PASS** (`0` findings).

---

## 12. Test Commands & Actual Results

| Check | Command | Observed Result |
|---|---|---|
| Lint | `npm run lint` | Exit `0` (0 errors, 0 warnings) |
| Full Unit, MongoDB, API & CLI Suite | `npm test` | **20 test files passed, 57 tests passed** (final local result) |
| GitHub Actions CI | [.github/workflows/ci.yml](.github/workflows/ci.yml) | **Passed** with MongoDB `8.3.16` configured (`MONGOMS_VERSION=8.3.16`; lint, `npm test`, core coverage, build, and Playwright canary) |
| Core Coverage | `npx vitest run --project core --coverage --coverage.include="packages/core/src/**/*.js"` | **23/23 tests passed; 93.75% lines, 92.96% stmts, 98.14% funcs** |
| Production Web Build | `npm run build` | Exit `0` (Vite 8.4.4 built `apps/web/dist`) |
| MongoDB Indexes | `npm run db:indexes` | Exit `0` (all 6 collections and unique/compound/TTL indexes verified) |
| Playwright Privacy Canary | `npm run test:e2e` | **1 passed** (plus observed failing under a controlled leak probe mutation before revert) |

See [docs/TESTING.md](docs/TESTING.md) for detailed test matrices.

---

## 13. CLI Usage (`sealdiff check` — Mandatory P0-B)

The CLI shares `@sealdiff/core` with the browser so parsing, local flags, `keyCheck`, and HMAC seals are byte-for-byte identical. Credentials are supplied strictly via environment variables (CLI `--key` / `--token` flags are rejected).

```bash
SEALDIFF_URL=http://127.0.0.1:4000 \
SEALDIFF_TOKEN=sdl_tok_... \
SEALDIFF_KEY=sdl1_... \
npx sealdiff check --env production --file ./samples/production.env.example
```

### Exit Codes (Fail-Closed)

- **`0`**: `PASS` — target environment has no blocking findings.
- **`1`**: `HOLD` — target environment has one or more unwaived `BLOCK` findings or no snapshot.
- **`2`**: Evaluation error — missing configuration, wrong project key (aborts before `/gate/check`), invalid/revoked CI token, parse error, or network/API failure.

In CI ([.github/workflows/sealdiff-gate.example.yml](.github/workflows/sealdiff-gate.example.yml)), **any non-zero exit (`1` or `2`) fails the job** (`continue-on-error: true` is never used).

---

## 14. MongoDB Engineering Deep Dive

Sealdiff defines **six collections** in `apps/api/src/models/`:

1. `users` (**P0-A**) — accounts (`email` unique)
2. `projects` (**P0-A**) — owned projects with **embedded `environments`** (max 6; default `local`, `staging`, `production`)
3. `snapshots` (**P0-A**) — append-only historical sealed metadata (no update/delete API routes)
4. `rules` (**P0-A**) — per-variable `requiredIn` and `relation`
5. `apiTokens` (**P0-B**) — SHA-256 `tokenHash` records scoped to `gate:check` and allowed environments
6. `waivers` (**P1**) — finding-fingerprint-bound temporary exceptions that automatically stop applying when the underlying value seal or finding state changes.

### Latest-Snapshot Aggregation Pipeline

After authenticating project ownership, `getLatestSnapshotsByEnvironment(projectId)` executes:

```js
const latestSnapshots = await Snapshot.aggregate([
  {
    $match: {
      projectId: new mongoose.Types.ObjectId(String(projectId)),
      ...activeDemoFilter()
    }
  },
  { $sort: { environmentId: 1, createdAt: -1, _id: -1 } },
  {
    $group: {
      _id: '$environmentId',
      latest: { $first: '$$ROOT' }
    }
  },
  { $replaceRoot: { newRoot: '$latest' } },
  { $sort: { environmentId: 1 } }
]);
```

### Index Table

| Collection | Indexes |
|---|---|
| `users` | `{ email: 1 }` (unique); `{ demoExpiresAt: 1 }` (`expireAfterSeconds: 0`) |
| `projects` | `{ ownerId: 1, slug: 1 }` (unique); `{ ownerId: 1, updatedAt: -1 }`; `{ demoExpiresAt: 1 }` (`expireAfterSeconds: 0`) |
| `snapshots` | `{ projectId: 1, environmentId: 1, createdAt: -1, _id: -1 }`; `{ demoExpiresAt: 1 }` (`expireAfterSeconds: 0`) |
| `rules` | `{ projectId: 1, variableName: 1 }` (unique); `{ demoExpiresAt: 1 }` (`expireAfterSeconds: 0`) |
| `apiTokens` | `{ tokenHash: 1 }` (unique); `{ projectId: 1, revokedAt: 1 }`; `{ demoExpiresAt: 1 }` (`expireAfterSeconds: 0`) |
| `waivers` | `{ projectId: 1, environmentId: 1, variableName: 1, findingCode: 1, findingFingerprint: 1 }` (unique); `{ demoExpiresAt: 1 }` (`expireAfterSeconds: 0`) |

### Demo TTL & Immutability Semantics

- **Demo-only TTL**: Normal user records omit `demoExpiresAt`. Only seeded demo documents carry a BSON `Date` in `demoExpiresAt`, and `activeDemoFilter()` excludes expired demo records immediately before MongoDB's asynchronous background TTL thread deletes them.
- **Index Initialization**: Run `npm run db:indexes` (`createIndexes()`, never destructive `syncIndexes()`).
- **Append-only snapshots**: Snapshot mutations/deletions are disabled in the API, but this is not a cryptographic WORM store against direct database administrator access.

See [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md).

---

## 15. AI-Assisted Development Disclosure

- **Primary implementation agent (Google Antigravity)**: Antigravity (individual free plan, checked `17 Dec 2026`, powered by Gemini) performed the bulk implementation across `packages/core`, `apps/api`, `apps/web`, `apps/cli`, MongoDB schemas/aggregation, unit/integration/Playwright canary tests, CI workflows, and engineering documentation across Phases 0–6.
- **Targeted engineering assistant (Frigga CodeZero / Code0)**: Used separately across five documented engineering missions logged in [docs/CODE0_LOG.md](docs/CODE0_LOG.md) (with VS Code session screenshots in [evidence/03-development-process/](evidence/03-development-process/)):
  1. **Mission 1 — Architecture & requirements review (`Planned` mode, OpenRouter)**: Reviewed `docs/PLAN.md` and drafted `docs/IMPLEMENTATION_PLAN.md`; owner corrected initial misstatements (Node 26 LTS, `apiTokens`, embedded `environments`, demo-only `demoExpiresAt` TTL, 64-char hex HMAC).
  2. **Mission 2 — Upload & API flow tracing (OpenRouter)**: Traced the 10-stage browser parse → HMAC seal → Glass Envelope → Express validation → MongoDB `Snapshot` pipeline and verified privacy boundaries.
  3. **Mission 3 — Rule engine & release gate review (OpenRouter)**: Audited all 10 finding codes, waiver fingerprinting, `/api/v1/gate/*`, and `sealdiff check` exit codes; identified P1 gap (`deleteRule()` missing `activeDemoFilter()`).
  4. **Mission 4 — Security review (OpenRouter → OpenAI Codex `gpt-6-luna`)**: Audited auth, CSRF/`Origin`, CSP/XSS, and token lifecycle; identified `DUMMY_PASSWORD_HASH` cost-10 vs. cost-12 login timing difference and unchecked production `bcryptCost`.
  5. **Mission 5 — Debugging & refactoring (OpenAI Codex `gpt-6-luna`)**: Repaired `package-lock.json` for `npm ci`, aligned `DUMMY_PASSWORD_HASH` to cost 12 with `authService.test.js`, and initiated final validation completed in `2c175e0` / `e6b01dd`.
- **Independent verification**: Every phase and CodeZero mission was independently reviewed and verified locally via ESLint, Vitest (`20` files / `57` tests), Supertest, `MongoMemoryServer`, `npm run db:indexes`, `vite build`, spawned CLI checks, Playwright privacy canary, and GitHub Actions CI (`MONGOMS_VERSION=8.3.16`). Antigravity work is never attributed to CodeZero, and no artificial CodeZero commit trailers were manufactured.

---

## 16. Known Limitations & Future Improvements

- **Known limitations**: Client-attested value flags cannot be server-verified; same-variable equality across environments is observable in DB; lost `sdl1_` keys cannot be recovered; waivers auto-lapse on fingerprint change rather than supporting multi-approver workflows. See [docs/LIMITATIONS.md](docs/LIMITATIONS.md).
- **Future improvements**: Reusable composite GitHub Action wrapper, scheduled key rotation guidance, and time-bounded waiver expiry alongside fingerprint binding.
