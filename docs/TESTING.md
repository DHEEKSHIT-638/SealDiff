# Sealdiff Testing Strategy & Verification

Sealdiff verifies its privacy boundary, cryptographic parity, rule engine, MongoDB schema/indexes, REST API, CLI release gate, and browser UI across five test layers totaling **20 Vitest test files (57 tests)** plus **1 Playwright end-to-end privacy canary**.

## 1. Test Layers & What Each Proves

1. **Shared Core (`packages/core/tests/` — 6 files, 23 tests)**
   - `crypto.test.js`: `sdl1_` key generation/decoding, malformed/non-canonical rejection, Web Crypto (`crypto.subtle`) vs. `node:crypto` `createHmac` byte-for-byte known-answer parity, project/variable domain separation, and 5×5 `SealGlyph`.
   - `parser.test.js`: Differential test against `dotenv@18.0.10` (`dotenv.parse`) across BOM, CRLF/LF, `export `, single/double/backtick quotes, multiline quoted values, escapes, inline comments, duplicates, size/line/variable limits, and line-number-only errors (asserting secrets never appear in error messages).
   - `flags.test.js`: `empty`, conservative `placeholder`, hostname-strict `localhost`, `whitespace`, and `hashCut` detection.
   - `rules.test.js`: Full 10-code finding coverage (`MISSING`, `EMPTY`, `PLACEHOLDER`, `LOCALHOST`, `SHARED_SECRET`, `MISMATCH`, `MUST_DIFFER`, `HASH_CUT`, `DUPLICATE_KEY`, `WHITESPACE`), protected vs. unprotected severities, deterministic sorting, fail-closed `computeVerdict`, waiver fingerprint invalidation, and `samples/*.env.example` `HOLD` / `PASS` matrix verification.
   - `payload.test.js`: Strict payload builder rejecting all 10 forbidden fields and malformed entries.
   - `smoke.test.js`: Core package export and initialization smoke check.

2. **API & MongoDB (`apps/api/tests/` — 7 files, 19 tests)**
   - `health.test.js`: Importable `createApp()`, `/health` & `/api/v1/health`, canonical `404` error envelope, malformed JSON `400`, >100kb `413`, Helmet CSP headers, `loadEnv()` validation, and production `bcryptCost >= 12` enforcement.
   - `authService.test.js`: Verifies missing-account `DUMMY_PASSWORD_HASH` uses a valid cost-12 bcrypt hash, rejects incorrect passwords, and returns generic `INVALID_CREDENTIALS`.
   - `mongo.test.js`: All 6 Mongoose models/collections, `createIndexes()` & `listIndexes()` verification (unique, compound, TTL `expireAfterSeconds: 0`), `demoExpiresAt` filtering, and deterministic latest-snapshot aggregation with equal-timestamp `_id` tie-breaking.
   - `ruleService.test.js`: Verifies `deleteRule()` deletes normal and active demo rules while leaving expired demo rules untouched via `activeDemoFilter()`.
   - `api.p0a.test.js`: Registration/login/logout/`/auth/me`, generic `401`, auth rate limit (`429`), `Origin` check (`403`), cross-owner `404` isolation, one-time `key-check` (`409` on second call), environment CRUD/limits, strict `400` rejection of forbidden raw/key fields and `$` operators, append-only snapshots, and fixture matrix.
   - `api.p0b.test.js`: CI token creation (one-time plaintext, `SHA-256` hash stored, hash/plaintext omitted on list), cross-user `404`, gate token denied on `/projects` (`401`), `/gate/context`, `/gate/check` `HOLD`/`PASS`, non-persistence of candidate snapshots, `403` outside allowed environments, `400` on forbidden fields, and revocation (`401`).
   - `api.p1.test.js`: P1 fingerprint-bound waivers, auto-lapse on seal change, snapshot history listing, and environment delete guards for active waivers/CI tokens.

3. **Browser Workbench (`apps/web/tests/` — 6 files, 12 tests)**
   - `keyStore.test.js`: Memory-only key lifecycle and zero writes to `localStorage`, `sessionStorage`, or `document.cookie`.
   - `glassEnvelope.test.jsx`: Local-only value display vs. safe outgoing JSON preview and upload payload verification; line-number-only parse error display.
   - `workbench.test.jsx`: `PASS`, `HOLD`, `No file yet`, `SealGlyph`, `FindingDrawer`, and `RuleEditorModal`.
   - `tokens.test.jsx`: CI token creation, one-time reveal, and revocation.
   - `p1.test.jsx`: P1 waiver creation/revocation in `FindingDrawer` and `SnapshotHistoryModal` seal-diff rows.
   - `app.test.jsx`: Unauthenticated redirect and authenticated project list.

4. **CLI (`apps/cli/tests/cli.test.js` — 1 file, 3 tests)**
   - Refuses `--key`/`--token` CLI flags (`exit 2`).
   - Tests against live Express + `MongoMemoryServer`: bad fixture (`exit 1`), fixed fixture via real spawned child process (`exit 0`), wrong key (`exit 2`, zero `/gate/check` requests), revoked token (`exit 2`), network failure (`exit 2`), zero secrets in stdout/stderr/HTTP bodies, and zero candidate snapshot persistence.

5. **Playwright Privacy Canary (`e2e/privacy-canary.spec.js` — 1 E2E spec)**
   - Runs a complete browser user journey against production Express serving `apps/web/dist` (`e2e/startTestServer.mjs`).
   - Asserts zero canary secrets or `sdl1_` key in every captured HTTP request URL/header/body, zero key persistence in `localStorage`/`sessionStorage`/`IndexedDB`/cookies, same-origin requests only, CSP without `'unsafe-eval'`, strict `400` on malicious `value`/`projectKey` payloads, P1 waiver/history flows, and CI token create/revoke UI.
   - Verified failing under a controlled leak probe mutation before reverting and re-running green.

## 2. Commands & MongoDB Version Note

```powershell
# Lint, unit/integration suite, core coverage, production build, index init, and E2E canary
npm run lint
npm test
npx vitest run --project core --coverage --coverage.include="packages/core/src/**/*.js"
npm run build
npm run db:indexes
npm run test:e2e
```

- **CI environment**: [../.github/workflows/ci.yml](../.github/workflows/ci.yml) pins `MONGOMS_VERSION: '8.3.16'` and caches `~/.cache/mongodb-binaries` so `MongoMemoryServer` runs against MongoDB `8.3.16`.
- **Local MongoDB binary**: Both `apps/api/tests/helpers/db.js` and `e2e/startTestServer.mjs` use `MongoMemoryServer`'s configured binary by default unless `MONGOMS_SYSTEM_BINARY` is explicitly set. If you already have MongoDB Community Server installed locally (e.g., `9.0.9`) and want to run `npm test` or `npm run test:e2e` without downloading `8.3.16`, set:
  ```powershell
  $env:MONGOMS_SYSTEM_BINARY="C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe"
  npm test
  npm run test:e2e
  ```
