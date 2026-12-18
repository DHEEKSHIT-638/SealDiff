# Sealdiff

**Catch environment configuration drift before it breaks production — without ever sending your secrets to a server.**

Sealdiff is a privacy-first MERN platform for comparing `.env` configurations across `local`, `staging`, and `production` environments and gating CI/CD releases. Unlike traditional diff tools that require uploading plaintext secrets to a backend, Sealdiff parses `.env` files, inspects values for common hazards, and computes project-scoped `HMAC-SHA-256` seals **entirely inside browser memory or the local CI runner**. Only variable names, cryptographic seals, and boolean diagnostic flags ever reach the server.

---

## 1. Why Sealdiff Exists & How It Works

### The Problem
Production outages frequently start with a single quiet configuration mistake:
- A leftover `http://localhost:4000` URL promoted into production
- A placeholder token like `changeme` left unreplaced
- A `JWT_SECRET` accidentally copied from staging into production
- A new feature flag added locally and forgotten in production

Teams normally check for this drift by pasting `.env` files into online diff tools or storing plaintext config in third-party dashboards — creating a dangerous new secret exposure surface.

### The Sealdiff Approach
Sealdiff separates **reading secrets** (always local) from **comparing structure and equality** (server-side):

1. **Client-Side Key & Local Parsing**: Each project generates a 256-bit random key (`sdl1_...`) kept exclusively in browser tab memory (or supplied via CI environment variables). Using the shared `@sealdiff/core` engine, `.env` files are parsed locally — never uploaded.
2. **Glass Envelope Preview**: Before any upload leaves the browser, the **Glass Envelope** modal shows your local parsed values side-by-side with the exact JSON payload (`{ source, entries: [{ name, seal, flags }], duplicates }`) so you can verify zero secrets are transmitted.
3. **Deterministic Rule Engine & Release Gate**: The Express 5 API stores only immutable sealed snapshots in MongoDB and evaluates 10 deterministic rules (`MISSING`, `EMPTY`, `PLACEHOLDER`, `LOCALHOST`, `SHARED_SECRET`, `MISMATCH`, `MUST_DIFFER`, `HASH_CUT`, `DUPLICATE_KEY`, `WHITESPACE`) to compute a fail-closed **`PASS`** or **`HOLD`** verdict.
4. **CI Gate CLI (`sealdiff check`)**: Your CI pipeline runs `sealdiff check` locally against a candidate `.env` file using the exact same `@sealdiff/core` parser and HMAC logic, failing the build (`exit 1` on `HOLD`, `exit 2` on evaluation error) without persisting candidate snapshots.

### Architecture & Privacy Boundary

```mermaid
flowchart LR
  subgraph Client["Local Trust Boundary (Browser or CI Runner)"]
    EnvFile[".env File on Disk / Tab Memory"] --> Core["@sealdiff/core: parseEnv + deriveFlags + computeSeal"]
    Key["256-bit Project Key (sdl1_...) — Memory Only"] --> Core
    Core --> Glass["Glass Envelope Preview / Local keyCheck"]
  end

  Glass -->|"HTTPS Same-Origin JSON Only (Names, 64-hex Seals, Boolean Flags)"| Api

  subgraph Server["Server Boundary (apps/api — Express 5)"]
    Api["Helmet CSP + Origin Check + Zod .strict() + Owner Isolation"] --> Matrix["Rule Engine & Matrix Verdict (PASS / HOLD)"]
  end

  Matrix --> Db[("MongoDB: users, projects, snapshots, rules, apiTokens, waivers")]
```

---

## 2. Core Features & User Workflows

- **Account Auth & Strict Tenant Isolation**: Email/password registration and login using `bcryptjs` (cost `12`), `httpOnly` `SameSite=Strict` JWT cookies, same-origin `Origin` enforcement, and `ownerId`-scoped database queries (`404` on cross-owner access).
- **Tab-Memory-Only Project Keys (`KeyGatePanel`)**: Generates a 32-byte `sdl1_` key in browser memory only (`localStorage`, `sessionStorage`, `IndexedDB`, and cookies never store it). Only a one-way `keyCheck` verifier is saved on the server; locking the project wipes tab memory immediately.
- **Glass Envelope & Local `.env` Parser**: Handles UTF-8 BOM, LF/CRLF, `export ` prefixes, single/double/backtick quotes, multiline quoted values, escapes, duplicate-key tracking, and line-number-only parse errors (never leaking values into error messages).
- **Cross-Environment Matrix & 5×5 `SealGlyph`**: Visualizes every variable across `local`, `staging`, and `production` with deterministic 5×5 visual seal glyphs so identical values are immediately recognizable without showing plaintext.
- **Rule Editor & Fail-Closed Verdicts**: Supports per-variable `requiredIn` environment lists and cross-environment relations (`any`, `match`, `differ`). Protected environments fail closed with **`HOLD`** if any unwaived `BLOCK` finding exists or no snapshot has been uploaded.
- **Fingerprint-Bound Self-Lapsing Waivers & Snapshot History**: Waivers suppress only a specific `code:envId:variableName:fingerprint` tuple and automatically stop applying the moment the underlying value or seal changes. Snapshot History lets reviewers inspect append-only uploads and seal diffs over time.
- **Mandatory CI Release Gate & `sealdiff check` CLI**: Project-scoped `sdl_tok_...` CI tokens (stored only as `SHA-256` hashes, scoped to `gate:check` and allowed environments) power `sealdiff check` in CI workflows.

---

## 3. Screenshots & Visual Walkthrough

| Application Dashboard | Glass Envelope (Local vs. Outgoing JSON) |
|---|---|
| ![Application Dashboard](evidence/01-product/01-application-dashboard.png) | ![Glass Envelope](evidence/01-product/03-glass-envelope.png) |

| Release Gate `HOLD` + Finding Drawer | Release Gate `PASS` |
|---|---|
| ![Release Gate HOLD](evidence/01-product/06-release-gate-hold.png) | ![Release Gate PASS](evidence/01-product/07-release-gate-pass.png) |

Browse all 18 captured screenshots (Product UI, DevTools Network & Storage proofs, Local Test Runs, GitHub Actions CI, and CodeZero Missions) in [evidence/README.md](evidence/README.md).

---

## 4. Quickstart & Running Locally

### Option A: Quick Reviewer Demo (Zero Setup — No Local MongoDB Config Needed)

Run the production-built application immediately against an isolated ephemeral `MongoMemoryServer`:

```powershell
npm ci
npm run build
node e2e/startTestServer.mjs
```

Open **`http://127.0.0.1:4100`** in your browser. See [docs/REVIEWER_GUIDE.md](docs/REVIEWER_GUIDE.md) for a step-by-step interactive test script and complete codebase symbol reference.

### Option B: Standard Local Development (MongoDB + Vite + Express)

1. Ensure **Node.js `24.15.0`** (matching [.nvmrc](.nvmrc)) and **MongoDB Community Server** (`mongodb://127.0.0.1:27017`) are installed.
2. Install dependencies and copy `.env.example` to `.env` (never commit `.env`):

```powershell
npm ci
Copy-Item .env.example .env
```

| Variable | Purpose | Local Default (`.env.example`) |
|---|---|---|
| `PORT` | Express API port | `4000` |
| `NODE_ENV` | `development \| test \| production` | `development` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/sealdiff` |
| `JWT_SECRET` | HS256 cookie signing secret | Replace locally (min 32 chars in prod) |
| `APP_ORIGIN` | Allowed same-origin URL for `Origin` checks | `http://localhost:5173` |
| `DEMO_DATA_TTL_DAYS` | Retention window for optional seeded demo docs | `30` |

3. Initialize MongoDB collections and indexes, then start the API and React dev server:

```powershell
npm run db:indexes

# Terminal 1: Express API on http://localhost:4000
npm run dev:api

# Terminal 2: React workbench on http://localhost:5173 (proxies /api and /health)
npm run dev:web
```

### Option C: Production Same-Origin Mode

```powershell
npm run build
$env:NODE_ENV='production'
$env:APP_ORIGIN='http://localhost:4000'
npm start
```

---

## 5. Try the Sample Drift Scenario & Verify Privacy in DevTools

Synthetic fixtures in [samples/](samples/) contain zero real credentials and reproduce a realistic configuration incident:

1. **Register & initialize key**: Sign in, create a project, generate your `sdl1_...` key, and initialize the verifier (`PUT /api/v1/projects/:projectId/key-check`).
2. **Verify zero persistence**: Open Chrome DevTools → **Application** (`Local storage`, `Session storage`, `IndexedDB`, `Cookies`) — zero `sdl1_` keys exist anywhere in storage.
3. **Seed `local` and `staging` + `differ` rule**: Upload [samples/local.env.example](samples/local.env.example) to `local` and [samples/staging.env.example](samples/staging.env.example) to `staging`, then add a rule for `JWT_SECRET` with `relation: differ` across all 3 environments (or click **Run 3-env sample demo (HOLD)**).
4. **Inspect Glass Envelope & Network Payload**: Select [samples/production.env.example](samples/production.env.example) into `production`. The Glass Envelope shows raw values on the left (**LOCAL ONLY**) and safe JSON on the right. Open DevTools → **Network** (`Keep log` checked), click **Confirm & Seal Upload**, and inspect the `POST .../snapshots` payload: neither `changeme`, `demo-shared-jwt-secret-002`, `localhost:4000`, filename, nor `sdl1_` ever crosses the wire.
5. **Diagnose `HOLD` → Fix to `PASS`**: Production reports **HOLD** with 4 `BLOCK` findings (`API_URL: LOCALHOST`, `FEATURE_FLAG_AUDIT: MISSING`, `JWT_SECRET: SHARED_SECRET`, `WEBHOOK_TOKEN: PLACEHOLDER`). Upload [samples/production-fixed.env.example](samples/production-fixed.env.example) to achieve **PASS** (`0` findings).

---

## 6. Privacy Guarantees & Threat Model

| What the server can learn | What the server never receives |
|---|---|
| Variable names (`^[A-Za-z_][A-Za-z0-9_]{0,127}$`) | Raw `.env` values |
| Which environments have a snapshot | `sdl1_` project key |
| Client-attested boolean flags (`empty`, `placeholder`, `localhost`, `whitespace`, `hashCut`) | Original `.env` file contents |
| Same-variable equality within a project (via equal HMAC seals) | Value length or value prefix |
| Duplicate variable names and occurrence counts | Local filesystem path or filename |
| Project owner, environment names, upload timestamps, CI token usage | Parsed source lines or parse excerpts |
| Gate `PASS` / `HOLD` verdict | Reversible encrypted copies of values |

### Key Security Controls
- **HMAC over plain SHA-256**: Prevents offline dictionary guessing against low-entropy values if the database leaks without the 256-bit `sdl1_` key ([ADR 001](docs/adr/001-hmac-over-plain-hash.md)).
- **Client-attested flags trust boundary**: Value-derived flags are computed locally and treated as client-attested metadata; cross-environment equality, missing variables, `match`/`differ` relations, and snapshot presence are verified server-side ([ADR 002](docs/adr/002-values-stay-client-side.md)).
- **Strict schema & operator rejection**: Zod `.strict()` schemas plus recursive key filtering reject `value`, `raw`, `secret`, `contents`, `content`, `file`, `fileName`, `path`, `fileContent`, `projectKey`, `$`-prefixed MongoDB operators, and unknown fields with HTTP `400`.
- **Auth, CSRF & CSP**: `bcryptjs` async hashing (cost `12` enforced in production), `httpOnly` `SameSite=Strict` JWT cookie, `Origin` check on state-changing routes, auth rate limiting, and Helmet CSP with zero remote fonts, scripts, or analytics ([ADR 003](docs/adr/003-single-express-deployment.md)).

Full details: [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

---

## 7. Technology Stack & Repository Structure

| Layer | Technology (Verified in [docs/PACKAGE_COMPATIBILITY.md](docs/PACKAGE_COMPATIBILITY.md)) |
|---|---|
| Runtime | Node.js `24.15.0` LTS (pinned in `.nvmrc`), npm `11.13.0` workspaces (ESM) |
| Database | MongoDB (`9.0.9` local / `8.3.16` CI / Atlas Free) + Mongoose `9.13.6` |
| Backend | Express `5.3.0`, Zod `4.6.7`, Helmet `9.0.0`, `bcryptjs` `3.0.3`, `jsonwebtoken` `9.0.3`, `express-rate-limit` `8.7.6`, `cookie-parser` `1.4.7` |
| Frontend | React `19.3.1`, Vite `8.4.4`, React Router `8.5.5`, TanStack Query `5.108.7`, `lucide-react` `1.94.0`, CSS Modules |
| Shared Core & CLI | `@sealdiff/core` (Web Crypto + pure-JS dotenv parser + rule engine), `@sealdiff/cli` (`sealdiff check`) |
| Testing | Vitest `5.1.2`, `@vitest/coverage-v8` `5.1.2`, Supertest `7.3.2`, `mongodb-memory-server` `12.0.0`, `@testing-library/react` `16.3.3`, Playwright `1.66.0` |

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
├── docs/                    # ARCHITECTURE.md, DATABASE_DESIGN.md, THREAT_MODEL.md, TESTING.md, REVIEWER_GUIDE.md, LIMITATIONS.md, CODE0_LOG.md, adr/
├── .github/workflows/       # ci.yml and sealdiff-gate.example.yml
├── .env.example
├── .nvmrc
├── eslint.config.js
├── playwright.config.js
├── vitest.config.js
└── package.json
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for package dependency rules and sequence diagrams.

---

## 8. Testing, Core Coverage & CI Verification

| Check | Command | Observed Result |
|---|---|---|
| Lint | `npm run lint` | Exit `0` (0 errors, 0 warnings) |
| Full Unit, MongoDB, API & CLI Suite | `npm test` | **20 test files passed, 57 tests passed** (final local result) |
| GitHub Actions CI | [.github/workflows/ci.yml](.github/workflows/ci.yml) | **Passed** with MongoDB `8.3.16` configured (`MONGOMS_VERSION=8.3.16`; lint, `npm test`, core coverage, build, and Playwright canary) |
| Core Coverage | `npx vitest run --project core --coverage --coverage.include="packages/core/src/**/*.js"` | **23/23 tests passed; 93.75% lines, 92.96% stmts, 98.14% funcs** |
| Production Web Build | `npm run build` | Exit `0` (Vite 8.4.4 built `apps/web/dist`) |
| MongoDB Indexes | `npm run db:indexes` | Exit `0` (all 6 collections and unique/compound/TTL indexes verified) |
| Playwright Privacy Canary | `npm run test:e2e` | **1 passed** (plus observed failing under a controlled leak probe mutation before revert) |

See [docs/TESTING.md](docs/TESTING.md) for the complete test matrix and local MongoDB configuration notes.

---

## 9. CLI Release Gate (`sealdiff check`)

The CLI shares `@sealdiff/core` with the browser so parsing, flags, `keyCheck`, and HMAC seals are byte-for-byte identical. Credentials are supplied strictly via environment variables (`--key` and `--token` CLI flags are rejected):

```bash
SEALDIFF_URL=http://127.0.0.1:4000 \
SEALDIFF_TOKEN=sdl_tok_... \
SEALDIFF_KEY=sdl1_... \
npx sealdiff check --env production --file ./samples/production.env.example
```

- **`0` (`PASS`)**: Target environment has zero unwaived `BLOCK` findings and an existing snapshot.
- **`1` (`HOLD`)**: Target environment has one or more unwaived `BLOCK` findings (or no snapshot).
- **`2` (Error)**: Missing configuration, wrong project key (aborts before `/gate/check`), invalid/revoked CI token, parse failure, or network error.

In CI ([.github/workflows/sealdiff-gate.example.yml](.github/workflows/sealdiff-gate.example.yml)), any non-zero exit (`1` or `2`) fails the pipeline job.

---

## 10. MongoDB Engineering Deep Dive

Sealdiff models **six collections** in `apps/api/src/models/`:
1. `users` — user accounts (`email` unique)
2. `projects` — owned workspaces with **embedded `environments`** (max 6; default `local`, `staging`, `production`)
3. `snapshots` — append-only historical sealed metadata (no `PUT`/`PATCH`/`DELETE` API routes)
4. `rules` — per-variable `requiredIn` and `relation` (`any | match | differ`)
5. `apiTokens` — `SHA-256` `tokenHash` records scoped to `gate:check` and allowed environments
6. `waivers` — finding-fingerprint-bound temporary exceptions that auto-lapse when the underlying seal or finding state changes

### Latest-Snapshot Aggregation Pipeline

After authenticating project ownership (`ownerId`), `getLatestSnapshotsByEnvironment(projectId)` computes the latest snapshot per environment:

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

| Collection | Indexes |
|---|---|
| `users` | `{ email: 1 }` (unique); `{ demoExpiresAt: 1 }` (`expireAfterSeconds: 0`) |
| `projects` | `{ ownerId: 1, slug: 1 }` (unique); `{ ownerId: 1, updatedAt: -1 }`; `{ demoExpiresAt: 1 }` (`expireAfterSeconds: 0`) |
| `snapshots` | `{ projectId: 1, environmentId: 1, createdAt: -1, _id: -1 }`; `{ demoExpiresAt: 1 }` (`expireAfterSeconds: 0`) |
| `rules` | `{ projectId: 1, variableName: 1 }` (unique); `{ demoExpiresAt: 1 }` (`expireAfterSeconds: 0`) |
| `apiTokens` | `{ tokenHash: 1 }` (unique); `{ projectId: 1, revokedAt: 1 }`; `{ demoExpiresAt: 1 }` (`expireAfterSeconds: 0`) |
| `waivers` | `{ projectId: 1, environmentId: 1, variableName: 1, findingCode: 1, findingFingerprint: 1 }` (unique); `{ demoExpiresAt: 1 }` (`expireAfterSeconds: 0`) |

- **Demo-only TTL**: Normal user records omit `demoExpiresAt`. Only seeded demo documents carry a BSON `Date`, and `activeDemoFilter()` excludes expired demo records immediately before MongoDB's background TTL monitor removes them.
- **Non-destructive index setup**: `npm run db:indexes` runs `createIndexes()` (never `syncIndexes()`).

See [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md) for the full schema ERD and lifecycle details.

---

## 11. AI-Assisted Development Disclosure

- **Primary implementation agent (Google Antigravity)**: Antigravity (individual free plan, checked `17 Dec 2026`, powered by Gemini) performed the bulk implementation across `packages/core`, `apps/api`, `apps/web`, `apps/cli`, MongoDB schemas/aggregation, unit/integration/Playwright canary tests, CI workflows, and engineering documentation across Phases 0–6.
- **Targeted engineering assistant (Frigga CodeZero / Code0)**: Used separately across five documented engineering missions logged in [docs/CODE0_LOG.md](docs/CODE0_LOG.md) (with VS Code session screenshots in [evidence/03-development-process/](evidence/03-development-process/)):
  1. **Mission 1 — Architecture & requirements review (`Planned` mode, OpenRouter)**: Reviewed `docs/PLAN.md` and drafted `docs/IMPLEMENTATION_PLAN.md`; owner corrected initial misstatements (Node 26 LTS, `apiTokens`, embedded `environments`, demo-only `demoExpiresAt` TTL, 64-char hex HMAC).
  2. **Mission 2 — Upload & API flow tracing (OpenRouter)**: Traced the 10-stage browser parse → HMAC seal → Glass Envelope → Express validation → MongoDB `Snapshot` pipeline and verified privacy boundaries.
  3. **Mission 3 — Rule engine & release gate review (OpenRouter)**: Audited all 10 finding codes, waiver fingerprinting, `/api/v1/gate/*`, and `sealdiff check` exit codes; identified P1 gap (`deleteRule()` missing `activeDemoFilter()`).
  4. **Mission 4 — Security review (OpenRouter → OpenAI Codex `gpt-6-luna`)**: Audited auth, CSRF/`Origin`, CSP/XSS, and token lifecycle; identified `DUMMY_PASSWORD_HASH` cost-10 vs. cost-12 login timing difference and unchecked production `bcryptCost`.
  5. **Mission 5 — Debugging & refactoring (OpenAI Codex `gpt-6-luna`)**: Repaired `package-lock.json` for `npm ci`, aligned `DUMMY_PASSWORD_HASH` to cost 12 with `authService.test.js`, and initiated final validation completed in `2c175e0` / `e6b01dd`.
- **Independent verification**: Every phase and CodeZero mission was independently reviewed and verified locally via ESLint, Vitest (`20` files / `57` tests), Supertest, `MongoMemoryServer`, `npm run db:indexes`, `vite build`, spawned CLI checks, Playwright privacy canary, and GitHub Actions CI (`MONGOMS_VERSION=8.3.16`). Antigravity work is never attributed to CodeZero, and no artificial CodeZero commit trailers were manufactured.

---

## 12. Known Limitations & Future Improvements

- **Known limitations**: Client-attested value flags cannot be server-verified; same-variable equality across environments is observable in DB; lost `sdl1_` keys cannot be recovered; waivers auto-lapse on fingerprint change rather than supporting multi-approver workflows. See [docs/LIMITATIONS.md](docs/LIMITATIONS.md).
- **Future improvements**: Reusable composite GitHub Action wrapper, scheduled key rotation guidance, and time-bounded waiver expiry alongside fingerprint binding.
