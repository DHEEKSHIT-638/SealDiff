# Sealdiff Reviewer Guide & Codebase Reference

This guide helps a reviewer run Sealdiff in under a minute, test every browser and CLI workflow step by step, and navigate every module, React component, core function, and Express endpoint in the repository.

---

## 1. Fastest Way to Run Locally (No Local MongoDB Config Needed)

If you want to evaluate the live production-bundled application immediately without creating `.env` or managing a persistent MongoDB service:

```powershell
npm ci
npm run build
node e2e/startTestServer.mjs
```

- Starts an isolated ephemeral `MongoMemoryServer` (honoring `MONGOMS_SYSTEM_BINARY` only when explicitly configured; otherwise using `MongoMemoryServer`'s configured binary) and serves the built React app + Express 5 API on **`http://127.0.0.1:4100`**.
- Everything works identically to production mode; press `Ctrl + C` when finished.

For full local development mode (hot-reloading Vite + Express API against `mongodb://127.0.0.1:27017/sealdiff`), see [README.md §9–10](../README.md#9-installation--environment-variables).

---

## 2. Step-by-Step Browser & CLI Walkthrough

### A. Authentication & Project Creation (`/auth` → `/projects`)
1. Open the app URL (`http://127.0.0.1:4100` or `http://localhost:5173`).
2. Switch to the **Register** tab in `AuthPage.jsx`, enter any name/email/password (minimum 8 chars), and click **Create account**.
   - Backend (`POST /api/v1/auth/register`) hashes the password with `bcryptjs` (cost `12`) and sets an `httpOnly`, `SameSite=Strict` JWT cookie.
   - *(Note: On initial unauthenticated load, `App.jsx` calls `GET /api/v1/auth/me` which returns `401` by spec; once signed in, Console has zero errors.)*
3. On `ProjectsPage.jsx` (`/projects`), create a project (e.g., `Production Billing API`) and click **Open workbench**.

### B. One-Time 256-Bit Project Key (`KeyGatePanel.jsx`)
1. Click **Generate 256-bit project key**.
   - `generateKeyForProject()` in `apps/web/src/lib/keyStore.js` generates 32 random bytes (`sdl1_...`) in tab memory only.
2. Copy/save the `sdl1_...` key if you want to test unlocking or the CLI later, check **"I have saved this key"**, and click **Initialize key verifier**.
   - Sends only `PUT /api/v1/projects/:projectId/key-check` with `{ keyCheck: "<64-hex>" }` (`HMAC-SHA-256(keyBytes, "sealdiff:v1:keycheck\0" + projectId)`).
   - **Test key locking:** Click **Lock project / clear key** → tab memory is wiped (`clearProjectKey()`). Pasting a wrong `sdl1_...` key shows `Wrong project key` locally without touching `/snapshots`; pasting your saved key unlocks locally.

### C. Glass Envelope & HOLD Diagnosis (`GlassEnvelopeModal.jsx`, `EnvironmentMatrix.jsx`, `FindingDrawer.jsx`)
1. Click **Run 3-env sample demo (HOLD)** (or upload [samples/local.env.example](../samples/local.env.example), [samples/staging.env.example](../samples/staging.env.example), and [samples/production.env.example](../samples/production.env.example) individually into `Local`, `Staging`, and `Production`).
2. To inspect the Glass Envelope preview before uploading, click **Preview production.env.example** (or select any `.env` file in a column):
   - **Left pane (`LOCAL ONLY — NEVER SENT`)**: displays parsed key/value pairs and local flags (`empty`, `placeholder`, `localhost`, `whitespace`, `hashCut`).
   - **Right pane (`SEALS & METADATA ONLY`)**: displays the exact JSON body sent to `POST /api/v1/projects/:projectId/environments/:environmentId/snapshots`.
3. Confirm upload. With the `JWT_SECRET` `differ` rule active, **Production** displays **HOLD** with 4 `BLOCK` findings:
   - `API_URL` → `BLOCK: LOCALHOST`
   - `FEATURE_FLAG_AUDIT` → `BLOCK: MISSING`
   - `JWT_SECRET` → `BLOCK: SHARED_SECRET`
   - `WEBHOOK_TOKEN` → `BLOCK: PLACEHOLDER`
4. Click any finding pill (e.g., `BLOCK: LOCALHOST`) to open `FindingDrawer.jsx`, read **What happened / Why it matters / How to fix**, and test:
   - **Fingerprint-bound waiver (P1):** Enter a reason and click **Waive exact finding** → finding turns `WAIVED` and active blocker count drops; click **Revoke waiver** to restore `BLOCK`.
   - **Rule editor (`RuleEditorModal.jsx`):** Click **Add rule** or **Rule** on any variable row to configure `requiredIn` environments and `relation` (`any`, `match`, `differ`).

### D. Snapshot History & PASS Verdict (`SnapshotHistoryModal.jsx`)
1. Click **Preview production-fixed.env.example** → **Confirm & Seal Upload**.
   - Production updates to **PASS** (`0` blockers, `No active findings across uploaded environments.`).
2. Click **Snapshot history** (`SnapshotHistoryModal.jsx`) to view append-only historical uploads for `Production` and compare variable seals against the previous snapshot (`ADDED`, `CHANGED`, `UNCHANGED`, `REMOVED`).

### E. CI Release-Gate Tokens & `sealdiff check` CLI (`CiTokensPanel.jsx`, `apps/cli/src/index.js`)
1. Scroll to **CI Release Gate Tokens**, enter a label (e.g., `github-actions-release-gate`), optionally scope allowed environments, and click **Create CI token**.
   - Plaintext `sdl_tok_...` is shown once (`SHA-256` hash stored in `apiTokens`).
2. Run the CLI locally against your running server:
   ```powershell
   $env:SEALDIFF_URL="http://127.0.0.1:4100"
   $env:SEALDIFF_TOKEN="<paste-sdl_tok_...>"
   $env:SEALDIFF_KEY="<paste-sdl1_...>"

   # Expected exit code 1 (HOLD)
   npx sealdiff check --env production --file ./samples/production.env.example
   $LASTEXITCODE

   # Expected exit code 0 (PASS)
   npx sealdiff check --env production --file ./samples/production-fixed.env.example
   $LASTEXITCODE
   ```
3. Click **Revoke** next to the token in `CiTokensPanel.jsx` and re-run `npx sealdiff check ...` → fails closed with exit code **`2`** (`HTTP_401`).

---

## 3. Codebase Map (Components, Functions, and Endpoints)

### Shared Core (`packages/core/src/index.js`)
| Export | File | Purpose |
|---|---|---|
| `parseEnv()` / `EnvParseError` | `parser/parseEnv.js` | Deterministic dotenv-compatible parser (BOM, CRLF/LF, `export `, quotes, multiline, escapes, duplicate tracking, line-number-only errors) |
| `deriveFlags()`, `isPlaceholderValue()`, `isLocalhostUrlValue()` | `flags/deriveFlags.js` | Computes local boolean flags (`empty`, `placeholder`, `localhost`, `whitespace`, `hashCut`) |
| `generateProjectKey()`, `decodeProjectKey()`, `encodeBase64Url()` | `crypto/projectKey.js` | 256-bit `sdl1_` key generation and canonical decoding |
| `computeKeyCheck()`, `computeSeal()`, `bytesToHex()` | `crypto/hmac.js` | Web Crypto (`crypto.subtle`) HMAC-SHA-256 returning 64-char lowercase hex |
| `computeSealGlyph()` | `crypto/sealGlyph.js` | Deterministic 5×5 visual seal grid + 4-char hex tag |
| `buildSafeSnapshotPayload()` | `schemas/payload.js` | Builds `{ source, entries, duplicates }` and rejects `FORBIDDEN_PAYLOAD_FIELDS` |
| `evaluateRules()`, `isSecretLikeVariable()` | `rules/evaluateRules.js` | Evaluates all 10 finding codes, fingerprints, and waiver matching |
| `computeVerdict()`, `buildEnvironmentMatrix()` | `rules/verdict.js` | Computes per-environment `PASS` / `HOLD` verdicts and matrix rows |

### Frontend Modules (`apps/web/src/`)
| Component / Module | File | Purpose |
|---|---|---|
| `App` / `AppRoutes` | `app/App.jsx` | Session bootstrap (`/auth/me`), React Router routes (`/auth`, `/projects`, `/projects/:projectId`), global `401` handler |
| `AppShell` | `components/AppShell.jsx` | Top header, offline indicator, authenticated user controls, sign-out |
| `AuthPage` | `features/auth/AuthPage.jsx` | Sign-in and registration tabs with privacy boundary diagram |
| `ProjectsPage` | `features/projects/ProjectsPage.jsx` | Owned project listing, creation, and navigation |
| `WorkbenchPage` | `features/projects/WorkbenchPage.jsx` | Main workspace coordinating key gate, sample fixtures, telemetry ribbon, matrix, findings, rules, history, and CI tokens |
| `KeyGatePanel` | `features/projects/KeyGatePanel.jsx` | One-time `sdl1_` generation, `keyCheck` initialization, local unlock/lock |
| `GlassEnvelopeModal` & `prepareGlassEnvelope()` | `features/environments/` | Local `.env` parse + HMAC seal + side-by-side raw vs. outgoing JSON modal |
| `EnvironmentMatrix`, `SealGlyph`, `StatusStamp` | `features/matrix/` & `components/` | Cross-environment comparison table, 5×5 seal glyphs, `PASS`/`HOLD`/`BLOCK`/`WARN`/`WAIVED` badges |
| `FindingDrawer` | `features/matrix/FindingDrawer.jsx` | Remediation guidance + P1 fingerprint-bound waiver creation/revocation |
| `SnapshotHistoryModal` | `features/environments/SnapshotHistoryModal.jsx` | Historical sealed snapshot inspection and seal-diff comparison |
| `RuleEditorModal` | `features/rules/RuleEditorModal.jsx` | Per-variable `requiredIn` and `relation` (`any`/`match`/`differ`) editor |
| `CiTokensPanel` | `features/tokens/CiTokensPanel.jsx` | Create, one-time copy, list, and revoke `gate:check` CI tokens |
| `keyStore.js` & `apiClient.js` | `lib/` | Tab-memory-only `Map` for `sdl1_` keys; same-origin `fetch` client (`credentials: 'same-origin'`) |

### Express 5 REST API (`apps/api/src/`)
| Route Group | File | Endpoints |
|---|---|---|
| Health | `routes/health.js` | `GET /health`, `GET /api/v1/health` |
| Auth | `routes/auth.js` | `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me` |
| Projects & Environments | `routes/projects.js` | `GET/POST /api/v1/projects`, `GET/PATCH /api/v1/projects/:projectId`, `PUT /api/v1/projects/:projectId/key-check`, `POST/PATCH/DELETE /api/v1/projects/:projectId/environments...` |
| Snapshots, Matrix, Rules | `routes/projects.js` | `POST /api/v1/projects/:projectId/environments/:environmentId/snapshots`, `GET /api/v1/projects/:projectId/snapshots`, `GET /api/v1/projects/:projectId/matrix`, `PUT/DELETE /api/v1/projects/:projectId/rules/:variableName` |
| CI Tokens & Waivers | `routes/projects.js` | `GET/POST /api/v1/projects/:projectId/tokens`, `DELETE /api/v1/projects/:projectId/tokens/:tokenId`, `GET/POST /api/v1/projects/:projectId/waivers`, `DELETE /api/v1/projects/:projectId/waivers/:waiverId` |
| Release Gate (P0-B) | `routes/gate.js` | `GET /api/v1/gate/context`, `POST /api/v1/gate/check` (`Authorization: Bearer <sdl_tok_...>`) |
