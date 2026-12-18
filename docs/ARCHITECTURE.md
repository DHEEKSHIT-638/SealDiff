# Sealdiff System Architecture

Sealdiff is a modular MERN monorepo organized with npm workspaces and JavaScript ES modules.

## 1. Workspace Packages & Dependency Boundaries

| Package | Location | Responsibility | Forbidden Dependencies |
|---|---|---|---|
| `@sealdiff/core` | `packages/core` | Pure deterministic `.env` parser, local flag derivation, `sdl1_` project-key codec, Web Crypto HMAC-SHA-256 (`keyCheck` and `seal`), 5×5 `SealGlyph`, safe payload builder, deterministic rule engine & verdict calculation | Express, Mongoose, React, Zod, filesystem APIs |
| `@sealdiff/api` | `apps/api` | Importable Express 5 application, Zod strict validation, `bcryptjs` auth, `httpOnly`/`SameSite=Strict` JWT cookies, `Origin` check, Mongoose persistence, latest-snapshot aggregation, CI token auth, release-gate endpoints, static serving of `apps/web/dist` in production | React/Vite runtime modules; never imports `decodeProjectKey`, `computeKeyCheck`, or `computeSeal` |
| `@sealdiff/web` | `apps/web` | React 19 + Vite 8 + React Router 8 + TanStack Query workbench; tab-memory-only key management; Glass Envelope local preview; matrix, Finding Drawer, Rule Editor, CI Token settings | Express, Mongoose, remote fonts/scripts/analytics |
| `@sealdiff/cli` | `apps/cli` | Node CLI (`sealdiff check`) reading candidate `.env` locally, verifying `keyCheck` locally, sealing via `@sealdiff/core`, calling `/api/v1/gate/context` & `/api/v1/gate/check`, returning exit codes `0` / `1` / `2` | Express, React, Mongoose |

## 2. Data-Flow Diagram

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

## 3. Layering inside `apps/api`

- `src/config/env.js`: Fail-fast Zod validation of runtime configuration without logging secrets.
- `src/middleware/`: `requestId` (opaque request ID + metadata-only request logging), `auth` (`httpOnly` `SameSite=Strict` JWT cookie), `originCheck`, `rateLimit`, `gateAuth` (`Bearer` SHA-256 CI token authentication), and `errorHandler` (canonical `{ error: { code, message, details, requestId } }` JSON envelope).
- `src/validators/`: Strict Zod `.strict()` schemas + recursive `assertNoForbiddenOrOperatorKeys()` rejecting `value`, `raw`, `secret`, `contents`, `content`, `file`, `fileName`, `path`, `fileContent`, `projectKey`, and `$`-prefixed MongoDB operator keys.
- `src/services/`: Business logic (`authService`, `projectService`, `snapshotService`, `ruleService`, `tokenService`, `gateService`).
- `src/models/`: Six Mongoose schemas, explicit index definitions, and `activeDemoFilter()`.
- `src/app.js` & `src/server.js`: `createApp()` returns an importable Express instance without binding a port so Supertest can test it directly; `server.js` connects to MongoDB and starts listening.
