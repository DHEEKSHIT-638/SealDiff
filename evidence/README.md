# Sealdiff Evidence Directory

Structured visual evidence for Sealdiff's product workflows, privacy invariants, testing and CI runs, and CodeZero engineering missions.

## Directory Index

### `01-product/`
| File | Description |
|---|---|
| `01-application-dashboard.png` | Projects dashboard after authentication and project creation (`Production Billing API`). |
| `02-environment-matrix.png` | Three-environment comparison matrix (`local`, `staging`, `production`) showing deterministic seal comparison and findings. |
| `03-glass-envelope.png` | Glass Envelope modal comparing raw local `.env` values (`LOCAL ONLY — NEVER SENT`) side-by-side with the outgoing safe JSON payload. |
| `04-privacy-network-payload.png` | Chrome DevTools **Network** Payload tab for `POST /api/v1/projects/:projectId/environments/:environmentId/snapshots` transmitting only `{ source, entries: [{ name, seal, flags }], duplicates }`. |
| `05-privacy-browser-storage.png` | Chrome DevTools **Application** tab on `http://127.0.0.1:4100` showing empty `Local storage` (and `Session storage` / `IndexedDB` / `Cookies` sections) while the project key is unlocked in tab memory only. |
| `06-release-gate-hold.png` | Workbench in `HOLD` state with active blockers and `FindingDrawer` remediation details. |
| `07-release-gate-pass.png` | Workbench in `PASS` state (`0` blockers, `No active findings across uploaded environments.`) after uploading `production-fixed.env.example`. |
| `08-ci-tokens-history.png` | CI Release Gate Tokens panel showing one-time `sdl_tok_...` plaintext reveal alongside the comparison matrix. |

### `02-testing-and-ci/`
| File | Description |
|---|---|
| `09-local-test-suite.png` | Local terminal output for `npm test` (`20` test files passed, `57` tests passed). |
| `10-lint-build.png` | Local terminal output for `npm run lint` and `npm run build`. |
| `11-privacy-e2e.png` | Local terminal output for `npm run test:e2e` (Playwright privacy canary pass). |
| `12-github-actions-success.png` | GitHub Actions workflow run `#6` (`bc89aac`) summary showing `Success` in `1m 0s`. |
| `13-mongodb-ci-cache.png` | GitHub Actions `verify` job steps from run `#6` showing `Cache MongoDB 8.3.16 binary` restored and `Pre-download MongoDB 8.3.16 binary` skipped. |

### `03-development-process/`
| File | Description |
|---|---|
| `14-mission-1-architecture.png` | VS Code / CodeZero session screenshot for Mission 1 (`s1797509361383232` — Architecture and requirements review). |
| `15-mission-2-upload-flow.png` | VS Code / CodeZero session screenshot for Mission 2 (`s1797585439046582` — Upload and API flow tracing). |
| `16-mission-3-rule-engine.png` | VS Code / CodeZero session screenshot for Mission 3 (`s1797586908798814` — Rule engine and release gate review). |
| `17-mission-4-security-review.png` | VS Code / CodeZero session screenshot for Mission 4 (`s1797587706435943` — Security review). |
| `18-mission-5-final-validation.png` | VS Code / CodeZero session screenshot for Mission 5 (`s1797589068685735` — Debugging and refactoring). |
