# Code0 Development Activity Log

This document records genuine development activities performed using Frigga CodeZero alongside Antigravity (the primary implementation agent across Phases 0–6). Only activities verified in local CodeZero sessions (`.code0/tasks/` and CodeZero session logs) and repository commits are logged here.

## Mission 1 — Architecture and requirements review

- **Date:** 2026-12-17 (17:39–20:06 IST)
- **Mode:** Planned (`s1797509361383232`, work item `6b23ead47db42e8b273a7140`)
- **AI provider/model:** OpenRouter (`openrouter/free`)
- **Prompt:** Section 18.1 prompt from `docs/PLAN.md` requesting a Planned-mode analysis of privacy invariants and threat model, the six MongoDB collections/aggregation/indexes/TTL rules, package boundaries, P0-A → mandatory P0-B phase order, ambiguities/risks, verification tests, and the CodeZero vs. Antigravity work split; followed by two owner review turns correcting factual discrepancies before final plan approval.
- **Code0 contribution:** Produced the initial architecture analysis and drafted the formal implementation plan (`~/.code0/plans/sealdiff-implementation-plan.md`), organizing the 15-section architecture, Mongoose schema/index design, canonical API routes, P0-A/P0-B dependency order, 72-hour schedule, and 25 measurable acceptance criteria.
- **Independent verification:** Compared Code0's initial report and plan revisions directly against `docs/PLAN.md`; verified `Test-Path docs/PLAN.md`, `Test-Path docs/IMPLEMENTATION_PLAN.md`, `git diff --check`, and `git status --short`; finalized and committed `docs/IMPLEMENTATION_PLAN.md` as a human-reviewed commit (`533ea0a`).
- **Accepted/rejected suggestions:**
  - *Rejected* Code0's initial false claim that Node.js 26 did not exist, its `ciTokens` collection name (corrected to `apiTokens`), a separate `environments` collection (corrected to embedded inside `projects`), TTL on `snapshots.createdAt` (corrected to demo-only `demoExpiresAt` with `expireAfterSeconds: 0`), truncated 16-byte Base64URL HMAC (corrected to full 64-char lowercase hex), `{ projectId: 1, name: 1 }` project index (corrected to `{ ownerId: 1, name: 1 }`), and treating `HASH_CUT`, duplicate-key behavior, and `gate:check` scope as open ambiguities.
  - *Accepted* the 15-section plan layout, canonical project-scoped snapshot routes, explicit `ownerId` filtering across queries/aggregations, and mandatory P0-A → P0-B sequencing after corrections.
- **Evidence screenshot:** [14-mission-1-architecture.png](../evidence/03-development-process/14-mission-1-architecture.png) (recorded in CodeZero session `s1797509361383232` and `.code0/tasks/6b23ead47db42e8b273a7140.md`).
- **Commit hash:** `533ea0a5ed86a9d975676e356219bd399b6e3aeb` (human-committed finalized `docs/IMPLEMENTATION_PLAN.md`; no CodeZero Git-panel co-author trailer applied).

## Mission 2 — Upload and API flow tracing

- **Date:** 2026-12-18 (14:47–15:18 IST)
- **Mode:** Review-only (`s1797585439046582`, `default` permission mode)
- **AI provider/model:** OpenRouter (`openrouter/free`)
- **Prompt:** `# Code0 Mission 2 — Sealdiff Upload and API Flow Tracing` — trace the 10-stage browser upload flow (`WorkbenchPage.jsx` → `GlassEnvelopeModal.jsx` → `@sealdiff/core` → `apiClient.js`), verify `sdl1_` key handling and `sealdiff:v1:keycheck\0` / `sealdiff:v1:value\0` 64-char hex HMACs, compare Glass Envelope JSON preview with the outgoing request, trace Express 100KB limits, Zod `.strict()` + recursive `$`/forbidden-field validation, ownership enforcement, MongoDB `Snapshot` persistence/immutability, and inspect existing tests without committing or inventing test results.
- **Code0 contribution:** Traced every browser stage (`WorkbenchPage.jsx`, `GlassEnvelopeModal.jsx`, `keyStore.js`, `apiClient.js`, `parseEnv.js`, `deriveFlags.js`, `hmac.js`, `payload.js`), Express validation (`app.js`, `common.js`, `snapshot.js`, `snapshotService.js`, `projects.js`), and `Snapshot` persistence/latest-snapshot aggregation; listed potential verification items (`L1`–`L6`, `F1`–`F12`) while explicitly stating that tests were inspected only and not executed in that turn.
- **Independent verification:** Inspected the cited source files and test suites (`keyStore.test.js`, `glassEnvelope.test.jsx`, `api.p0a.test.js`, `health.test.js`, `payload.test.js`, `e2e/privacy-canary.spec.js`), ran `npm test` and `npm run test:e2e`, and verified via browser DevTools Network/Application tabs that raw `.env` values and `sdl1_` keys never leave browser memory. Confirmed temporary scratch files created during Code0's turn (`MISSION_REPORT.md`, `SEALDIFF_UPLOAD_FLOW.md`) were removed leaving a clean working tree (`git status --short`).
- **Accepted/rejected suggestions:**
  - *Accepted* the recommendation to execute the full Vitest + Playwright privacy canary suites and confirm error/request-body redaction.
  - *Rejected* `F1`/`L2` (speculation that `errorHandler.js` might serialize request bodies) and `F8` (claim that `privacy-canary.spec.js` lacked direct forbidden-field API tests) after inspection confirmed `errorHandler.js` omits request bodies and `privacy-canary.spec.js` + `api.p0a.test.js` already assert HTTP `400` on direct `value`, `projectKey`, and `$where` payloads; also rejected classifying the 100KB body cap (`F2`) and 30-day demo TTL (`F3`) as P0 defects because both are intentional specification controls.
- **Evidence screenshot:** [15-mission-2-upload-flow.png](../evidence/03-development-process/15-mission-2-upload-flow.png) (recorded in CodeZero session `s1797585439046582`).
- **Commit hash:** Review-only against `0c717a956c0c45da1486f095d8d30f1f2aae64ca` / `74acc1eddb010571500b286a4c7a6c4ee69e0853` (no repository files modified).

## Mission 3 — Rule engine and release gate review

- **Date:** 2026-12-18 (15:11–15:22 IST)
- **Mode:** Review-only (`s1797586908798814`, `default` permission mode)
- **AI provider/model:** OpenRouter (`openrouter/free`)
- **Prompt:** `# Code0 Mission 3 — Sealdiff Rule Engine and Release Gate Review` — verify all 10 finding codes, default/custom rules, protected vs. non-protected verdict calculation, waiver fingerprint invalidation, `GET /api/v1/gate/context`, `POST /api/v1/gate/check` in-memory candidate overlay, CLI `sealdiff check` exit codes (`0`/`1`/`2`), and execute local tests where supported.
- **Code0 contribution:** Audited `evaluateRules.js`, `verdict.js`, `ruleService.js`, `gateService.js`, `gateAuth.js`, `tokenService.js`, and `apps/cli/src/index.js`; confirmed all 10 finding codes, waiver fingerprinting, and fail-closed exit codes; identified **P1 #1** (`deleteRule()` in `apps/api/src/services/ruleService.js` omitted `activeDemoFilter()`, unlike `upsertRule()` and the rest of the codebase); executed `npx vitest run packages/core` (6 files, 23/23 passed), `api.p0b.test.js` (1/1 passed), and `cli.test.js` (3/3 passed), while honestly reporting that `mongo.test.js` could not run due to a MongoDB `8.3.16` vs. local `9.0.9` binary mismatch.
- **Independent verification:** Confirmed the missing `activeDemoFilter()` in `apps/api/src/services/ruleService.js` (`deleteRule()`); fixed it and added a Mongo-backed regression test in `apps/api/tests/ruleService.test.js` (committed in `2c175e0`).
- **Accepted/rejected suggestions:**
  - *Accepted* P1 #1 (`activeDemoFilter()` in `deleteRule()`) and aligning test execution explicitly with MongoDB `8.3.16`.
  - *Rejected* P2 #4 (matrix cell `findings` including waived items while counts exclude them) and P2 #7 (`MISMATCH` combined-seals fingerprint) as changes because both reflect deliberate UI/waiver semantics.
- **Evidence screenshot:** [16-mission-3-rule-engine.png](../evidence/03-development-process/16-mission-3-rule-engine.png) (recorded in CodeZero session `s1797586908798814`).
- **Commit hash:** Review-only against `74acc1eddb010571500b286a4c7a6c4ee69e0853`; accepted `deleteRule()` fix committed in `2c175e094da2b828bed629d0131f7f991d16beeb`.

## Mission 4 — Security review

- **Date:** 2026-12-18 (15:25–15:44 IST)
- **Mode:** Review-only (`s1797587706435943`, `default` on Turn 0 -> `on-request` on Turn 1)
- **AI provider/model:** Started on OpenRouter (`openrouter/free`, hit quota on Turn 0); switched on Turn 1 to OpenAI Codex (`gpt-6-luna`, ChatGPT Go)
- **Prompt:** `# Code0 Mission 4 — Sealdiff Independent Security Review` — audit authentication/session security, `DUMMY_PASSWORD_HASH` cost-10 vs. cost-12 timing behavior, CSRF/Origin validation, browser CSP/XSS, MongoDB/input validation, key/token lifecycle, deployment configuration, and threat model in one report-only pass.
- **Code0 contribution:** Confirmed **Moderate issue** in `apps/api/src/services/authService.js`: `DUMMY_PASSWORD_HASH` used bcrypt cost 10 while normal registrations default to cost 12, creating a measurable login timing signal between missing and existing accounts; also flagged that `createApp()` accepted a configurable `bcryptCost` without enforcing a production minimum of 12; verified `DUMMY_PASSWORD_HASH` format (`$2b$10$...`, 60 chars) via PowerShell without running tests; separated documented limitations (`409 EMAIL_IN_USE` on registration, stateless 24h JWT logout window, single-process IP rate limit, proxy-trust topology, JWT secret length vs. entropy) from confirmed defects.
- **Independent verification:** Inspected `apps/api/src/services/authService.js`, `apps/api/src/app.js`, and `e2e/startTestServer.mjs`; confirmed the cost-10 dummy hash and unchecked `bcryptCost` option; remediated both in Mission 5 / commit `2c175e0` with unit tests in `apps/api/tests/authService.test.js` and `apps/api/tests/health.test.js`.
- **Accepted/rejected suggestions:**
  - *Accepted* raising `DUMMY_PASSWORD_HASH` to bcrypt cost 12 and enforcing `bcryptCost >= 12` when `nodeEnv === 'production'` in `createApp()`.
  - *Declined* architectural redesigns for documented limitations (`409 EMAIL_IN_USE` on registration, stateless JWT revocation blocklist, Redis-backed distributed rate limiting) to avoid out-of-scope infrastructure creep.
- **Evidence screenshot:** [17-mission-4-security-review.png](../evidence/03-development-process/17-mission-4-security-review.png) (recorded in CodeZero session `s1797587706435943`).
- **Commit hash:** Review-only against `74acc1eddb010571500b286a4c7a6c4ee69e0853`; accepted security fixes committed in `2c175e094da2b828bed629d0131f7f991d16beeb`.

## Mission 5 — Debugging and refactoring

- **Date:** 2026-12-18 (15:47–16:58 IST)
- **Mode:** Plan & Execute (`s1797589068685735`, `on-request` approval mode, work item `6b2508841b66acaa64cda73e`)
- **AI provider/model:** OpenAI Codex (`gpt-6-luna`, ChatGPT Go)
- **Prompt:** `# Mission 5 — Final Debugging, Targeted Fixes and Validation` — repair `package-lock.json` missing `@playwright/test@1.66.1`, `playwright@1.66.1`, `playwright-core@1.66.1`, and `mongodb-memory-server@12.0.0` for `npm ci`; align `DUMMY_PASSWORD_HASH` to cost 12 and enforce production `bcryptCost >= 12` with regression tests; add `activeDemoFilter()` to `ruleService.deleteRule()` with a Mongo-backed regression test; keep MongoMemoryServer version honest at `8.3.16`; execute full validation and report exact outputs.
- **Code0 contribution:** Authored `~/.code0/plans/sealdiff-mission-5-final-debugging.md` (work item `6b2508841b66acaa64cda73e`), ran `npm.cmd install --package-lock-only --ignore-scripts --no-audit --no-fund` and `npm.cmd ci` (381 packages installed after initial Windows `EBUSY`/`EPERM` lock/cache retries), updated `DUMMY_PASSWORD_HASH` to cost 12 in `apps/api/src/services/authService.js`, added `apps/api/tests/authService.test.js`, and accurately reported that `npm.cmd test -- --project api` failed inside CodeZero's sandboxed shell (loopback `EACCES` and MongoDB hook timeouts across 5 files, 10 skipped tests), leaving the third plan task (`Filter expired demo rule deletion`) uncompleted inside CodeZero.
- **Independent verification:** Completed the remaining approved Mission 5 changes outside CodeZero (`apps/api/src/app.js` production `bcryptCost >= 12` guard, `apps/api/src/services/ruleService.js` `activeDemoFilter()` in `deleteRule()`, `apps/api/tests/helpers/db.js` explicit `MONGOMS_SYSTEM_BINARY`-only override, `e2e/startTestServer.mjs` removal of `bcryptCost: 4`, `apps/api/tests/health.test.js`, `apps/api/tests/ruleService.test.js`, and `.github/workflows/ci.yml` MongoDB `8.3.16` caching), committed in `2c175e0` and `e6b01dd`, verified locally across **20 test files and 57 tests**, and verified passing on GitHub Actions with MongoDB `8.3.16` configured.
- **Accepted/rejected suggestions:**
  - *Accepted* the Mission 5 plan, lockfile regeneration, cost-12 `DUMMY_PASSWORD_HASH` + `authService.test.js`, and completed the remaining `createApp()`, `deleteRule()`, `db.js`, and CI workflow fixes locally with full test verification.
  - *Rejected* none of the technical recommendations; documented CodeZero's sandboxed `EACCES`/Mongo timeout interruption honestly rather than marking Task 3 complete inside CodeZero.
- **Evidence screenshot:** [18-mission-5-final-validation.png](../evidence/03-development-process/18-mission-5-final-validation.png) (recorded in CodeZero session `s1797589068685735` and `.code0/tasks/6b2508841b66acaa64cda73e.md`).
- **Commit hash:** `2c175e094da2b828bed629d0131f7f991d16beeb` (Mission 5 fixes + CI MongoDB `8.3.16` config; human-committed without CodeZero Git-panel trailer) and `e6b01ddde808e89e63d81826d61a01474c8d6c09` (CI workflow env cache path fix).
