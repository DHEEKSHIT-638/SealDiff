---
title: "SEALDIFF — Definitive Engineering Specification & Build Plan"
subtitle: "Privacy-first environment configuration comparison and release gating"
author: "Frigga Cloud Labs MERN Technical Assessment"
date: "17 December 2026"
---

**Product promise:** Find the configuration difference that could break production, without sending anyone your secrets.

**Assessment:** Frigga Cloud Labs · MERN technical assignment  
**Required stack:** MongoDB · Express.js · React.js · Node.js  
**Budget constraint:** ₹0 — use only free plans, free software and local fallbacks.  
**Delivery target:** Working core product by hour 60–66 of the 72-hour window; preserve the remaining time as a buffer.

> **This document supersedes the earlier Sealdiff Build Plan where the two differ.** It preserves the original concept and strongest ideas, while tightening the threat model, implementation order, API contracts, acceptance criteria and free-only rules. It is the source of truth for Code0, Antigravity and the human project owner.

> **Engineering review update:** This revision uses `bcryptjs` to avoid native password-hashing binaries, adds a mandatory live npm compatibility preflight, elevates MongoDB schema/index/aggregation/TTL details into README acceptance criteria, and requires an Hour-1 CodeZero smoke test with verified Git-panel attribution. It does not assume that CodeZero includes a free AI model quota. This revision also makes the P0-B release-gate API and CLI mandatory, cuts waivers/history before gate work, and assigns bulk implementation to Antigravity while reserving exactly five CodeZero agent prompts for logged missions.

---

# 1. Executive decision

Sealdiff is a MERN application for comparing `.env` configuration across Local, Staging and Production environments. Configuration values are parsed and transformed into project-scoped HMAC-SHA-256 fingerprints in the browser or local CLI. The server stores only variable names, fixed-length fingerprints, limited boolean findings metadata, rules and audit metadata — never raw configuration values or the project key.

The user sees an environment matrix with clear findings and a **PASS / HOLD** release verdict. A small CLI uses the same shared core logic to evaluate a candidate environment in CI.

### Why this product is worth building

- It solves a recognisable DevOps problem: configuration drift that causes production failures.
- Its differentiator is demonstrable: a reviewer can inspect browser network traffic and see that sample values and the project key are not transmitted.
- It requires real full-stack engineering: parsing, cryptographic primitives, MongoDB data modelling, ownership checks, a deterministic rule engine, a REST API, a React workbench, a CLI and automated tests.
- It is achievable without integrating with AWS, Kubernetes, a secrets manager or a paid API.
- It creates strong interview topics: HMAC versus plain hashing, key handling, privacy claims, fail-closed release gates, parser edge cases and threat-model limitations.

### Positioning and honesty

Sealdiff does not claim to invent `.env` comparison. Existing tools can compare configuration, and secret managers can store or synchronise secrets. Sealdiff's specific angle is a visual team view, project-scoped equality fingerprints, explicit privacy boundaries and a release gate — with raw values remaining on the user's machine.

Do not claim that Sealdiff is a vault, a complete secret manager, a guarantee against compromised client code, or a substitute for production secrets management.

---

# 2. Product scope and prioritisation

## 2.1 Primary user journey

1. A developer registers or signs in.
2. The developer creates a project. Sealdiff creates a project ID.
3. The browser generates a fresh 256-bit project key, derives a key-check value and sends only that verifier to the backend for one-time initialisation.
4. The key is shown once. The user must save it somewhere they control. It stays in tab memory and is not persisted by the application.
5. The project starts with `local`, `staging` and `production` environments. Production is protected by default.
6. The user selects or drops an `.env` file into an environment column.
7. The browser parses the file locally, derives HMAC seals and safe boolean flags, then shows a **Glass Envelope** preview of the exact payload that will be sent.
8. The user confirms. The browser sends names, seals and limited flags — not values, file contents, the project key or the original file name.
9. The API stores an immutable snapshot and computes a matrix using the latest snapshot for each uploaded environment.
10. The matrix explains missing variables, placeholders, localhost URLs, shared secrets, mismatches, duplicate keys and other findings.
11. A protected target environment receives `HOLD` if it has any unwaived blocking finding or no snapshot. Otherwise it receives `PASS`.
12. A CI token can be created. The CLI reads a candidate `.env` file locally, verifies the project key locally, seals it and asks the API for a gate decision. The CLI exits with a documented status code.

## 2.2 Delivery tiers

The project is divided into **two mandatory milestones (P0-A and P0-B)** and one optional tier. P0-B is not a stretch goal: the release gate and `sealdiff check` CLI are required for a complete submission. Do not start optional work until every P0-A and P0-B acceptance criterion is green.

### P0-A — Product and privacy foundation (must ship)

- MERN application with one Express service serving the built React application in production.
- Registration, login, logout and current-session retrieval.
- Project creation and ownership enforcement.
- Three default environments: Local, Staging and Production; Production protected by default.
- One-time project-key setup and key verification flow.
- Local `.env` parsing and HMAC sealing in browser memory.
- Glass Envelope exact-payload preview.
- Immutable snapshots containing names, seals and allowed flags only.
- Environment matrix and deterministic rule engine.
- Per-variable `any`, `match` and `differ` rules.
- Strict server validation rejecting value-like or key-like request fields.
- Core unit tests, API integration tests and the end-to-end canary privacy test.
- README, threat model, known limitations, Code0 activity log and local setup.

### P0-B — Signature release gate and CLI (MUST SHIP after P0-A is green)

- CI token creation, one-time display, hashing at rest and revocation.
- Gate context endpoint.
- Gate evaluation endpoint that overlays the candidate on the latest snapshots and evaluates the target environment.
- Shared browser/Node core package so browser and CLI use identical parsing, sealing and flag logic.
- CLI command `sealdiff check`.
- Exit codes: `0 = PASS`, `1 = HOLD`, `2 = could not safely evaluate`.
- CI example that treats every non-zero result as a failed job.

P0-B is a **mandatory product milestone**, not an optional enhancement. The release-gate API and `sealdiff check` command are central to Sealdiff's identity and must be completed before submission. Protect the P0-A privacy foundation, then reserve the scheduled P0-B block for the gate and CLI. If time becomes tight, cut P1 features and visual polish first; do not silently demote the gate/CLI to optional scope. If the gate/CLI remains incomplete at the deadline, label the submission as incomplete and describe the exact remaining work honestly.

### P1 — Enhancements only after P0-A and P0-B are complete

1. Self-lapsing waivers tied to the exact finding state / fingerprint.
2. Snapshot history screen and visual change comparison.
3. One-click demo onboarding using fake sample fixtures through the same browser flow.
4. Advanced/reusable GitHub Actions wrapper and extra CLI conveniences beyond the required workflow example.
5. Upload animation and minor motion polish.

**Cut waivers and snapshot-history UI first** if time is short. Keep the underlying snapshots append-only in MongoDB because the P0 matrix and release gate depend on the latest snapshot per environment; only the separate history screen is optional.

### Explicitly out of scope

- Storing, encrypting, synchronising or retrieving raw secret values.
- Cloud provider integrations, Vault/Doppler/Infisical integrations or deployment execution.
- Team invitations, complex organisation roles and multi-tenant administration beyond project ownership.
- Email-based password reset or email delivery.
- Server-side file uploads, raw file storage or raw configuration logging.
- Mobile-first product design (the interface must still be responsive and usable on a phone).
- Key recovery or key rotation UI in the first release.
- AI-generated security decisions or external LLM API calls inside the product.
- Paid hosting, paid model calls, usage-based services or subscription-only libraries.

---

# 3. Product requirements and user experience

## 3.1 Required screens

1. **Sign in / Register** — clear forms, validation, useful errors.
2. **Project list** — projects owned by the signed-in user; create a project.
3. **Key setup / Unlock** — one-time key display on creation; later key re-entry; explicit locked/unlocked state. Never offer key recovery.
4. **Project workbench** — environment matrix, verdict stamps, latest snapshot state and findings.
5. **Glass Envelope** — local file preview on one side and the exact safe JSON request payload on the other.
6. **Finding drawer** — rule code, severity, variable name, explanation, why it matters and practical remediation.
7. **Rule editor** — required environments and relationship rule (`any`, `match`, `differ`).
8. **CI token settings** — create, one-time display and revoke token; show last-used metadata but never display the token again.
9. **Not found / offline / server waking / session expired / parse error states**.

Snapshot history and waivers are P1.

## 3.2 Interface direction

**Visual concept:** the inside of a security envelope. Use a clean, paper-like workspace, a restrained blue seal pattern and precise status labels. Avoid the generic purple-gradient / dark-card AI dashboard aesthetic.

- Surface: white and very light blue-grey.
- Main ink: near-black navy.
- Brand/action: deep blue.
- PASS: green; WARN: amber; BLOCK/HOLD: red.
- Typography: a highly legible open font bundled locally, or system fonts. Variable names use a monospace face.
- Use Lucide icons if needed; do not use emoji as interface icons.
- One compact primary matrix, not a grid of meaningless stat cards.
- Every state is conveyed by text and/or symbol as well as colour.
- Keyboard focus is visible; drop-zone also has a standard file picker.
- Table is semantic HTML with accessible row and column headings.
- Touch targets are at least 44px where practical.
- Honour `prefers-reduced-motion`.
- No remote fonts, analytics, external images, chat widgets or third-party scripts in the production app.

### Signature elements

- **Seal glyph:** derive a deterministic 5×5 mirrored pattern from the seal bytes and display a short 4-character code. The glyph is a visual equality aid, not a security primitive. Never rely on colour alone.
- **Verdict stamp:** each environment column displays PASS or HOLD plus blocker/warning counts.
- **Glass Envelope:** before upload, show the local file/parsed rows beside the exact JSON that will leave the browser. Clearly label raw values as local-only. The outgoing panel must not contain values.
- **Finding drawer:** concise `What happened / Why it matters / How to fix` copy.
- **State labels:** “No file yet”, “Key not loaded in this tab”, “Wrong project key”, “Production is on HOLD”, “Server is waking up”.

## 3.3 Demo data

Use fake, obviously synthetic values only. Never commit real keys or realistic active credentials. Prefer reserved `.example` domains and values such as `canary-demo-jwt-001`.

Provide three small fixtures:

- `samples/local.env.example`
- `samples/staging.env.example`
- `samples/production.env.example`

Provide `samples/production-fixed.env.example` for the PASS case. The fixtures should create a predictable HOLD result in production due to localhost, shared secret, placeholder and missing-variable findings. The fixed production fixture should produce PASS when the explicit `JWT_SECRET = differ` rule is configured and all required variables are present.

The sample project path must use the same browser parse → seal → preview → upload path as a real file. Do not create a fake matrix by hardcoding dashboard results.

---

# 4. Security, privacy and threat model

This is the most important section. The privacy claim is the product's central promise, so the implementation and README must use precise language.

## 4.1 Non-negotiable privacy invariants

1. Raw `.env` values are read and parsed in the browser or CLI process only.
2. Raw values are never sent in HTTP request bodies, query strings, headers, URLs or telemetry.
3. The project key is never sent to the backend.
4. The project key is never written by the app to localStorage, sessionStorage, IndexedDB, cookies, the URL, logs or server-side files.
5. The original `.env` file and its full path/name are not uploaded.
6. Server request logging must not serialise request bodies.
7. Error responses and logs must not include values, raw lines, key material or request bodies.
8. Server schemas are strict and reject fields such as `value`, `raw`, `secret`, `contents`, `fileContent`, `projectKey` and unknown properties.
9. Production frontend makes no third-party script or telemetry requests.
10. A privacy canary test scans every network request made during the demo flow and fails if a test secret or project key appears.

The backend may store variable names, fixed-length HMAC seals, safe boolean flags, duplicate-key metadata, rule data, timestamps, actor IDs and environment names. This is metadata, not the original configuration.

## 4.2 What the server can and cannot learn

| Server can learn | Server never receives |
|---|---|
| Variable names | Raw values |
| Which environments have a snapshot | Project key |
| Whether a value was flagged empty / placeholder / localhost / whitespace / hash-cut | Original `.env` file |
| Whether two environments use the same value for the same variable (via equal project-scoped seals) | Value length or prefix |
| Project owner, environment names, upload time and actor | Local filesystem path |
| Snapshot size and the existence of duplicate keys | Parsed source lines |
| Whether a gate passed or was held | Any reversible encrypted copy of values |

## 4.3 Critical trust distinction: client-derived flags

Because the server never receives raw values or the project key, it **cannot independently verify** value-derived flags such as `EMPTY`, `PLACEHOLDER`, `LOCALHOST`, `WHITESPACE` or `HASH_CUT`.

The browser and CLI derive these flags locally and send only booleans / enumerated metadata. The server validates their types and allowed shape, then treats them as **client-attested findings metadata**. The server can independently evaluate cross-environment equality, missing variables, `match` / `differ` relations and whether the target environment has a snapshot because these checks use names and seals.

This is an explicit trust boundary, not a hidden implementation detail. A user who deliberately modifies the client/CLI can falsify locally derived flags. The release gate protects against accidental configuration drift in the normal reviewed browser/CI workflow; it is not cryptographic remote attestation against a malicious project owner or compromised CI runner. State this limitation in the README and threat model.

## 4.4 Threat model

| Threat | Mitigation | Remaining limitation |
|---|---|---|
| Accidental upload of raw values | Local parser; safe-payload preview; strict schema | Modified client can intentionally send arbitrary data unless backend rejects field names; payload scanner is required |
| Database leak | No raw values/key stored; random 256-bit key; HMAC seals | Names, flags, equality patterns and metadata remain visible |
| Offline guessing from seals | HMAC with random 256-bit project key | If key is lost and database plus key are exposed, weak values may be guessed |
| Project key theft | Memory-only handling; one-time reveal; no persistent browser storage | Malware, browser extensions or XSS can read in-memory key |
| Compromised frontend | CSP, no third-party scripts, self-hosted assets, integrity-controlled deployments | A compromised server can serve modified JavaScript that steals the key/values |
| Cross-user project access | Owner filter in every query; return 404 for another user's resources | Requires comprehensive API tests |
| Stolen CI token | Random high-entropy token; store SHA-256 hash only; scope and revocation | A stolen token can invoke the allowed gate action until revoked |
| False client flags | Same shared core in browser and CLI; test and review client code | Server cannot verify value-based flags without seeing values |
| Malformed / oversized files | Size, line, key-count and schema limits | Parser must be robust against malformed input |
| CSRF / session misuse | SameSite cookie, Origin check, rate limits, HTTP-only and Secure in production | Deployment must remain same-origin |

## 4.5 Security controls

- Password hashing: `bcryptjs` with a suitable cost (start at 12 and benchmark locally); use asynchronous APIs and never store plaintext passwords.
- Session: signed JWT in an `httpOnly`, `SameSite=Strict` cookie; `Secure` in production; short sensible expiry. React never reads the cookie.
- Same-origin deployment: Express serves the built frontend and `/api/v1` under the same origin. Use a Vite proxy only in development.
- State-changing cookie-authenticated requests: validate the `Origin` header against the configured application origin; reject unexpected origins.
- `helmet` with a restrictive production Content Security Policy: `default-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`. Add only required directives; do not use `unsafe-eval` in production.
- No analytics, Sentry, remote fonts or external scripts.
- Rate-limit registration and login.
- Use `express.json({ limit: '100kb' })`; apply a separate file-size limit in the browser before parsing.
- Zod strict objects for all inputs; reject unknown properties and MongoDB operator objects.
- Never log request bodies, auth headers, cookies or parsed file data.
- Use parameterised Mongoose queries; never spread raw request objects into query filters or updates.
- Return generic auth errors so account existence is not disclosed.
- Use a random CI token of at least 32 bytes; display once, store only SHA-256 hash, provide revoke.
- `.env` and actual local configuration files must be in `.gitignore`; commit only `.env.example` with synthetic values.

---

# 5. Cryptographic contract

The browser and CLI must implement exactly the same versioned algorithms. Put the implementation in `packages/core` and test equivalence between Web Crypto and Node crypto.

## 5.1 Project key

- Generate exactly 32 cryptographically random bytes using `crypto.getRandomValues(new Uint8Array(32))` in the browser.
- Encode as unpadded Base64URL with a versioned visible prefix, e.g. `sdl1_`.
- A pasted key must decode to exactly 32 bytes. Reject malformed, padded or wrong-length keys.
- Do not derive this key from the user's password.
- Show the key once after project creation and require the user to save it in their own secure location.
- Keep the decoded byte array only in application memory. Provide a “Lock project / clear key” action that clears the in-memory reference.
- When the app reloads, require the user to paste the key again. No automatic key recovery exists.

## 5.2 Key check

The project ID is created by MongoDB before key initialisation. After the browser receives the project ID, it computes:

```text
keyCheckMessage = UTF8("sealdiff:v1:keycheck\0" + projectId)
keyCheck = HMAC-SHA-256(projectKeyBytes, keyCheckMessage)
```

Encode `keyCheck` as 64-character lowercase hexadecimal. The browser sends only this verifier to a one-time `PUT /projects/:projectId/key-check` endpoint. The server stores it once and marks the project ready. It must not permit changing it through ordinary project update routes.

On unlock, the browser recomputes the value and compares it with the stored verifier locally. A mismatch shows “Wrong project key” and blocks parsing/sealing/upload/gate use. Do not send the entered key or a derived candidate verifier to a log.

## 5.3 Value seal

For every parsed variable, compute:

```text
sealMessage = UTF8(
  "sealdiff:v1:value\0" + projectId + "\0" + variableName + "\0" + parsedValue
)
seal = HMAC-SHA-256(projectKeyBytes, sealMessage)
```

Store/transport a 64-character lowercase hexadecimal string.

Rules:

- Variable names are case-sensitive and must match `^[A-Za-z_][A-Za-z0-9_]{0,127}$`.
- Use the exact parsed variable name and exact parsed value. Do not trim, lowercase, normalise Unicode or otherwise mutate the value before HMAC.
- Encode message strings as UTF-8.
- Domain tags are versioned and include NUL separators exactly as written.
- Same project + same variable name + same parsed value yields the same seal across environments.
- Different variable names or projects yield different seals even if the raw value is identical.
- Seal equality is only used for the same variable name within the same project.

## 5.4 Cross-runtime implementation

- Browser: Web Crypto `crypto.subtle.importKey` / `crypto.subtle.sign` with HMAC SHA-256.
- Node CLI: `node:crypto` `createHmac('sha256', keyBytes)`.
- Use fixed test vectors with a known synthetic key, project ID, variable name and value. Assert byte-for-byte equality.
- Browser crypto requires a secure context. `localhost` is allowed for development; hosted production must use HTTPS.

---

# 6. `.env` parsing and local flag derivation

Parsing must happen entirely in the browser or CLI process. Use a well-known dotenv-compatible grammar; test the parser against the selected `dotenv` parser version using a synthetic corpus. If a thin wrapper is required to collect duplicate-key and source-format metadata, keep it local and do not return raw source lines in results.

## 6.1 Parser requirements

- UTF-8 text; strip a leading BOM.
- Support LF and CRLF line endings.
- Support optional `export ` prefix.
- Support single-quoted, double-quoted and unquoted values.
- Support escaped newlines in quoted values where the chosen dotenv dialect does.
- Support multiline quoted values if the chosen parser supports them; add explicit tests.
- Preserve exact parsed value returned by the parser for sealing.
- Match the chosen dotenv library's comment and whitespace semantics.
- Keep the last occurrence of a duplicate key to match dotenv-style last-wins behaviour, while recording the duplicate name and count locally.
- Return parse errors with line number only; never include the raw line or value in error messages.
- Do not upload file name, file path, raw file, raw line or parse excerpt.

## 6.2 Input limits

- Maximum file size: 64 KB before parsing.
- Maximum parsed variables: 300 per environment snapshot.
- Maximum variable name length: 128 characters.
- Maximum parsed value length: 8 KB locally; raw value never enters the request payload.
- Maximum line length: 8 KB; malformed/oversized input yields a specific parse error.
- Maximum environments per project: 6 for this assessment.
- API JSON body limit: 100 KB.

## 6.3 Locally derived flags

Each entry can include the following booleans:

```json
{
  "empty": false,
  "placeholder": false,
  "localhost": false,
  "whitespace": false,
  "hashCut": false
}
```

Definitions:

- `empty`: parsed value has length zero.
- `placeholder`: trimmed lower-case value equals a known placeholder (`changeme`, `change_me`, `todo`, `xxx`, `replace_me`) or matches deliberately documented patterns such as `your_<name>` and `<...>`. Keep patterns conservative and test them.
- `localhost`: value is URL-like and its parsed hostname is `localhost`, `127.0.0.1` or `::1`. Avoid broad substring matching that could flag unrelated domains.
- `whitespace`: quoted source value has intentional leading or trailing whitespace inside the quotes. Detect from the raw local source while parsing; do not send source text.
- `hashCut`: a local parser warning indicates an unquoted `#` caused the rest of the value to be treated as a comment. This is heuristic; explain that it may be intentional.

Duplicate keys are sent separately as `{ name, count }` records, not encoded into a raw value. `hashCut` and `whitespace` are source-format heuristics. The UI must label them as warnings/information, not definitive proof of a broken value.

---

# 7. Rule engine and verdict semantics

Implement the rule engine as pure functions in `packages/core`. It must have no Express, MongoDB, React or filesystem dependency. The backend imports the same pure comparison function.

## 7.1 Default rules

- Each discovered variable is required in every configured environment by default, unless overridden by a project rule.
- Default relation is `any`.
- Only environments with a latest snapshot are included in cross-environment comparisons.
- An environment with no snapshot displays “No file yet”. If it is the target/protected environment, its verdict is `HOLD` (fail closed).
- Custom rules can require a variable even if it has not yet appeared in any uploaded environment.

## 7.2 Finding table

| Code | Trigger | Protected environment | Non-protected environment |
|---|---|---|---|
| `MISSING` | Variable is required here and absent; or present in another uploaded environment under the default required-everywhere rule | BLOCK | WARN |
| `EMPTY` | Local flag says parsed value is empty | BLOCK | WARN |
| `PLACEHOLDER` | Local flag says value matches placeholder rule | BLOCK | WARN |
| `LOCALHOST` | Local flag says URL points at localhost / loopback | BLOCK | No finding by default |
| `SHARED_SECRET` | Secret-like variable has same seal as an unprotected environment | WARN; BLOCK when explicit relation is `differ` | No finding by default |
| `MISMATCH` | Explicit relation is `match` and seals differ | BLOCK | WARN |
| `MUST_DIFFER` | Explicit relation is `differ`, seals are equal, and variable is not secret-like | BLOCK | No finding by default |
| `HASH_CUT` | Local parser reports an unquoted hash/comment ambiguity | WARN | WARN |
| `DUPLICATE_KEY` | Name occurs more than once in the file | WARN | WARN |
| `WHITESPACE` | Quoted value has leading/trailing whitespace | INFO | INFO |

Secret-like variable name pattern (case-insensitive): `SECRET|KEY|TOKEN|PASSWORD|PASSWD|PRIVATE|_URI$|DATABASE_URL`. It is a heuristic, not a classifier.

## 7.3 Per-variable rule model

```json
{
  "variableName": "JWT_SECRET",
  "requiredIn": ["<environment-id>", "<environment-id>"],
  "relation": "differ"
}
```

- `relation` is exactly one of `any`, `match`, `differ`.
- `requiredIn` is a list of environment IDs belonging to the project.
- Rule changes require project ownership and strict validation.
- A rule for a missing variable must still create a `MISSING` finding.

## 7.4 Verdict

For each environment:

```text
HOLD if no latest snapshot exists
HOLD if one or more BLOCK findings remain
PASS otherwise
```

P1 waivers can suppress only the exact finding state they were created for. A waiver must stop applying when the value seal or other relevant finding fingerprint changes. Never let a waiver suppress a different finding code or a later value.

The rule engine must return deterministic, sorted results. Sort by severity (`BLOCK`, `WARN`, `INFO`), then variable name, then rule code.

---

# 8. System architecture and repository structure

## 8.1 Architecture

```text
                   LOCAL BROWSER                         LOCAL CI RUNNER
             .env file stays in tab                    .env file stays on runner
                      |                                         |
                 dotenv parse                              dotenv parse
                      |                                         |
              flags + HMAC seals                           flags + HMAC seals
                      |                                         |
              Glass Envelope preview                              |
                      |                                         |
             JSON: names + seals + flags       HTTPS: names + seals + flags + CI token
                      |                                         |
                      +--------------------+--------------------+
                                           |
                                 Express REST API
                          Auth / ownership / strict validation
                          Snapshot storage / rule comparison
                                  Gate evaluation
                                           |
                                       MongoDB
                         users / projects / snapshots / rules
                              / CI token hashes / waivers
```

The shared core package owns parser, crypto, flags, validators and matrix/rule logic. React calls it in the browser. The CLI calls it in Node. The API imports only the server-safe comparison and validation functions; it does not need the project key or raw values.

## 8.2 Repository layout

Use npm workspaces and JavaScript ES modules with JSDoc. Prefer plain CSS modules or a small Tailwind setup; do not add a large component library.

```text
sealdiff/
├── apps/
│   ├── web/
│   │   └── src/
│   │       ├── app/             # routes, providers, app shell
│   │       ├── components/      # buttons, dialogs, table, status
│   │       ├── features/        # auth, projects, environments, matrix, rules, tokens
│   │       ├── hooks/
│   │       ├── lib/             # API client, in-memory key state
│   │       └── styles/
│   ├── api/
│   │   └── src/
│   │       ├── config/
│   │       ├── middleware/
│   │       ├── models/
│   │       ├── routes/
│   │       ├── services/
│   │       ├── validators/
│   │       ├── utils/
│   │       ├── app.js           # importable Express app
│   │       └── server.js        # connects DB and listens
│   └── cli/
│       ├── bin/sealdiff.js
│       └── src/
├── packages/
│   └── core/
│       ├── src/parser/
│       ├── src/crypto/
│       ├── src/flags/
│       ├── src/rules/
│       ├── src/schemas/
│       └── tests/
├── samples/
├── e2e/
├── docs/
│   ├── ARCHITECTURE.md
│   ├── THREAT_MODEL.md
│   ├── TESTING.md
│   ├── LIMITATIONS.md
│   ├── CODE0_LOG.md
│   ├── DATABASE_DESIGN.md
│   ├── PACKAGE_COMPATIBILITY.md
│   └── adr/
├── .github/workflows/ci.yml
├── .env.example
├── .gitignore
├── .nvmrc
├── package.json
└── README.md
```

Layer rule: routes validate and translate HTTP; services hold application use cases; models define persistence; core holds deterministic logic. `app.js` must be importable without opening a port so Supertest can exercise it.

## 8.3 Runtime and packages

- Runtime: Node.js 26 Active LTS as of 17 December 2026. Pin the chosen supported LTS line in `.nvmrc` and CI. Node 26 satisfies the current minimums stated by Vite 8, Vitest 5, Mongoose 9 and Express 5; still verify the package engines at install time.
- Frontend: React + Vite + React Router + TanStack Query + plain CSS modules.
- Backend: Express 5 + Mongoose + Zod + Helmet + express-rate-limit.
- Password hashing: `bcryptjs` (pure JavaScript, zero native install binaries). Use its asynchronous `hash()` and `compare()` APIs. Start at cost 12, benchmark on the target Windows laptop, and increase only if login latency remains acceptable. `bcryptjs` uses the bcrypt format and is compatible with native bcrypt hashes, but is slower; password hashing is not a hot path in this assignment.
- Tests: Vitest, Supertest, mongodb-memory-server, Playwright.
- CLI: Node built-ins and the shared core package; add only a small argument parser if necessary.
- CI: GitHub Actions.

### Live package compatibility gate — mandatory before installation

Do not treat any major or patch version printed in an old PDF, chat, tutorial or generated prompt as authoritative. Before selecting versions, run `npm view` from the actual project terminal so the check uses the registry and network available to the developer. In PowerShell (Windows):

```powershell
$packages = @(
  'react', 'react-dom', 'vite', '@vitejs/plugin-react', 'react-router',
  '@tanstack/react-query', 'express', 'mongoose', 'zod', 'bcryptjs',
  'helmet', 'express-rate-limit', 'cookie-parser', 'vitest', 'supertest',
  'mongodb-memory-server', 'playwright', '@playwright/test'
)
foreach ($package in $packages) {
  Write-Host "`n### $package"
  npm view "$package@latest" version engines peerDependencies --json
  if ($LASTEXITCODE -ne 0) { throw "Registry lookup failed for $package. Do not guess a version." }
}
```

Also inspect the exact transitive/peer dependency details for the compatibility-sensitive packages:

```powershell
npm view vite@latest engines peerDependencies --json
npm view vitest@latest engines peerDependencies --json
npm view mongoose@latest engines dependencies --json
npm view mongodb-memory-server@latest engines dependencies --json
npm view express@latest engines dependencies --json
```

Selection rules:

1. Choose stable `latest` releases only after reviewing `engines`, `peerDependencies`, migration notes and release status. Avoid `next`, `alpha`, `beta`, `canary`, `rc` and nightly tags.
2. Check the complete tuple `Node.js + Vite + React plugin + Vitest + Mongoose + Express + mongodb-memory-server + MongoDB server binary`; a package being latest does not prove that the full tuple works together.
3. Current upstream minimums checked for this specification: Vite 8 requires Node.js 20.19+ or 22.12+; Vitest 5 requires Node.js 22.12+ and Vite 6.4+; Mongoose 9 requires Node.js 20.19+; Express 5 requires Node.js 18+. Node 26 Active LTS clears these stated minimums, but CI must prove the selected versions work together.
4. Mongoose is compatible with MongoDB server versions according to its current compatibility table. Select a MongoDB Memory Server binary version that matches the local/Atlas MongoDB server line and that table; do not let a newly released memory-server package silently choose an unreviewed server binary.
5. After installation, run `npm ls --all`, `npm explain vite mongoose mongodb-memory-server express`, the complete test suite and production build. Resolve every invalid peer/dependency warning that affects the stack.
6. Commit `package-lock.json`; use `npm ci` for clean installs and CI. Do not use floating dependencies in the lockfile or hand-edit resolved versions.

If a live `npm view` check fails, stop and retry when registry access works or use the local fallback. Do not invent current versions or copy a version matrix from this specification. The package registry is the source of truth at build time.

---

# 9. MongoDB data model

## 9.1 Collections

### users

```js
{
  _id,
  name,
  email,          // normalised lower-case, unique
  passwordHash,
  demoExpiresAt,  // present only on seeded demo accounts; BSON Date
  createdAt,
  updatedAt
}
```

Indexes: unique `{ email: 1 }`; TTL `{ demoExpiresAt: 1 }` with `expireAfterSeconds: 0` (demo records only).

### projects

```js
{
  _id,
  ownerId,
  name,
  slug,           // normalised per-owner identifier
  status,         // key_setup_pending | ready
  keyCheck,       // 64 lowercase hex; null until one-time setup
  demoExpiresAt,  // present only on seeded demo projects; BSON Date
  environments: [
    { _id, name, slug, order, protected }
  ],
  createdAt,
  updatedAt
}
```

Indexes: unique compound `{ ownerId: 1, slug: 1 }`; compound `{ ownerId: 1, updatedAt: -1 }`; TTL `{ demoExpiresAt: 1 }` with `expireAfterSeconds: 0` (demo records only).

Default environments: `local` (not protected), `staging` (not protected), `production` (protected). Environments are embedded because the set is small and belongs to one project. Limit to 6.

### snapshots

```js
{
  _id,
  projectId,
  environmentId,
  entries: [
    {
      name,
      seal,        // 64 lowercase hex
      flags: {
        empty, placeholder, localhost, whitespace, hashCut
      }
    }
  ],
  duplicates: [{ name, count }],
  source,         // browser | cli
  createdBy,
  demoExpiresAt,  // present only on seeded demo snapshots; BSON Date
  createdAt
}
```

No raw value, original file, file name, file path, source line or project key is permitted. Snapshots are append-only; never update old snapshots. Compound index for latest-per-environment lookup: `{ projectId: 1, environmentId: 1, createdAt: -1, _id: -1 }`; TTL `{ demoExpiresAt: 1 }` with `expireAfterSeconds: 0` (demo records only).

### rules

```js
{
  _id,
  projectId,
  variableName,
  requiredIn: [environmentId],
  relation,       // any | match | differ
  demoExpiresAt,  // present only on seeded demo rules; BSON Date
  createdAt,
  updatedAt
}
```

Unique compound index: `{ projectId: 1, variableName: 1 }`; TTL `{ demoExpiresAt: 1 }` with `expireAfterSeconds: 0` (demo records only).

### apiTokens (P0-B)

```js
{
  _id,
  projectId,
  name,
  tokenHash,      // SHA-256 of random 32-byte token; never plaintext
  scopes: ["gate:check"],
  allowedEnvironmentIds: [environmentId],
  createdBy,
  lastUsedAt,
  revokedAt,
  demoExpiresAt,  // present only on seeded demo tokens; BSON Date
  createdAt
}
```

Unique index on `tokenHash`; compound index `{ projectId: 1, revokedAt: 1 }`; TTL `{ demoExpiresAt: 1 }` with `expireAfterSeconds: 0` (demo records only).

### waivers (P1)

```js
{
  _id,
  projectId,
  environmentId,
  variableName,
  findingCode,
  findingFingerprint, // binds waiver to exact finding state
  reason,
  createdBy,
  demoExpiresAt,  // present only on seeded demo waivers; BSON Date
  createdAt
}
```

Unique compound index: `{ projectId: 1, environmentId: 1, variableName: 1, findingCode: 1, findingFingerprint: 1 }`; TTL `{ demoExpiresAt: 1 }` with `expireAfterSeconds: 0` (demo records only).

Do not ship broad or permanent waivers. The waiver is valid only while its finding fingerprint matches the currently computed finding. Expiry-by-change is mandatory.

### Six-collection MongoDB index and lifecycle summary

The intended completed schema contains six collections. `users`, `projects`, `snapshots` and `rules` form P0-A; `apiTokens` is added with P0-B; `waivers` is a P1 collection and must be labelled as such in the README until its feature is implemented. Create the model and index definitions deliberately; never claim a collection or feature is implemented merely because it appears in this plan.

| Collection | Key indexes | Data lifecycle |
|---|---|---|
| `users` | Unique `email`; TTL `demoExpiresAt` | Normal user data has no demo expiry; seeded demo account is time-limited |
| `projects` | Unique `(ownerId, slug)`; `(ownerId, updatedAt desc)`; TTL `demoExpiresAt` | Parent workspace; production user projects do not expire |
| `snapshots` | `(projectId, environmentId, createdAt desc, _id desc)`; TTL `demoExpiresAt` | Append-only historical evidence; no update/delete route in P0 |
| `rules` | Unique `(projectId, variableName)`; TTL `demoExpiresAt` | One active rule per variable per project |
| `apiTokens` | Unique `tokenHash`; `(projectId, revokedAt)`; TTL `demoExpiresAt` | Store only token hashes; revoke rather than reveal again |
| `waivers` | Unique `(projectId, environmentId, variableName, findingCode, findingFingerprint)`; TTL `demoExpiresAt` | P1; binds an exception to one exact finding state |

For seeded demo documents only, set the same absolute BSON Date in `demoExpiresAt` (default demo retention: 30 days from seed creation; configurable via `DEMO_DATA_TTL_DAYS`) and create a **single-field TTL index** `{ demoExpiresAt: 1 }` with `expireAfterSeconds: 0` on each of the six collections. Normal user-created documents omit `demoExpiresAt` and therefore are not subject to demo cleanup. MongoDB TTL indexes cannot be compound indexes. TTL deletion is asynchronous and may occur after the expiry time; application queries must treat `demoExpiresAt <= now` as expired even before MongoDB's background TTL worker removes the document. Do not promise second-exact deletion or test TTL by sleeping for a fixed duration.

### Latest snapshot per environment — required aggregation

Use an authenticated project ownership check first, then run this aggregation to select exactly one latest snapshot for each environment. Sorting by both `createdAt` and `_id` makes the winner deterministic when timestamps tie:

```js
const latestSnapshots = await Snapshot.aggregate([
  { $match: { projectId: new mongoose.Types.ObjectId(projectId) } },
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

The supporting compound index is `{ projectId: 1, environmentId: 1, createdAt: -1, _id: -1 }`. Keep the `$match` first, inspect the aggregation explain plan during implementation if time permits, and add tests for newest-per-environment selection and equal-timestamp tie-breaking. The matrix must never accidentally combine entries from different historical snapshots of the same environment.

## 9.2 Persistence rules

- Every query for project-owned data must include both resource ID and authenticated `ownerId` via the parent project.
- For another user's resource, return 404 rather than confirming it exists.
- Use the explicit latest-snapshot aggregation above; ensure deterministic tie-breaking by `createdAt` then `_id`.
- Snapshots are append-only at the application API level; no update/delete route for a snapshot in P0. Corrections create a new snapshot; history is never rewritten. This is not a WORM store or a cryptographic tamper-proof ledger against a database administrator.
- Validate Mongo ObjectIds before querying.
- Limit entries to 300; names to 128 chars; seals to exactly 64 lowercase hex characters.
- Deleting projects and cascading related data is optional P1; do not spend P0 time on complex deletion workflows.

---

# 10. REST API contract

Base path: `/api/v1`. All JSON errors use one envelope:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "The request could not be accepted.",
    "details": [],
    "requestId": "..."
  }
}
```

Never include stack traces or request-body values in production errors.

## 10.1 Authentication

| Method | Endpoint | Purpose | Success |
|---|---|---|---|
| POST | `/auth/register` | Create account | 201 |
| POST | `/auth/login` | Authenticate | 200 |
| POST | `/auth/logout` | Clear cookie | 204 |
| GET | `/auth/me` | Current user | 200 |

## 10.2 Projects and key setup

| Method | Endpoint | Purpose | Success |
|---|---|---|---|
| GET | `/projects` | List owned projects | 200 |
| POST | `/projects` | Create project and default environments | 201 |
| GET | `/projects/:projectId` | Read project metadata | 200 |
| PATCH | `/projects/:projectId` | Rename project only | 200 |
| PUT | `/projects/:projectId/key-check` | Initialise key verifier once | 200 |

`PUT key-check` is allowed only when `status = key_setup_pending` and `keyCheck = null`. It accepts only `{ keyCheck: "<64 hex>" }`; strict schema. After success, set `status = ready`. A second attempt returns 409 `KEY_ALREADY_INITIALISED`.

## 10.3 Environments

| Method | Endpoint | Purpose | Success |
|---|---|---|---|
| POST | `/projects/:projectId/environments` | Add environment | 201 |
| PATCH | `/projects/:projectId/environments/:environmentId` | Rename / reorder / protect | 200 |
| DELETE | `/projects/:projectId/environments/:environmentId` | Remove only if safe and unused | 204 or 409 |

## 10.4 Snapshots and matrix

| Method | Endpoint | Purpose | Success |
|---|---|---|---|
| POST | `/projects/:projectId/environments/:environmentId/snapshots` | Upload safe snapshot metadata | 201 |
| GET | `/projects/:projectId/matrix` | Latest matrix and verdicts | 200 |
| GET | `/projects/:projectId/snapshots` | Snapshot history metadata (P1 UI; endpoint may be P0 if easy) | 200 |

Snapshot request example:

```json
{
  "source": "browser",
  "entries": [
    {
      "name": "API_URL",
      "seal": "<64-lowercase-hex>",
      "flags": {
        "empty": false,
        "placeholder": false,
        "localhost": true,
        "whitespace": false,
        "hashCut": false
      }
    }
  ],
  "duplicates": []
}
```

This is the exact class of payload shown in Glass Envelope. It must not include `value`, `raw`, `content`, `file`, `fileName`, `path`, `secret`, `projectKey` or any unknown property. The API rejects these with 400.

## 10.5 Rules

| Method | Endpoint | Purpose | Success |
|---|---|---|---|
| PUT | `/projects/:projectId/rules/:variableName` | Create or update a rule | 200 |
| DELETE | `/projects/:projectId/rules/:variableName` | Remove custom rule and restore defaults | 204 |

## 10.6 CI gate (P0-B)

| Method | Endpoint | Purpose | Success |
|---|---|---|---|
| POST | `/projects/:projectId/tokens` | Create a project-scoped gate token | 201 |
| DELETE | `/projects/:projectId/tokens/:tokenId` | Revoke token | 204 |
| GET | `/gate/context` | Token-scoped project ID, keyCheck and allowed env metadata | 200 |
| POST | `/gate/check` | Evaluate a candidate environment without persisting it | 200 |

`POST /gate/check` uses `Authorization: Bearer <CI token>`. Token must be scoped to `gate:check` and the requested environment. It accepts the same safe `entries`, `duplicates` and source metadata as the snapshot request. It does not accept raw values or the project key.

Gate evaluation:

1. Authenticate token and verify scope/environment.
2. Load latest snapshots and project rules.
3. Overlay the candidate entries as the target environment's current snapshot.
4. Run the same deterministic rule engine.
5. Return PASS/HOLD and sorted findings.
6. Do not persist the candidate by default.

The CLI verifies the keyCheck locally before posting a candidate. The API does not receive the key.

## 10.7 Health and error codes

`GET /health` returns liveness and database status, but no internal config.

- 400: invalid JSON, schema failure, malformed ID or forbidden field.
- 401: unauthenticated or invalid/revoked CI token.
- 404: missing resource or resource owned by another user.
- 409: duplicate email/name, key already initialised, environment conflict.
- 413: request too large.
- 422: wrong key (local UX), invalid project state or gate context mismatch.
- 429: rate limited.
- 500/503: unexpected error or database unavailable; no stack trace.

---

# 11. CLI and release gate

The CLI is the signature P0-B feature. It must share parser, HMAC, local flags and validation with the browser via `packages/core`.

## 11.1 Command

```bash
sealdiff check --env production --file ./production.env
```

Configuration is supplied through environment variables, not command-line arguments, to reduce shell-history and process-list exposure:

```text
SEALDIFF_URL=https://<deployed-app>
SEALDIFF_TOKEN=<CI-token>
SEALDIFF_KEY=<project-key>
```

Do not print these variables. CI secrets must be masked and never echoed.

## 11.2 Execution

1. Read the candidate file from the local filesystem.
2. Parse locally and derive flags locally.
3. Call `/gate/context` with the CI token.
4. Decode the project key from `SEALDIFF_KEY` and compute keyCheck locally.
5. Compare the locally computed verifier with the returned `keyCheck`. If they differ, do not send candidate entries.
6. Seal candidate values locally using the shared core.
7. Send only variable names, seals, safe flags and duplicate metadata to `/gate/check`.
8. Print PASS/HOLD and redacted finding summaries. Never print values.
9. Exit with the defined code.

## 11.3 Exit codes

- `0`: PASS.
- `1`: HOLD due to a blocking configuration finding.
- `2`: evaluation could not be trusted or completed — missing config, wrong key, invalid token, network error, API error, parser failure or unexpected response.

CI must fail for any non-zero result. Code 2 must never be interpreted as success.

## 11.4 Minimum CLI tests

- Bad production fixture exits 1.
- Fixed production fixture exits 0.
- Wrong project key exits 2 and does not call gate/check.
- Revoked/invalid token exits 2.
- Network failure exits 2.
- No raw value or project key appears in stdout/stderr or request bodies.

---

# 12. Implementation phases and 72-hour schedule

All hours are measured from receipt of the assignment email. Submit by hour 66 where possible; use hours 66–72 as contingency. Sleep and personal breaks are included in the wall-clock window, so keep the scope disciplined.

| Hours | Phase | Deliverable / exit condition |
|---|---|---|
| 0–1 | Phase 0A: CodeZero and toolchain preflight | CodeZero sign-in/repository indexing confirmed; one real low-cost agent prompt works in CodeZero; CodeZero Git-panel commit trailer verified; free agent quota checked; live `npm view` registry/engine checks recorded |
| 1–3 | Phase 0B: setup and skeleton | Public repo, npm workspaces, Node pin, Express `/health`, React shell, lint/test/build scripts, CI green |
| 3–10 | Phase 1: shared core | Parser, flags, HMAC/keyCheck, rule engine; fixed vectors and fixture tests pass |
| 10–22 | Phase 2: API and MongoDB | Auth, project/environment models, key init, strict snapshot API, matrix endpoint; Supertest green |
| 22–36 | Phase 3: browser workbench | Project screens, key flow, Glass Envelope, upload, matrix, findings and rule editor |
| 36–43 | Phase 4: privacy and security proof | Playwright canary, forbidden-field tests, no-key-storage tests, CSP/Network review |
| 43–55 | Phase 5: mandatory gate and CLI | CI tokens, gate context/check, `sealdiff check`, exit codes, basic CI workflow; bad/fixed/wrong-key/revoked-token/network-error tests pass |
| 55–60 | Phase 6: polish | Error/loading/empty states, accessibility pass, responsive view, seeded fixtures, fix defects; do not add P1 features unless all P0 checks are green |
| 60–66 | Phase 7: ship | README, honest AI-tool disclosure, Code0 log, limitations, screenshots/video, fresh-clone check, public URL if free deployment works |
| 66–72 | Buffer | Only fix blockers; do not add new features |

## 12.1 Cut order if behind

Cut in this order:

1. Waivers (including waiver UI and expiry workflow).
2. Snapshot history screen and visual change-comparison UI. Keep append-only snapshot storage and latest-snapshot aggregation because they are required by the core matrix and gate.
3. Upload animation and non-essential visual polish.
4. One-click demo shortcut (manual registration plus sample files remains acceptable).
5. Advanced CLI conveniences and a reusable GitHub Action wrapper; keep the basic CI example that invokes the CLI.

Never cut:

- Browser-only parsing/sealing.
- Strict API rejection of raw values and project keys.
- Correct HMAC/keyCheck implementation.
- The main matrix and deterministic PASS/HOLD logic.
- Ownership checks and authentication.
- Core unit tests and API integration tests.
- Privacy canary test.
- **The release-gate API and working `sealdiff check` CLI with documented exit codes.**
- A minimal CI workflow proving that every non-zero CLI exit fails the job.
- Honest threat model and README limitations.
- Genuine Code0 activity evidence.

The release gate and CLI are mandatory acceptance criteria. If either remains incomplete at the deadline, state clearly that the application is not fully complete; never fake the behaviour or imply the release gate is production-ready.

---

# 13. Testing, verification and acceptance criteria

Write tests with the code and execute them. A created test file is not evidence that a test passed.

## 13.1 Core unit tests

- HMAC known-answer test: Web Crypto output equals Node `createHmac` output.
- Project key decoder rejects wrong length, malformed Base64URL and unsupported version prefix.
- KeyCheck valid-key and wrong-key cases.
- Parser strips BOM and handles LF/CRLF.
- Parser handles `export`, quotes, escaped values and multiline values according to the selected dotenv dialect.
- Parser differential test equals `dotenv.parse` on a synthetic edge-case corpus for parsed key/value output.
- Duplicate keys are last-wins and separately flagged.
- Empty, placeholder, localhost, hash-cut and whitespace flags are correct.
- Every row in the rule table is tested for protected and unprotected environments.
- Rules `any`, `match`, `differ` and `requiredIn` are tested.
- Missing target snapshot always returns HOLD.
- Any unwaived BLOCK returns HOLD.
- Stable no-blocking matrix returns PASS.
- Deterministic sorting of findings.

Target: at least 90% line coverage for `packages/core`; do not chase a global percentage at the expense of useful behavioural tests.

### MongoDB design verification (mandatory)

- Assert that all six intended Mongoose models register the expected collection names. Run `Model.init()` / the dedicated index-initialisation script in test setup so each collection and index is actually created before inspection.
- Inspect `listIndexes()` and verify the user-email, project-owner/slug, rule, token-hash and waiver unique indexes; verify the latest-snapshot compound index; verify the six optional demo TTL indexes use `expireAfterSeconds: 0`.
- Provide a repeatable `npm run db:indexes` command that calls `createIndexes()` for the six models and reports the created/verified indexes. Do not use destructive `syncIndexes()` as a deployment shortcut.
- Verify demo seed documents have a BSON Date `demoExpiresAt`, while ordinary user-created records omit it.
- Verify application queries exclude expired demo records even before MongoDB's asynchronous TTL cleanup executes.
- Verify two or more snapshots per environment return only the newest snapshot; cover equal `createdAt` values and deterministic `_id` tie-breaking.
- Verify snapshots have no application update/delete route and every correction creates a new historical record.
- Do not rely on a fixed sleep to assert TTL deletion: TTL cleanup runs asynchronously. Test index configuration and application-level expiry filtering; an optional slow integration test may poll with a bounded timeout.

## 13.2 API integration tests

- Register/login/logout/current user.
- Wrong credentials return generic 401.
- Unauthenticated project access returns 401.
- User B trying User A's project gets 404.
- Duplicate email/project/environment conflict returns 409.
- Project keyCheck can be initialised once only.
- Snapshot payload containing `value`, `raw`, `content`, `file`, `fileName`, `projectKey` or unknown fields returns 400.
- Oversized request returns 413.
- Malformed seal/name/flag types are rejected.
- Matrix matches the expected synthetic fixtures.
- Revoked token cannot access gate endpoints.
- Gate token cannot access project-management routes.
- Gate evaluation does not persist the candidate snapshot.
- Network/database failure returns controlled errors without stack traces.

## 13.3 End-to-end canary privacy test

Use Playwright with unique fake strings such as `canary-sealdiff-jwt-9f31` and a synthetic project key.

During the entire user journey:

1. Capture every browser request URL, headers and body.
2. Capture console output and relevant browser storage state.
3. Assert that no request contains the canary raw values or project key.
4. Assert that no localStorage/sessionStorage/IndexedDB/cookie value contains the project key.
5. Assert all requests are same-origin in the production test.
6. Assert the request preview contains only names, seals, allowed booleans and safe metadata.
7. Send a deliberately malicious test payload that adds `value`; assert the server rejects it with 400.
8. Demonstrate the test harness catches an intentionally injected leak in a controlled test branch, then remove that injection and rerun green. Do not leave a leak or weaken the assertion.

The test must not print actual fixture secrets to CI logs. Canary values are synthetic and exist only in test fixtures.

## 13.4 Manual acceptance test

- Wrong project key.
- Empty file.
- File with BOM.
- Windows CRLF file.
- Duplicate variable.
- Quoted value with edge whitespace.
- Unquoted `#` comment ambiguity.
- Multiline quoted value.
- File over size limit.
- More than 300 variables.
- Offline upload.
- Expired session.
- Double-click upload.
- Protected production with no snapshot.
- Shared secret across staging and production.
- Production localhost URL.
- Placeholder value.
- Missing required variable.
- Fixed production fixture.
- Revoked CI token.
- Wrong CLI key and network failure.

## 13.5 Final acceptance gate

The application is complete only when:

- A fresh clone can be installed using README commands.
- React, Express and MongoDB work together.
- Auth and ownership work.
- Browser values never leave the browser in the intended upload workflow.
- Project key is not persisted by the app or sent to the backend.
- API rejects forbidden raw-value/key fields.
- Core rule table matches fixture expectations exactly.
- No-file protected target and blocking findings produce HOLD.
- Safe production fixture produces PASS.
- Canary test passes and has been observed failing under a controlled leak mutation.
- The P0-B release-gate API and `sealdiff check` CLI work with tested PASS/HOLD/error exit codes; this is mandatory for a complete submission.
- Tests, lint and production build have actually run successfully.
- No credentials or real environment files are committed.
- README explains limits and setup.
- Three to five genuine Code0 tasks are documented with evidence.

---

# 14. Free-only technology, AI and deployment policy

**Hard budget: ₹0. Never add a payment method or enable paid usage for this assignment.** Free tiers and quotas can change. Check the provider's live account screen before use. If a provider requires paid activation, use the local fallback.

## 14.1 Free stack

| Need | Free choice | Constraint / fallback |
|---|---|---|
| Editor | VS Code | Free |
| Required assessment tool | CodeZero / Code0 VS Code extension | Extension is free; it does not provide unlimited model usage by itself |
| Main build agent | Google Antigravity individual free plan | Baseline agent quota is weekly and can change; use quota carefully; no paid overages |
| Code0 agent | First check GitHub Copilot Free as a supported agent; Claude Code, Codex or Cursor only if already available on a genuinely free allowance | CodeZero itself is free but does not include a model quota; the connected agent uses that provider's credentials and plan. Confirm current chat/agent quota in the account UI; never enable paid overages |
| Source control | Public GitHub repo | Free for this use |
| CI | GitHub Actions for a public repo | Standard hosted runners are free for public repositories |
| Database | MongoDB Atlas Free cluster | 0.5 GB storage; 100 operations/sec; free cluster may pause after 30 days of inactivity; local MongoDB Community is fallback |
| Hosting | One Render Free web service | Sleeps after 15 minutes idle; cold start about a minute; local filesystem is ephemeral; local demo/video is backup |
| Libraries | Open-source npm packages | No paid UI kit, SaaS SDK or API |
| Screen recording | OBS Studio | Free / open source |

## 14.2 AI usage controls

- **Primary implementation agent: Google Antigravity.** Use the genuinely free individual plan available on the account for the bulk of implementation: frontend, backend, shared core, database integration, CLI, tests and documentation. Record the actual plan/model and date checked in the README. Track its quota separately; never enable paid AI credit overages. If its allowance is exhausted, continue manually or use another already-available free tool; do not buy credits.
- **CodeZero is the required, targeted engineering-assistance tool — not the bulk builder.** Reserve its connected agent allowance for exactly five documented missions in Section 15.3, one focused agent prompt per mission (five prompts total). Do not spend CodeZero agent turns on broad code generation that Antigravity can handle.
- CodeZero itself is free, but it does not ship a provider's model quota. Its current official setup guide lists Claude Code, Codex, GitHub Copilot and Cursor as supported agents; each uses its own subscription or provider credentials. First check whether GitHub Copilot Free can complete a CodeZero agent turn on the current account and whether its limited chat/agent allowance is sufficient. Confirm the account's exact quota and spending controls before connecting it. Do not assume an OpenRouter integration or unlimited free model quota.
- The Section 18.1 prompt is Mission 1 and the Hour-1 smoke test. Use it to verify sign-in, repository indexing and one actual CodeZero agent response; do not send a separate setup prompt or a sixth exploratory prompt. Record quota before/after. If no supported agent can run within the free allowance, do not buy one; use CodeZero's local Code Graph, Git Tree and repository/feature views for non-agent work and document the access limitation honestly.
- CodeZero's local repository graph, Git Tree, repository browsing and feature view work without a connected agent. Antigravity is separate from CodeZero, is not listed as a supported CodeZero agent, and is the primary bulk builder. Finish and commit one phase before switching agents; never let both edit the same files simultaneously.

## 14.3 Free database / host constraints

- Atlas Free clusters have 0.5 GB storage and a 100 ops/sec limit. They are for learning/prototyping, not production workloads. Keep synthetic demo data small.
- Render Free web services spin down after 15 minutes without inbound traffic; first request after sleep can take about a minute. The filesystem is ephemeral.
- Deploy a single service: Express serves the compiled React build and API. Use Atlas Free as the cloud DB. Do not create separate paid services.
- Always maintain a local MongoDB Community path so the app remains runnable if Atlas or Render setup is unavailable.
- Keep a 90-second screen recording and screenshots as a backup to a sleeping or unavailable live demo.

## 14.4 No-spend guardrails

- Do not enter payment-card details for any service.
- Do not select Atlas Flex or Dedicated tiers.
- Do not upgrade Render compute or add persistent disks.
- Do not enable AI credit overages, API paid usage or auto-reload.
- Do not use paid fonts, paid icon packs, paid analytics, paid database add-ons or trial-only services that convert to paid.
- If the free plan changes or is unavailable, prefer local execution over payment.
- Record the provider plan and date checked in the README; do not promise a free tier will remain unchanged forever.

---

# 15. Code0 evidence plan and Antigravity handoff

The company explicitly requires Code0 usage to assist with application understanding, component development, API creation, database integration, debugging, refactoring or testing. Code0 usage must be real and documented.

## 15.1 Important integration note

As checked on 17 December 2026, CodeZero's official documentation lists Claude Code, Codex, GitHub Copilot and Cursor as supported coding-agent integrations. Antigravity is not listed among these supported agents. Therefore:

- Use Code0 for local repository understanding, Code Graph, Feature Mapping, Git history and its Planned workflow with a supported free agent where the installed version permits it.
- Use Antigravity separately as the main builder in the same local repository.
- Exchange context through committed Markdown files in `docs/` and the definitive build specification.
- Never claim Antigravity was invoked from Code0 unless the product officially supports that integration in the installed version.
- Never let both agents edit the same files concurrently. Finish a phase, commit, pause one agent, then run the other.

## 15.2 Hour-1 smoke test and quota budget

Before writing application code, complete this 15–30 minute proof:

1. Install CodeZero, sign in, add the `sealdiff` repository and confirm indexing completes.
2. Connect one supported coding agent that is already available on a free plan. CodeZero does not include the provider's quota; confirm the provider and remaining allowance.
3. Run the single prompt in Section 18.1 as Mission 1 and as the Hour-1 smoke test. Do not send a separate setup or exploratory prompt. Confirm a real response arrives and record the provider quota before/after. The prompt must cover the privacy invariants, the P0-A/P0-B boundary (with P0-B mandatory), and the six-collection MongoDB design.
4. After reviewing and approving the result in CodeZero Planned mode, use its Git panel to commit any genuine CodeZero-created implementation-plan/documentation change. Inspect the commit body with `git log -1 --format=%B` and verify the expected `Co-authored-by: Code-Zero <codezero@frigga.cloud>` trailer only if CodeZero actually created that change. If Mission 1 produces no file change, do not manufacture a trailer; record a genuine later CodeZero-assisted change through the Git panel instead.
5. If the prompt or Git-panel commit path is unavailable, stop and resolve it before relying on CodeZero for later evidence. Do not fabricate the trailer or add it manually to commits that CodeZero did not create.

Budget the connected agent's free allowance for exactly five agent prompts total, one per mission below. The Section 18.1 prompt is Mission 1 and is also the Hour-1 smoke test; do not use a sixth prompt or a separate setup prompt. Code Graph, Git Tree, repository browsing and feature views do not require agent turns and should be used freely. Keep the CodeZero allowance separate from Antigravity's allowance.

## 15.3 Five genuine Code0 activities

The five activities below are the entire planned CodeZero agent budget. Mission 1 is also the Hour-1 smoke test; do not add a separate exploratory prompt. Antigravity handles bulk implementation between these focused CodeZero reviews.

| Activity | Actual use | Independent verification |
|---|---|---|
| 1. Hour-1 requirement and architecture review | Use the single Section 18.1 prompt in CodeZero Planned mode. It is simultaneously the tool smoke test and the first documented mission. After owner approval, save the reviewed plan through the approved CodeZero task if it supports that action. | Check the plan against the specification, especially six MongoDB collections and mandatory P0-B. Record quota before/after. Verify a Git-panel co-author trailer only for a genuine CodeZero-created file change; do not fabricate one. |
| 2. Trace the implemented upload and API flow | After Antigravity builds the first vertical slice, use Feature Mapping / Code Graph to trace file selection → local parser → HMAC → safe payload → snapshot API → MongoDB → matrix; include the gate API contract where applicable. | Follow the same path in source and with debugger/DevTools; inspect request bodies and database records; record any incorrect mapping. |
| 3. Find rule-engine and gate edge cases | Ask CodeZero for missing/duplicate/placeholder/match/differ, stale snapshot, wrong-key, fail-closed and CLI exit-code edge cases. | Calculate expected results manually and write/execute table-driven tests; verify PASS/HOLD/error exit codes. |
| 4. Security review | Ask it to inspect key handling, raw-value leakage, logs, auth ownership, CI token handling, CSP and payload schema with file/line references. | Reproduce each accepted concern with a test or direct inspection; reject false positives. |
| 5. Debug/refactor one real issue | Use it on a genuine parser, browser privacy, snapshot or gate/CLI defect discovered during implementation. | Record reproduction, failing output, exact fix, CodeZero Git-panel commit when CodeZero changes files, and passing regression test. |

When CodeZero itself or its connected agent creates a real code/documentation change, use the CodeZero Git panel to review and commit that change. The current Frigga FAQ states that commits made from CodeZero's Git panel carry the `Co-authored-by: Code-Zero <codezero@frigga.cloud>` trailer. Verify the trailer in the actual Git commit. This trail does not apply automatically to Antigravity commits; never add it to those commits or manufacture AI attribution.

For every activity save:

- Date and Code0 mode.
- Exact prompt.
- What Code0 proposed.
- What you independently checked (command / file / test and result).
- What you accepted or rejected, and why.
- Commit hash; for CodeZero Git-panel commits, verify the co-author trailer in the commit body.
- Genuine screenshot of the Code0 activity.

Do not invent a bug, interaction, screenshot or test result. A meaningful rejected suggestion demonstrates engineering judgement.

## 15.4 Handoff files

Keep these project documents in the repository:

```text
docs/
├── PLAN.md                  # this specification in Markdown
├── ARCHITECTURE.md
├── THREAT_MODEL.md
├── TESTING.md
├── LIMITATIONS.md
├── CODE0_LOG.md
└── adr/
    ├── 001-hmac-over-plain-hash.md
    ├── 002-values-stay-client-side.md
    └── 003-single-express-deployment.md
```

Do not put interview notes, private strategy or credentials in a public repository. If a document is private, keep it outside the repo or explicitly exclude it. `PLAN.md` should be public only if it contains no private notes or secrets; otherwise keep the public implementation summary in README and the complete prompt locally.

---

# 16. GitHub, CI, deployment and submission

## 16.1 Git discipline

Use small, reviewable commits:

```text
chore: initialise sealdiff npm workspaces
feat(core): add dotenv parser and local metadata flags
feat(core): add project HMAC seals and key verifier
feat(core): implement deterministic environment rule engine
feat(api): add auth and project ownership
feat(api): persist immutable sealed snapshots
feat(web): add key setup and Glass Envelope preview
feat(web): add environment matrix and finding drawer
feat(gate): add project-scoped CI token and gate evaluation
feat(cli): add sealdiff check command and exit codes
test(security): add end-to-end privacy canary
fix: <specific regression>
docs: document threat model, Code0 evidence and limitations
```

Never commit `.env`, real keys, access tokens, test logs containing values or personal secrets. Commit synthetic `.env.example` fixtures only. For genuine CodeZero-assisted changes, review and commit through CodeZero's Git panel so its documented co-author trailer is preserved; inspect the trailer after commit. Antigravity commits remain attributed to their actual author unless that tool explicitly provides its own attribution.

## 16.2 CI checks

Every pull request / push should run:

1. `npm ci`
2. `npm run lint`
3. `npm run test`
4. `npm run build`
5. Core coverage report.
6. Playwright canary on the main branch or a dedicated security workflow.

Use GitHub Actions standard hosted runners on the public repository. Do not add paid third-party CI actions.

## 16.3 Deployment

Preferred optional demo topology:

- MongoDB Atlas Free cluster.
- One Render Free web service.
- Express serves `apps/web/dist` and `/api/v1` from the same origin.
- Configure `MONGODB_URI`, `JWT_SECRET`, `NODE_ENV=production`, `APP_ORIGIN` and `PORT` as host environment variables.
- Never place these values in GitHub source or screenshots.
- Set trust proxy correctly for secure cookies when deployed behind Render.
- Include a health endpoint and database readiness check.

If a cloud free plan is unavailable, submit a local-run demo plus a video. A cloud deployment is a bonus; correct functionality and honest documentation are more important.

## 16.4 README order

1. Product name and one-line promise.
2. Demo GIF / screenshots, live demo URL if available, CI badge.
3. “Check the privacy claim yourself” — DevTools steps.
4. Problem and core features.
5. Privacy architecture and data-flow diagram.
6. What the server learns / never receives table.
7. Threat model and limitations.
8. Technology stack.
9. Repository structure.
10. Installation and environment variables.
11. Run frontend/backend locally.
12. Seed / sample workflow.
13. Test commands and actual test results.
14. **CLI installation and usage** — include the required `sealdiff check` command, examples for PASS/HOLD/error and exit codes; do not describe it as optional.
15. **MongoDB engineering deep dive** — explicitly list the six collections (`users`, `projects`, `snapshots`, `rules`, `apiTokens`, `waivers`) and mark any P1/unimplemented collection honestly; show the latest-snapshot aggregation pipeline; provide a table of compound and unique indexes; explain demo-only TTL expiry; show the `npm run db:indexes` command; and state that snapshot history is append-only/immutable through the API (not a WORM ledger against a database administrator).
16. **AI-assisted development disclosure:** explicitly state that Antigravity was the primary implementation agent for the bulk of the frontend, backend, shared core, MongoDB integration, CLI and test work (name the actual plan/model used and date checked). State that CodeZero was used for the five targeted, documented engineering missions in `docs/CODE0_LOG.md`, not as the bulk builder. Explain what the developer independently verified, and include genuine CodeZero Git-panel co-author evidence only for commits actually created through that panel. Never attribute Antigravity work to CodeZero.
17. Known limitations and future improvements.

The README must include a short, truthful AI-development statement similar to: “Antigravity was the primary implementation agent for the bulk of this project. CodeZero was used for five focused engineering activities documented in `docs/CODE0_LOG.md`: architecture review, upload/API tracing, rule/gate edge-case analysis, security review, and debugging/refactoring. All generated changes were reviewed and independently tested by the developer. Tool plans/models and dates are recorded accurately.” Replace this example with the actual tools, model names and usage that occurred; do not claim work that was not performed.

## 16.5 90-second demo script

| Time | Show |
|---|---|
| 0–10 sec | Problem: config drift breaks production |
| 10–25 sec | Create/unlock project; show key is loaded only in this tab |
| 25–40 sec | Select local/staging/production fixtures; show Glass Envelope exact outgoing payload |
| 40–55 sec | Show HOLD findings and matrix; open Network tab and verify no canary values/project key in requests |
| 55–70 sec | Upload fixed production fixture; demonstrate PASS |
| 70–82 sec | Run the mandatory CLI gate against bad and fixed fixtures; show exit 1 and exit 0, plus exit 2 for an evaluation failure if practical |
| 82–90 sec | Show genuine Code0 plan/review and the verification you performed |

Record with OBS Studio. Keep a GIF and screenshots in the public repo. Avoid exposing real credentials in the recording.

## 16.6 Submission email template

```text
Subject: Assignment Submission — Sealdiff (MERN)

Hello,

Please find my submission for the MERN technical assessment.

Project: Sealdiff — privacy-first environment configuration comparison and release gating.
GitHub repository: <public repository URL>
Live demo: <URL, if available>
Demo video: <URL>

The README includes setup instructions, architecture, testing results, known limitations and my documented Code0 development activities.

Thank you for the opportunity.

Regards,
<Your name>
```

---

# 17. Interview preparation

Be ready to explain these without reading the README.

| Question | What a strong answer must cover |
|---|---|
| Why HMAC instead of SHA-256? | Low-entropy values can be guessed against plain hashes; HMAC requires a secret project key. |
| Why not encrypt the values? | Comparison needs equality, not recovery. Not storing values is a smaller exposure surface than storing reversible ciphertext. |
| Does the server know whether a value equals another? | Yes, for the same variable in the same project, equal HMAC seals reveal equality. It cannot read the underlying value. |
| What can the server still learn? | Names, environment/snapshot structure, equality patterns, boolean flags and timestamps. |
| Can the backend prove that `PLACEHOLDER` is correct? | No. The raw value is local; the flag is client-attested. The server independently checks seal relationships and missing state. |
| What if the JavaScript is compromised? | It could steal in-memory values/key. CSP and no third-party code reduce risk, but a compromised first-party server can still serve altered JS. |
| What if the user loses the project key? | It cannot be recovered. The user must re-upload environments under a new project/key; no backdoor exists. |
| How are projects isolated? | Every resource query is scoped by owner; another user's resource returns 404; integration tests cover it. |
| What does fail closed mean? | Missing target snapshot, invalid key/context or gate evaluation error cannot produce success. CLI error exit is non-zero. |
| How is CLI privacy preserved? | File read/parse/seal occurs on the runner; only names, seals and local flags are sent. Key/token are never printed. |
| What did Code0 do? | Describe only the genuine logged tasks, decisions accepted/rejected and tests personally run. |
| What would change at 10× scale? | Pagination/history compaction, caching matrix results, background processing, stronger audit/observability and moving beyond free hosting. |

Before submission, close the AI tools and draw the upload and gate flows from memory. Then change one rule and its test by hand.

---

# 18. Copy-ready AI prompts

Use these prompts one phase at a time. Do not paste one giant “build everything” command and allow unlimited edits.

## 18.1 Code0 — initial understanding and plan

```text
I am building Sealdiff for a MERN technical assessment. The definitive specification is docs/PLAN.md.

Work in Planned mode. Do not change source files yet.

Read the specification and report:
1. Your understanding of the privacy invariants and threat model.
2. The six MongoDB collections, latest-snapshot aggregation, index strategy and demo-only TTL rules.
3. The package/module architecture and dependency boundaries.
4. The exact order of implementation phases, with P0-A followed by mandatory P0-B release gate/CLI; do not demote the CLI to optional scope.
5. Any ambiguity, contradiction or technical risk in the specification.
6. The tests that prove the privacy boundary, MongoDB operations and release-gate/CLI claims.
7. Which tasks you can genuinely assist with inside CodeZero and which are assigned to Antigravity as the primary bulk implementation agent.

This is Mission 1 and the Hour-1 CodeZero smoke test; do not spend a separate prompt on setup. Do not weaken the privacy boundary or invent product capabilities. Save a concise reviewed plan in docs/IMPLEMENTATION_PLAN.md only after I approve it. If CodeZero creates or modifies that file, use the CodeZero Git panel for the commit and verify the actual co-author trailer; never manufacture attribution.
```

## 18.2 Antigravity — project handoff and architecture review

```text
You are the primary implementation engineer for Sealdiff.

Read docs/PLAN.md and every available document in docs/. This specification is the source of truth.

Before editing files:
1. Summarise the product and its privacy invariants.
2. Inspect the existing repository and identify what already exists.
3. Validate the Node/runtime and dependency compatibility using current official package documentation.
4. Present the proposed file changes for Phase 0 only.
5. List commands and tests that will prove Phase 0 is complete.
6. Confirm that every planned tool and service is free to use, or identify a local fallback.

Do not implement the entire app in one operation. Do not add unapproved scope. Never send or log raw environment values or the project key. Never claim a test passed unless you ran it. Wait for my approval before Phase 0 changes.
```

## 18.3 Phase prompts

### Phase 0 — Skeleton

```text
Implement only Phase 0 from docs/PLAN.md: npm workspaces, Node version pin, React/Vite shell, importable Express app, /health, central error handler, env validation, lint/test/build scripts, .gitignore, .env.example and public-repo GitHub Actions CI. Do not build product screens or models yet. Run all Phase 0 checks and show actual outputs. Stop when the phase exit condition is met.
```

### Phase 1 — Shared core

```text
Implement only packages/core: dotenv-compatible parsing, local duplicate/source metadata, flags, project-key decoder, keyCheck, HMAC seals and deterministic rule engine. Add tests before or alongside each function. Include browser Web Crypto vs Node createHmac known-answer tests, parser differential tests and every rule-table case. Do not add Express or React logic to core. Target 90% line coverage for this package. Stop when the sample fixtures produce the exact expected PASS/HOLD findings.
```

### Phase 2 — API and MongoDB

```text
Implement authentication, project/environment models, one-time keyCheck initialisation, immutable snapshot storage, rules, matrix endpoint and strict Zod validation. Enforce project ownership in every query. Reject all raw value/file/key fields and unknown request properties. Do not add file upload middleware. Add Supertest integration tests for authentication, ownership, forbidden fields, validation, snapshots and matrix results. Stop when all tests pass.
```

### Phase 3 — Browser workbench

```text
Implement the React screens from docs/PLAN.md: auth, project list, one-time key setup/unlock, environments, Glass Envelope, matrix, findings drawer and rule editor. File parsing and sealing must happen in browser memory using packages/core. Before upload, display the exact outgoing safe payload. Do not use FormData or send file text. Do not persist the project key in browser storage. Add loading, empty, error, offline and expired-session states. Stop when all three sample fixtures produce the expected matrix and PASS/HOLD states.
```

### Phase 4 — Privacy and security proof

```text
Implement the Playwright privacy canary and API negative tests. Capture every request URL, header and body during the sample workflow. Assert that no canary secret or project key appears. Assert the project key is absent from localStorage, sessionStorage, IndexedDB and cookies. Verify that forbidden payload fields receive HTTP 400. Test CSP and same-origin behaviour. Demonstrate the test harness fails under a controlled test mutation, then revert and rerun green. Do not weaken an assertion to make tests pass.
```

### Phase 5 — Gate and CLI

```text
Implement P0-B only after P0-A is green. Add project-scoped random CI tokens stored only as SHA-256 hashes, token revocation, GET /gate/context, POST /gate/check and apps/cli sealdiff check. CLI reads the file locally, verifies keyCheck locally, seals locally and sends only safe metadata. Use exit codes 0 PASS, 1 HOLD, 2 evaluation error. Do not put key or token in CLI arguments. Add tests for bad, fixed, wrong-key, revoked-token and network-error cases. CI must fail for every non-zero exit code.
```

### Phase 6 — Final review and shipping

```text
Act as a strict reviewer. First report bugs, privacy violations, auth/ownership gaps, dependency risks, dead code, missing tests, accessibility issues and README claims not supported by the implementation. Cite exact files/lines. Do not fix anything until I approve the ranked list. Then fix one issue per small commit and add regression tests. Finish with a fresh-clone test, production build, complete test run, docs review, screenshots and demo readiness. Report actual command outputs and incomplete items honestly.
```

---

# 19. Final project-owner checklist

## Before building

- [ ] Confirm the actual assignment deadline from the original email.
- [ ] Create the public GitHub repository `sealdiff`.
- [ ] Install VS Code and Code0; sign into Code0.
- [ ] Install Antigravity and confirm its individual free quota is active.
- [ ] Create the project folder and put this plan at `docs/PLAN.md`.
- [ ] Confirm local Node 26 and Git are installed.
- [ ] Complete the Hour-1 CodeZero smoke test: first prompt works, agent free quota is known, and a Git-panel commit trailer is verified.
- [ ] Run the live `npm view` package/engine/peer-dependency preflight and save the output plus the final selected package versions/compatibility rationale to `docs/PACKAGE_COMPATIBILITY.md`.
- [ ] Decide local MongoDB first; Atlas Free is optional.
- [ ] Set up `.gitignore` before any real `.env` file exists.

## During development

- [ ] Review each phase plan before implementation.
- [ ] Commit after each verified phase.
- [ ] Do not let Code0 and Antigravity edit the same files simultaneously.
- [ ] Run tests yourself; record actual output.
- [ ] Save genuine Code0 prompts, screenshots, accepted/rejected suggestions and commit hashes.
- [ ] Check the browser Network tab after each upload implementation change.
- [ ] Never paste real environment values into an AI prompt or public issue.

## Before submission

- [ ] Complete all P0-A criteria.
- [ ] Complete P0-B: release-gate API, working `sealdiff check` CLI, exit-code tests and basic CI workflow. These are mandatory for a complete submission; if incomplete, label the submission partial.
- [ ] Run lint, tests, production build and canary.
- [ ] Fresh clone works using README instructions.
- [ ] No real `.env`, key, token or password in Git history.
- [ ] README contains architecture, threat model, tests, limitations, an honest Antigravity-primary / CodeZero-targeted AI-workflow disclosure, and 3–5 genuine CodeZero activities.
- [ ] README explicitly explains all six MongoDB collections, latest-snapshot aggregation, compound/unique indexes, demo TTL expiry and immutable snapshot history; P1/unimplemented pieces are labelled honestly.
- [ ] Capture 90-second demo and screenshots.
- [ ] Check public repo and optional hosted demo from a signed-out browser.
- [ ] Submit before hour 66 if possible.

**Definition of success:** a reviewer can understand the problem, run the application, reproduce a production HOLD, inspect the outgoing payload, verify that the sample secrets and project key never appear in network traffic, upload the fixed fixture to get PASS, inspect the tests and understand the limitations — all without paying for any tool or service.

---

# 20. Current references checked on 17 December 2026

These pages are used to confirm tool behaviour and free-tier constraints. Re-check before account creation because provider plans and quotas may change.

1. [Frigga CodeZero product and FAQ](https://www.frigga.cloud/codezero) — what CodeZero is, free extension, supported agents and local indexing.
2. [CodeZero install and connect guide](https://www.frigga.cloud/docs/code0/install-and-connect) — VS Code requirement and agent setup.
3. [Frigga CodeZero/Vörr FAQ (updated 15 Dec 2026)](https://www.frigga.cloud/faq) — supported agents, Planned mode and Git evidence.
4. [CodeZero VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=frigga.code0) — extension listing.
5. [Google Antigravity plans](https://antigravity.google/docs/plans/) — individual free quota and overage controls.
6. [Google Antigravity pricing](https://antigravity.google/pricing/) — individual $0 plan and baseline weekly quota.
7. [GitHub Copilot plans](https://github.com/features/copilot/plans) and [usage limits](https://docs.github.com/en/copilot/concepts/billing-and-usage/individuals/usage-limits) — verify the current Free allowance and ensure paid usage is disabled.
8. [MongoDB Atlas Free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) — 0.5 GB storage and throughput constraints.
9. [MongoDB Atlas Free pricing](https://www.mongodb.com/pricing) — current $0 plan.
10. [Render free services](https://render.com/docs/free) — spin-down, ephemeral filesystem and monthly instance-hour limits.
11. [GitHub-hosted runner reference](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) — standard hosted runners for public repositories.
12. [Node.js release schedule](https://github.com/nodejs/Release) — Node 26 Active LTS status as of the date checked.
13. [npm `view` command](https://docs.npmjs.com/cli/view/) — live registry lookup for current version, engines and peer dependencies.
14. [Vite Node.js compatibility](https://vite.dev/guide/) — minimum supported Node versions.
15. [Vitest 5 migration guide](https://vitest.dev/guide/migration/) — Vite and Node minimums for Vitest 5.
16. [Mongoose 9 migration guide](https://mongoosejs.com/docs/migrating_to_9.html) and [MongoDB server compatibility](https://mongoosejs.com/docs/compatibility.html) — Node and MongoDB server compatibility.
17. [Express version support](https://expressjs.com/en/support/) — Express 5 minimum Node version and support status.
18. [bcryptjs on npm](https://www.npmjs.com/package/bcryptjs) — zero-dependency pure-JavaScript bcrypt implementation and performance trade-off.
19. [mongodb-memory-server on npm](https://www.npmjs.com/package/mongodb-memory-server) — test MongoDB binary runner; validate its current release and server binary choice.
20. [MongoDB TTL index documentation](https://www.mongodb.com/docs/manual/core/index-ttl/) — TTL indexes are single-field and background cleanup is asynchronous.

---

**END OF SPECIFICATION — SEALDIFF**
