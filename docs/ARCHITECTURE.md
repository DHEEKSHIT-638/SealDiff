# Sealdiff System Architecture

Sealdiff is a modular MERN monorepo organized with npm workspaces and JavaScript ES modules. Its primary architectural goal is **strict isolation of secrets**: all `.env` parsing, heuristic flag derivation, and HMAC sealing live in one pure shared package (`@sealdiff/core`) executed solely on the client (`apps/web` in the browser or `apps/cli` on the CI runner), while the Express API (`apps/api`) operates strictly on variable names, 64-character hex HMAC seals, and boolean metadata.

## 1. Workspace Packages & Dependency Boundaries

```mermaid
flowchart TB
  Web["apps/web (React 19 + Vite 8 Browser Workbench)"] --> Core["packages/core (@sealdiff/core — Pure ESM)"]
  Cli["apps/cli (sealdiff check CLI)"] --> Core
  Api["apps/api (Express 5 REST API + Mongoose 9)"] -->|"Rule evaluation & schema constants only"| Core
  Api --> Mongo[("MongoDB (6 Collections)")]
  Web -->|"Same-Origin /api/v1 JSON (No raw values or sdl1_ key)"| Api
  Cli -->|"Bearer Token /api/v1/gate/* JSON (No raw values or sdl1_ key)"| Api
```

| Package | Location | Responsibility | Forbidden Dependencies |
|---|---|---|---|
| `@sealdiff/core` | `packages/core` | Pure deterministic `.env` parser, local flag derivation, `sdl1_` project-key codec, Web Crypto HMAC-SHA-256 (`keyCheck` and `seal`), 5×5 `SealGlyph`, safe payload builder, deterministic rule engine & verdict calculation | Express, Mongoose, React, Zod, filesystem APIs |
| `@sealdiff/api` | `apps/api` | Importable Express 5 application, Zod strict validation, `bcryptjs` auth, `httpOnly`/`SameSite=Strict` JWT cookies, `Origin` check, Mongoose persistence, latest-snapshot aggregation, CI token auth, release-gate endpoints, static serving of `apps/web/dist` in production | React/Vite runtime modules; never imports `decodeProjectKey`, `computeKeyCheck`, or `computeSeal` |
| `@sealdiff/web` | `apps/web` | React 19 + Vite 8 + React Router 8 + TanStack Query workbench; tab-memory-only key management; Glass Envelope local preview; matrix, Finding Drawer, Rule Editor, CI Token settings | Express, Mongoose, remote fonts/scripts/analytics |
| `@sealdiff/cli` | `apps/cli` | Node CLI (`sealdiff check`) reading candidate `.env` locally, verifying `keyCheck` locally, sealing via `@sealdiff/core`, calling `/api/v1/gate/context` & `/api/v1/gate/check`, returning exit codes `0` / `1` / `2` | Express, React, Mongoose |

## 2. Browser Upload & CI Release-Gate Sequences

```mermaid
sequenceDiagram
  autonumber
  participant User as Developer / CI Runner
  participant Client as Local Client (apps/web or apps/cli)
  participant Core as "@sealdiff/core (Local Memory)"
  participant Api as "apps/api (Express 5)"
  participant DB as MongoDB

  Note over User,Core: Browser Snapshot Upload Flow
  User->>Client: Select .env file + hold sdl1_ key in tab memory
  Client->>Core: parseEnv() + deriveFlags() + computeSeal()
  Core-->>Client: Safe payload { source, entries, duplicates }
  Client-->>User: Show Glass Envelope (Local values vs. exact JSON)
  User->>Client: Click Confirm & Seal Upload
  Client->>Api: POST /api/v1/projects/:id/environments/:envId/snapshots
  Api->>Api: originCheck + requireSession + Zod .strict() + no-$ keys
  Api->>DB: Snapshot.create() + getLatestSnapshotsByEnvironment()
  Api-->>Client: 201 Created + updated matrix verdict (PASS / HOLD)

  Note over User,DB: CI Release Gate Flow (sealdiff check)
  User->>Client: Run sealdiff check --env production --file .env
  Client->>Api: GET /api/v1/gate/context (Bearer sdl_tok_...)
  Api->>DB: Lookup SHA-256 tokenHash + activeDemoFilter()
  Api-->>Client: projectId, keyCheck, allowedEnvironments
  Client->>Core: computeKeyCheck() == keyCheck (abort exit 2 on mismatch)
  Client->>Core: parseEnv() + deriveFlags() + computeSeal()
  Client->>Api: POST /api/v1/gate/check (candidate payload)
  Api->>DB: Load latest snapshots, rules, waivers (NO Snapshot write)
  Api-->>Client: Verdict (PASS -> exit 0, HOLD -> exit 1)
```

## 3. Express Request Pipeline (`apps/api`)

Every incoming request passes through a predictable, security-hardened middleware chain configured in `apps/api/src/app.js`:

1. **`helmet`**: Sets strict Content Security Policy headers (`default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`) and disables `x-powered-by`.
2. **`express.json({ limit: '100kb' })` & `cookieParser()`**: Bounds payload size and parses `httpOnly` session cookies without logging bodies.
3. **`requestId` (`src/middleware/requestId.js`)**: Attaches an opaque `x-request-id` and logs method, path (without query string), status code, and latency — never request bodies or authorization headers.
4. **`originCheck` (`src/middleware/originCheck.js`)**: Validates `Origin` / `Referer` against `APP_ORIGIN` on state-changing cookie-authenticated requests while exempting bearer-authenticated `/api/v1/gate/*` calls.
5. **Route Auth (`requireSession` or `requireGateToken`)**:
   - Session routes verify `HS256` JWT cookies and re-load the active user (`activeDemoFilter()`).
   - Gate routes hash the `Bearer` token with `SHA-256` and enforce `revokedAt: null`, `gate:check` scope, and allowed environment IDs.
6. **Strict Validation (`src/validators/common.js`)**: `parseStrictBody()` recursively rejects any forbidden secret-like key (`value`, `raw`, `secret`, `contents`, `content`, `file`, `fileName`, `path`, `fileContent`, `projectKey`) or `$`-prefixed MongoDB operator before running Zod `.strict()` parsing.
7. **Service & Persistence Layer (`src/services/`, `src/models/`)**: Services enforce `ownerId` filtering on every database query and aggregation pipeline, returning `404` on cross-user access.
8. **Central Error Handler (`src/middleware/errorHandler.js`)**: Maps Mongoose/validation/app errors into `{ error: { code, message, details, requestId } }` without stack traces or sensitive inputs.
9. **Same-Origin Production Serving**: When `NODE_ENV=production`, Express serves `apps/web/dist` directly and falls back non-`/api` routes to `index.html` for React Router SPA navigation. `createApp()` stays decoupled from `.listen()` so Supertest imports and tests the exact production middleware stack directly.
