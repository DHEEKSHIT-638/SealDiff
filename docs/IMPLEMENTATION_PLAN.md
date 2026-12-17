# Sealdiff — Corrected Implementation Plan

**Project:** Sealdiff — Privacy-first environment configuration comparison and release gating  
**Assessment:** Frigga Cloud Labs MERN technical assessment  
**Required stack:** MongoDB, Express.js, React.js, Node.js  
**Budget:** ₹0 — free software, free plans and local fallbacks only  
**Delivery target:** Complete P0-A and mandatory P0-B by hour 60–66 of the original 72-hour assessment window; preserve the remaining time as contingency.  
**Document status:** Developer-prepared corrected implementation plan. This document is not evidence that implementation has started or that any tests have passed.

> **Source of truth:** `docs/PLAN.md` (the definitive Sealdiff Engineering Specification). If this plan and `PLAN.md` differ, follow `PLAN.md` and record the discrepancy for human review. This document translates the specification into an implementation sequence; it does not redefine the product.

---

## 0. Purpose, context and success criteria

### 0.1 Problem

Configuration drift between Local, Staging and Production can cause deployment failures. Developers need to identify missing variables, placeholders, localhost URLs, inconsistent values, accidental shared secrets and other configuration risks without sending sensitive `.env` values to a comparison service.

### 0.2 Product response

Sealdiff parses configuration files locally in the browser or CLI, derives safe metadata and project-scoped HMAC-SHA-256 seals, and sends only variable names, seals, approved boolean flags and limited metadata to the backend. The backend stores snapshots and rules, calculates the latest environment matrix and returns a PASS/HOLD verdict. The P0-B CLI uses the same shared core as the browser and can be used in CI before a deployment.

**Product promise:** Find the configuration difference that could break production, without sending anyone your secrets.

### 0.3 Intended users

- Developers managing configuration across multiple environments.
- DevOps and CI teams validating candidate configuration before deployment.
- Security-conscious teams that need a demonstrable privacy boundary.

### 0.4 Goals

1. Deliver a functional MERN application, not a static UI prototype.
2. Keep raw `.env` values and project-key material local to the browser or CLI process.
3. Make the exact outgoing payload visible before upload through Glass Envelope.
4. Persist only allowed metadata, HMAC seals, snapshots, rules and operational metadata.
5. Produce deterministic findings and fail-closed PASS/HOLD decisions.
6. Ship the P0-A privacy foundation and the mandatory P0-B release gate and CLI.
7. Demonstrate the privacy claim with automated tests and a reproducible manual workflow.
8. Document architecture, MongoDB design, tests, limitations and genuine Code0 usage.

### 0.5 Explicit non-goals

- A vault or complete secrets manager.
- Storing, encrypting, synchronising, retrieving or recovering raw secrets.
- Cloud provider, Kubernetes, Vault, Doppler or Infisical integrations.
- Executing deployments.
- Complex organisation administration, invitations or multi-tenant roles.
- Email delivery or password-reset workflow.
- Server-side `.env` file uploads or raw file storage.
- Key recovery or key rotation UI in the first release.
- AI-generated security decisions or an external LLM API inside the product.
- Paid hosting, paid model calls, usage-based services or paid dependencies.

### 0.6 Definition of a successful assessment submission

A reviewer can clone the public repository, follow the README, run the MERN application, create/unlock a project, compare synthetic environments, inspect the exact safe payload, reproduce a Production HOLD, correct the fixture and obtain PASS, run the `sealdiff check` CLI, inspect its exit codes, run the tests and understand the threat-model limitations. The privacy canary must show that synthetic raw values and the project key never appear in browser network requests. Both P0-A and P0-B must be complete for the project to be described as complete.

---

## 1. Delivery priorities and release policy

The project has two mandatory milestones and one optional tier. Do not start P1 until every P0-A and P0-B acceptance criterion is green.

### 1.1 P0-A — Product and privacy foundation (mandatory)

- MERN workspace and one Express service serving the built React application in production.
- Registration, login, logout and current-user retrieval.
- Project creation, default environments and owner isolation.
- One-time key-check setup and local key unlock/verification.
- Browser-only `.env` parsing, local flags and HMAC sealing.
- Glass Envelope exact-payload preview.
- Append-only safe snapshot storage.
- Latest-snapshot environment matrix and deterministic rule engine.
- Custom per-variable `any`, `match` and `differ` rules.
- Strict API schemas that reject raw-value, file and project-key fields.
- Core unit tests, API integration tests and browser privacy canary.
- README, architecture, threat model, testing and limitations documentation.

### 1.2 P0-B — Signature release gate and CLI (mandatory)

- Project-scoped CI token creation, one-time bearer-token display, hash-at-rest and revocation.
- Token-scoped `GET /gate/context` and `POST /gate/check` endpoints.
- Shared browser/Node core package with identical parser, flag, key-check and seal logic.
- `sealdiff check` command reading a candidate file locally.
- Exit codes: `0 = PASS`, `1 = HOLD`, `2 = could not safely evaluate`.
- Minimal GitHub Actions example that fails on every non-zero result.
- Tests for passing candidate, blocking candidate, wrong key, invalid/revoked token and network/API failure.

**P0-B is not optional.** If time becomes tight, reduce P1 and visual polish first. If the gate or CLI is incomplete at submission, label the project incomplete and describe the remaining work honestly.

### 1.3 P1 — Only after P0-A and P0-B are green

- Finding-specific, self-lapsing waivers.
- Snapshot-history screen and visual comparison.
- One-click demo onboarding.
- Advanced CLI convenience features and reusable GitHub Action wrapper.
- Non-essential animations and visual polish.

**Cut order:** waivers first; snapshot-history UI second; animations/polish third; demo shortcut fourth; advanced CLI conveniences fifth. Do not cut append-only snapshot storage or latest-snapshot aggregation; both are required by P0-A and P0-B.

---

## 2. Architecture and package boundaries

### 2.1 Architecture decision

Use a modular monorepo with npm workspaces and JavaScript ES modules with JSDoc. Keep a single Express service. The `core` package contains deterministic parsing, cryptographic and rule logic and is shared by the browser and CLI. The API imports only server-safe schemas and comparison logic; it never receives the project key or raw values.

### 2.2 Repository layout

```text
sealdiff/
├── apps/
│   ├── web/
│   │   └── src/
│   │       ├── app/                 # routes, providers, app shell
│   │       ├── components/          # dialogs, buttons, tables, status labels
│   │       ├── features/            # auth, projects, environments, matrix, rules, tokens
│   │       ├── hooks/
│   │       ├── lib/                 # API client and in-memory key state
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
│   │       ├── app.js               # importable Express app for Supertest
│   │       └── server.js            # connects DB and listens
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
│   ├── local.env.example
│   ├── staging.env.example
│   ├── production.env.example
│   └── production-fixed.env.example
├── e2e/
├── docs/
│   ├── PLAN.md
│   ├── IMPLEMENTATION_PLAN.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE_DESIGN.md
│   ├── THREAT_MODEL.md
│   ├── TESTING.md
│   ├── LIMITATIONS.md
│   ├── PACKAGE_COMPATIBILITY.md
│   ├── CODE0_LOG.md
│   ├── PACKAGE_PREFLIGHT.txt
│   ├── evidence/
│   └── adr/
├── .github/workflows/ci.yml
├── .env.example
├── .gitignore
├── .nvmrc
├── package.json
└── package-lock.json
```

### 2.3 Dependency boundaries

| Package | May import | Must not import |
|---|---|---|
| `packages/core` | Node built-ins where applicable, Web Crypto-compatible abstractions, parser utilities | Express, React, Mongoose, Zod, CLI-only UI libraries |
| `apps/api` | `packages/core`, Express, Mongoose, Zod, bcryptjs, Helmet, rate limiter | React or Vite runtime modules |
| `apps/web` | `packages/core`, React, React Router, TanStack Query, UI utilities | Express, Mongoose, server secrets |
| `apps/cli` | `packages/core`, Node built-ins, minimal CLI argument parser | Express, React, Mongoose |

Routes translate HTTP and call services. Services implement application use cases. Models define persistence and indexes. Core contains pure deterministic logic. `app.js` must be importable without opening a port so Supertest can test it.

### 2.4 Runtime and package selection

- Target Node.js 26 Active LTS as of 17 December 2026, subject to the actual local runtime and live compatibility checks. If the developer's machine is on Node 24 LTS and all required engines/peer dependencies and CI checks pass, it is acceptable to use Node 24 instead. Choose one runtime line and pin it consistently in `.nvmrc`, package metadata and CI; do not mix versions silently.
- Use React + Vite + React Router + TanStack Query.
- Use Express 5 + Mongoose + Zod + Helmet + express-rate-limit.
- Use `bcryptjs` with asynchronous `hash`/`compare`, initially cost 12 and benchmarked locally.
- Use Vitest, Supertest, MongoDB Memory Server and Playwright.
- Use npm workspaces; commit `package-lock.json`; use `npm ci` for clean installs and CI.
- Do not hardcode old major versions from this plan. The live npm registry and compatibility checks decide exact stable versions.

### 2.5 Mandatory package preflight

Before installing project dependencies, run `npm ping` and use `npm view` from the actual Windows PowerShell terminal for React, React DOM, Vite, its React plugin, React Router, TanStack Query, Express, Mongoose, Zod, bcryptjs, Helmet, express-rate-limit, cookie-parser if selected, Vitest, Supertest, MongoDB Memory Server and Playwright.

Review `version`, `engines`, `peerDependencies`, relevant dependencies, release status and migration notes. Check the complete tuple: Node + Vite + React plugin + Vitest + Mongoose + Express + MongoDB Memory Server + selected MongoDB server binary. Avoid alpha, beta, canary, RC, nightly and `next` tags. If registry lookup fails, do not invent versions; retry when connectivity works or continue local setup without installing packages.

After installation, run:

```powershell
npm ls --all
npm explain vite mongoose mongodb-memory-server express
npm run lint
npm test
npm run build
```

Resolve relevant invalid peer/dependency warnings. Pin selected versions in the lockfile. Do not hand-edit `package-lock.json`.

---

## 3. Security and privacy invariants

These invariants are non-negotiable and must be enforced by code and tests.

1. Raw `.env` values are parsed only in the browser or CLI process.
2. Raw values never appear in HTTP request bodies, query strings, headers, URLs, telemetry, logs or error messages.
3. The project key is never sent to the backend.
4. The project key is never persisted by the application in localStorage, sessionStorage, IndexedDB, cookies, URLs, logs or server files.
5. The original `.env` file, filename, path, source lines and parse excerpts are not uploaded.
6. Server request logging must not serialize request bodies, cookies, authorization headers or candidate metadata containing sensitive material.
7. Error responses and logs must not contain values, raw lines, key material or request bodies.
8. Zod objects are strict; reject `value`, `raw`, `secret`, `contents`, `content`, `file`, `fileName`, `path`, `fileContent`, `projectKey` and every unknown property where not explicitly allowed.
9. Production frontend makes no third-party script, font, analytics or telemetry requests.
10. Playwright privacy canary captures every request during the demo workflow and fails if a synthetic raw secret or project key appears.

### 3.1 Server-visible metadata

The server may learn variable names, environment names, snapshot presence, HMAC seals, safe boolean flags, duplicate-key metadata, rules, owner/actor IDs, timestamps, snapshot size, equality patterns for the same variable in the same project, and PASS/HOLD results.

The server must never receive raw values, the project key, original files, full file paths, source lines, value prefixes/lengths or reversible encrypted copies of values.

### 3.2 Client-attested flags

The browser/CLI derives `empty`, `placeholder`, `localhost`, `whitespace` and `hashCut` locally. The server can validate their types and shape but cannot independently verify them without receiving raw values. Treat these as client-attested metadata. The server can independently compare seals, detect missing names, evaluate `match`/`differ`, and determine whether the target environment has a snapshot.

Document the limitation clearly: a modified client or malicious CI runner can falsify locally derived flags. Sealdiff is designed to catch accidental configuration drift in the normal reviewed workflow; it is not remote attestation against a malicious project owner or compromised runner.

### 3.3 Security controls

- Hash passwords with `bcryptjs` asynchronous APIs; never store plaintext passwords.
- Use a signed JWT in an `httpOnly`, `SameSite=Strict` cookie; `Secure` in production; sensible expiry. React must not read the cookie.
- Same-origin deployment: Express serves the built frontend and `/api/v1`. Use a Vite proxy only in development.
- Validate `Origin` on state-changing cookie-authenticated requests.
- Use Helmet and restrictive production CSP. Do not use `unsafe-eval` in production.
- No remote fonts, analytics, Sentry, chat widgets or external scripts.
- Rate-limit registration and login.
- Limit JSON bodies to 100 KB. Enforce file-size limits locally before parsing.
- Use strict Zod schemas; reject unknown fields and MongoDB operator objects.
- Never spread raw request objects into MongoDB queries or updates.
- Return generic authentication errors.
- Generate CI tokens from at least 32 random bytes; display once; store SHA-256 hash only; support revocation.
- `.env`, real configuration files, local keys and tokens must be ignored by Git. Commit only synthetic `.env.example` files.

---

## 4. Cryptographic contract — exact and shared

**Do not simplify or reinterpret these message formats.** The browser and CLI must call the same logical functions in `packages/core` and produce byte-for-byte identical results.

### 4.1 Project key

- Generate exactly 32 cryptographically random bytes in the browser using `crypto.getRandomValues(new Uint8Array(32))`.
- Encode as unpadded Base64URL with the version prefix `sdl1_`.
- On input, validate the prefix, decode Base64URL and require exactly 32 bytes.
- Never derive the project key from a password.
- Show the key once at project creation; explain that it cannot be recovered. Keep it in tab memory only. Do not put it in local/session storage, IndexedDB, cookies, URLs, logs or API requests.

### 4.2 Key-check verifier

Use the project ID in the versioned message. The exact message is:

```text
keyCheckMessage = UTF8("sealdiff:v1:keycheck\0" + projectId)
keyCheck = HMAC-SHA-256(projectKeyBytes, keyCheckMessage)
```

Encode the complete 32-byte digest as 64-character lowercase hexadecimal. No truncation and no Base64URL output.

The browser sends only this verifier once to `PUT /api/v1/projects/:projectId/key-check`. The server stores it once and changes project status from `key_setup_pending` to `ready`. The server never receives the key. On later unlock, the browser recomputes the verifier and compares it locally with the stored verifier. A mismatch blocks parsing, sealing, upload and gate use. Do not log the entered key or candidate verifier.

### 4.3 Value seal

For each parsed variable:

```text
sealMessage = UTF8(
  "sealdiff:v1:value\0" + projectId + "\0" + variableName + "\0" + parsedValue
)
seal = HMAC-SHA-256(projectKeyBytes, sealMessage)
```

Encode the complete digest as 64-character lowercase hexadecimal.

Rules:

- Variable names are case-sensitive and match `^[A-Za-z_][A-Za-z0-9_]{0,127}$`.
- Use the exact parsed variable name and exact parsed value. Do not trim, lowercase, normalise Unicode or otherwise mutate before HMAC.
- Encode message strings as UTF-8.
- Preserve the literal versioned domain tags and NUL separators exactly.
- Same project + same variable name + same parsed value yields the same seal across environments.
- Different variable names or projects yield different seals for the same raw value.
- Compare seals only for the same variable name within the same project.

### 4.4 Required core function signatures

```text
parseEnv(content) -> ParseResult
deriveFlags(entry, localSourceMetadata) -> Flags
decodeProjectKey(prefixedBase64UrlKey) -> Uint8Array
computeKeyCheck(projectKeyBytes, projectId) -> 64-char lowercase hex
computeSeal(projectKeyBytes, projectId, variableName, parsedValue) -> 64-char lowercase hex
buildSafeSnapshotPayload(entries, duplicates, source) -> SafePayload
evaluateRules(rules, environmentData) -> Finding[]
computeVerdict(findings, targetEnvironment) -> PASS | HOLD
computeSealGlyph(seal) -> deterministic visual glyph
```

The API must not import or call the project-key functions. It uses stored seals and allowed metadata only.

### 4.5 Cross-runtime verification

Use fixed synthetic test vectors: known 32-byte key, project ID, variable name and parsed value. Compare Web Crypto `crypto.subtle.importKey`/`crypto.subtle.sign` output with Node `createHmac('sha256', keyBytes)` output. Assert exact 64-character lowercase hexadecimal equality for key-check and value seals. Include tests proving different project IDs and variable names produce different seals.

---

## 5. Local parser and flag derivation

Parsing must happen entirely in the browser or CLI process. Use a well-known dotenv-compatible grammar and compare results against the selected `dotenv` parser version on a synthetic test corpus. If a wrapper is needed to preserve duplicate/source-format metadata, all raw source data remains local.

### 5.1 Parser requirements

- UTF-8 text and strip a leading BOM.
- Support LF and CRLF.
- Support optional `export ` prefix.
- Support single-quoted, double-quoted and unquoted values.
- Support escaped newlines and multiline quoted values according to the selected dotenv dialect.
- Preserve the exact parsed value returned by the parser for sealing.
- Match selected dotenv comment and whitespace semantics.
- Last duplicate occurrence wins; record duplicate name and count locally.
- Parse errors may include line number only, never the raw line or value.
- Never upload filename, path, raw file, raw line or parse excerpt.

### 5.2 Input limits

- File size: maximum 64 KB before parsing.
- Parsed variables: maximum 300 per environment snapshot.
- Variable name: maximum 128 characters.
- Parsed value: maximum 8 KB locally; never in request payload.
- Line length: maximum 8 KB.
- Environments per project: maximum 6.
- API JSON body: maximum 100 KB.

### 5.3 Flags

Each entry may contain only these boolean metadata flags:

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
- `placeholder`: trimmed lowercase value equals a known placeholder (`changeme`, `change_me`, `todo`, `xxx`, `replace_me`) or matches conservative documented patterns such as `your_<name>` or `<...>`.
- `localhost`: URL-like value parses to hostname `localhost`, `127.0.0.1` or `::1`; do not use broad substring matching.
- `whitespace`: quoted source value has intentional leading/trailing whitespace inside quotes; detect locally during parsing.
- `hashCut`: an unquoted `#` caused the parser to treat the remainder as a comment; this is heuristic and may be intentional.

Send duplicates separately as `{ name, count }`. `hashCut` and `whitespace` are heuristics, not definitive proof of a broken value. Label accordingly in the UI.

---

## 6. Deterministic rule engine and verdicts

Implement pure functions in `packages/core`. No Express, MongoDB, React or filesystem dependency. Backend uses the same server-safe comparison logic over names, seals and flags.

### 6.1 Defaults

- Each discovered variable is required in every configured environment by default unless overridden by a project rule.
- Default relation is `any`.
- Only environments with a latest snapshot are included in cross-environment comparisons.
- An environment with no snapshot shows “No file yet”. A target/protected environment with no snapshot is HOLD (fail closed).
- Custom rules may require a variable that has not appeared in any uploaded environment.

### 6.2 Findings

| Code | Trigger | Protected environment | Non-protected environment |
|---|---|---|---|
| `MISSING` | Required variable absent; or present in another uploaded environment under default required-everywhere rule | BLOCK | WARN |
| `EMPTY` | Local flag says parsed value is empty | BLOCK | WARN |
| `PLACEHOLDER` | Local flag says value matches placeholder rule | BLOCK | WARN |
| `LOCALHOST` | Local flag says URL points to localhost/loopback | BLOCK | No finding by default |
| `SHARED_SECRET` | Secret-like variable has same seal as an unprotected environment | WARN; BLOCK when explicit relation is `differ` | No finding by default |
| `MISMATCH` | Explicit relation is `match` and seals differ | BLOCK | WARN |
| `MUST_DIFFER` | Explicit relation is `differ`, seals are equal and variable is not secret-like | BLOCK | No finding by default |
| `HASH_CUT` | Local parser reports unquoted hash/comment ambiguity | WARN | WARN |
| `DUPLICATE_KEY` | Variable appears more than once in file | WARN | WARN |
| `WHITESPACE` | Quoted value contains leading/trailing whitespace | INFO | INFO |

Secret-like variable name pattern, case-insensitive: `SECRET|KEY|TOKEN|PASSWORD|PASSWD|PRIVATE|_URI$|DATABASE_URL`. It is a heuristic only.

### 6.3 Rule schema

```json
{
  "variableName": "JWT_SECRET",
  "requiredIn": ["<environment-id>", "<environment-id>"],
  "relation": "differ"
}
```

`relation` is exactly `any`, `match` or `differ`. `requiredIn` contains environment IDs belonging to the parent project. Rule changes require ownership and strict validation. A rule for an absent variable must still create a `MISSING` finding.

### 6.4 Verdict

```text
HOLD if target environment has no latest snapshot
HOLD if one or more unwaived BLOCK findings remain
PASS otherwise
```

P1 waivers may suppress only the exact finding fingerprint they were created for. Any relevant change in seal or finding state invalidates the waiver. Never let a waiver suppress another finding code or later value.

Sort findings deterministically by severity (`BLOCK`, `WARN`, `INFO`), variable name, then rule code.

---

## 7. MongoDB data model, indexes and aggregation

The intended completed schema contains six collections. Four are P0-A, `apiTokens` is P0-B and `waivers` is P1. Do not create a separate `environments` collection; environments are embedded in `projects`.

### 7.1 `users` — P0-A

```js
{
  _id,
  name,
  email,          // normalised lowercase, unique
  passwordHash,
  demoExpiresAt,  // seeded demo account only; BSON Date
  createdAt,
  updatedAt
}
```

Indexes: unique `{ email: 1 }`; TTL `{ demoExpiresAt: 1 }` with `expireAfterSeconds: 0` for seeded demo data only.

### 7.2 `projects` — P0-A

```js
{
  _id,
  ownerId,
  name,
  slug,           // normalised per-owner identifier
  status,         // key_setup_pending | ready
  keyCheck,       // 64 lowercase hex; null until one-time setup
  demoExpiresAt,  // seeded demo project only; BSON Date
  environments: [
    { _id, name, slug, order, protected }
  ],
  createdAt,
  updatedAt
}
```

Indexes:
- Unique `{ ownerId: 1, slug: 1 }`.
- `{ ownerId: 1, updatedAt: -1 }`.
- TTL `{ demoExpiresAt: 1 }`, `expireAfterSeconds: 0`, demo records only.

Default environments: `local` (not protected), `staging` (not protected), `production` (protected). Each embedded environment has `_id`, `name`, `slug`, `order`, `protected`. Names/slugs must be unique within a project. Limit to six environments.

### 7.3 `snapshots` — P0-A

```js
{
  _id,
  projectId,
  environmentId,  // references an embedded environment ID in parent project
  entries: [
    {
      name,
      seal,         // exactly 64 lowercase hex
      flags: { empty, placeholder, localhost, whitespace, hashCut }
    }
  ],
  duplicates: [{ name, count }],
  source,          // browser | cli
  createdBy,
  demoExpiresAt,   // seeded demo snapshot only; BSON Date
  createdAt
}
```

No raw value, original file, filename, path, source line or project key. Snapshots are append-only at the application API level: no update/delete route in P0; correction creates a new snapshot. This is not a WORM store or tamper-proof ledger against database administrators.

Indexes:
- `{ projectId: 1, environmentId: 1, createdAt: -1, _id: -1 }` for latest snapshot.
- TTL `{ demoExpiresAt: 1 }`, `expireAfterSeconds: 0`, demo records only.

### 7.4 `rules` — P0-A

```js
{
  _id,
  projectId,
  variableName,
  requiredIn: [environmentId],
  relation,        // any | match | differ
  demoExpiresAt,  // seeded demo rule only; BSON Date
  createdAt,
  updatedAt
}
```

Unique `{ projectId: 1, variableName: 1 }`; TTL `{ demoExpiresAt: 1 }`, `expireAfterSeconds: 0`, demo records only.

### 7.5 `apiTokens` — P0-B

```js
{
  _id,
  projectId,
  name,
  tokenHash,       // SHA-256 of random 32-byte bearer token; plaintext never stored
  scopes: ["gate:check"],
  allowedEnvironmentIds: [environmentId],
  createdBy,
  lastUsedAt,
  revokedAt,
  demoExpiresAt,   // seeded demo token only; BSON Date
  createdAt
}
```

Indexes: unique `{ tokenHash: 1 }`; `{ projectId: 1, revokedAt: 1 }`; TTL `{ demoExpiresAt: 1 }`, `expireAfterSeconds: 0`, demo records only.

**Token creation contract:** generate 32 random bytes, encode as an appropriate high-entropy bearer token, compute SHA-256 and store only the hash. Return the plaintext bearer token exactly once in the creation response alongside the opaque token record ID. Never display or return `tokenHash`; never be able to retrieve the plaintext token later. Management/revocation URLs use the opaque record ID, never the hash.

### 7.6 `waivers` — P1

```js
{
  _id,
  projectId,
  environmentId,
  variableName,
  findingCode,
  findingFingerprint,
  reason,
  createdBy,
  demoExpiresAt,   // seeded demo waiver only; BSON Date
  createdAt
}
```

Unique `{ projectId: 1, environmentId: 1, variableName: 1, findingCode: 1, findingFingerprint: 1 }`; TTL `{ demoExpiresAt: 1 }`, `expireAfterSeconds: 0`, demo records only. Do not ship broad or permanent waivers.

### 7.7 Demo TTL lifecycle

- Only seeded demonstration documents receive `demoExpiresAt`.
- Default retention is 30 days from seed creation; configurable through `DEMO_DATA_TTL_DAYS`.
- Create a single-field TTL index `{ demoExpiresAt: 1 }` with `expireAfterSeconds: 0` on each of the six collections.
- Normal user-created records omit `demoExpiresAt` and are not subject to demo cleanup.
- MongoDB TTL deletion is asynchronous. Application queries must treat `demoExpiresAt <= now` as expired even before physical cleanup.
- Never use TTL on `createdAt` for normal snapshots/tokens. Never promise second-exact deletion or test by sleeping a fixed duration.

### 7.8 Latest snapshot per environment aggregation

First verify the authenticated user owns the parent project. Then run the aggregation with deterministic tie-breaking:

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

Supporting compound index: `{ projectId: 1, environmentId: 1, createdAt: -1, _id: -1 }`. Keep `$match` first. Tests must cover multiple snapshots per environment and equal `createdAt` tie-breaking. Do not accidentally combine entries from different historical snapshots of the same environment.

### 7.9 Ownership and persistence rules

- Every project-owned query must be scoped through the parent project and authenticated `ownerId`.
- Every aggregation pipeline must be preceded by an ownership check; where applicable include project scope in the pipeline match.
- Another user's resource returns 404.
- Validate ObjectIds before querying.
- Snapshot entries max 300; names max 128 chars; seals exactly 64 lowercase hex.
- No snapshot update/delete route in P0.
- Optional P1 project deletion must not consume P0 time.

### 7.10 MongoDB verification commands

Antigravity must provide a repeatable `npm run db:indexes` script that calls `createIndexes()` for models and reports actual indexes. Do not use destructive `syncIndexes()` as a deployment shortcut. In tests, initialize models and inspect `listIndexes()` to verify unique, compound and TTL definitions. Test application-level demo-expiry filtering independently of asynchronous TTL deletion.

---

## 8. REST API contract

Base path: `/api/v1`. Use one JSON error envelope:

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

Never return stack traces or request-body values in production errors.

### 8.1 Authentication

| Method | Endpoint | Purpose | Success |
|---|---|---|---|
| POST | `/api/v1/auth/register` | Create account | 201 |
| POST | `/api/v1/auth/login` | Authenticate | 200 |
| POST | `/api/v1/auth/logout` | Clear cookie | 204 |
| GET | `/api/v1/auth/me` | Current user | 200 |

### 8.2 Projects and key setup

| Method | Endpoint | Purpose | Success |
|---|---|---|---|
| GET | `/api/v1/projects` | List owned projects | 200 |
| POST | `/api/v1/projects` | Create project and default environments | 201 |
| GET | `/api/v1/projects/:projectId` | Read project metadata | 200 |
| PATCH | `/api/v1/projects/:projectId` | Rename project only | 200 |
| PUT | `/api/v1/projects/:projectId/key-check` | Initialise key verifier once | 200 |

Key-check setup is allowed only while `status = key_setup_pending` and `keyCheck = null`. Request accepts only `{ keyCheck: "<64 lowercase hex>" }`. On success set status to `ready`. A second attempt returns 409 `KEY_ALREADY_INITIALISED`.

### 8.3 Environments

| Method | Endpoint | Purpose | Success |
|---|---|---|---|
| POST | `/api/v1/projects/:projectId/environments` | Add embedded environment | 201 |
| PATCH | `/api/v1/projects/:projectId/environments/:environmentId` | Rename/reorder/protect | 200 |
| DELETE | `/api/v1/projects/:projectId/environments/:environmentId` | Remove only if safe and unused | 204 or 409 |

### 8.4 Snapshots and matrix

| Method | Endpoint | Purpose | Success |
|---|---|---|---|
| POST | `/api/v1/projects/:projectId/environments/:environmentId/snapshots` | Upload safe snapshot metadata | 201 |
| GET | `/api/v1/projects/:projectId/matrix` | Latest matrix and verdicts | 200 |
| GET | `/api/v1/projects/:projectId/snapshots` | Snapshot history metadata; P1 UI | 200 if included |

Snapshot body contains only `source`, safe entries `{name, seal, flags}` and `duplicates: [{name, count}]`. Reject values, raw content, file/path metadata, project key and unknown properties with 400.

### 8.5 Rules

| Method | Endpoint | Purpose | Success |
|---|---|---|---|
| PUT | `/api/v1/projects/:projectId/rules/:variableName` | Create/update rule | 200 |
| DELETE | `/api/v1/projects/:projectId/rules/:variableName` | Remove custom rule and restore defaults | 204 |

### 8.6 CI tokens (P0-B)

| Method | Endpoint | Purpose | Success |
|---|---|---|---|
| POST | `/api/v1/projects/:projectId/tokens` | Create project-scoped gate token | 201 |
| DELETE | `/api/v1/projects/:projectId/tokens/:tokenId` | Revoke token | 204 |

On creation, return `{ tokenId, token }` where `token` is the plaintext bearer token shown once. Store only `SHA-256(token)` as `tokenHash`. Never expose `tokenHash` in responses or URLs. Use `tokenId` for later management. Scope is `gate:check`; token is restricted to the configured allowed environment IDs.

### 8.7 Gate endpoints (P0-B)

| Method | Endpoint | Purpose | Success |
|---|---|---|---|
| GET | `/api/v1/gate/context` | Token-scoped project ID, keyCheck and allowed-environment metadata | 200 |
| POST | `/api/v1/gate/check` | Evaluate candidate environment without persisting it | 200 |

`POST /gate/check` uses `Authorization: Bearer <CI token>`. Verify token hash, revocation, `gate:check` scope and target environment permission. Accept safe `entries`, `duplicates` and source metadata only. Do not accept raw values or project key.

Gate evaluation:

1. Authenticate token and verify scope/environment.
2. Resolve project and latest snapshots.
3. Load project rules.
4. Overlay candidate entries as the target environment's current candidate snapshot.
5. Run the same deterministic rule engine.
6. Return PASS/HOLD and sorted findings.
7. Do not persist the candidate by default.

The CLI gets keyCheck from gate context, recomputes it locally using the project key and project ID, and compares locally. If it differs, it must not send candidate entries. The API never receives the project key.

### 8.8 Health and status mapping

`GET /health` returns liveness and database status only; no secrets or internal configuration.

- 400: invalid JSON, strict schema failure, malformed ID or forbidden field.
- 401: unauthenticated or invalid/revoked CI token.
- 404: missing resource or resource owned by another user.
- 409: duplicate email/name, key already initialised, environment conflict.
- 413: request too large.
- 422: invalid project state or gate context mismatch; wrong key is detected locally by browser/CLI.
- 429: rate limited.
- 500/503: unexpected error or DB unavailable, without stack traces.

---

## 9. React application and user experience

### 9.1 Screens

1. Sign in / Register.
2. Project list and create project.
3. Key setup / Unlock.
4. Project workbench with environment matrix.
5. Glass Envelope local-file and safe-payload preview.
6. Finding drawer.
7. Rule editor.
8. CI token settings.
9. Not found, loading, empty, offline, server waking, expired-session and parse-error states.

### 9.2 Visual direction

- Paper-like white/light blue-grey workspace; near-black navy typography; restrained deep-blue primary action.
- PASS green, WARN amber, BLOCK/HOLD red; always pair colour with text/symbol.
- Use a legible locally bundled font or system font; variable names use monospace.
- Use Lucide icons, not emoji as interface icons.
- One useful matrix rather than meaningless statistic cards.
- Accessible semantic tables, visible focus, keyboard navigation, standard file picker in addition to drag/drop, practical 44px touch targets, reduced-motion support.
- No remote fonts, analytics, third-party scripts, external images or telemetry.

### 9.3 Signature components

- Deterministic 5×5 seal glyph and short code derived from seal bytes; visual aid only, not security primitive.
- Environment verdict stamp displaying PASS/HOLD and blocker/warning counts.
- Glass Envelope showing local parse view beside the exact outgoing payload; raw values are clearly labelled local-only and excluded from the outgoing panel.
- Finding drawer with “What happened / Why it matters / How to fix”.
- No hardcoded dashboard metrics or fake status data.

### 9.4 Fixtures

Use only synthetic, obviously fake values and reserved `.example` domains:

- `samples/local.env.example`
- `samples/staging.env.example`
- `samples/production.env.example`
- `samples/production-fixed.env.example`

The unsafe production fixture should produce a predictable HOLD through localhost, shared-secret, placeholder and missing-variable findings. The fixed fixture should produce PASS after the documented rules are configured. The sample project must use the same local parse → seal → preview → upload flow as a real file.

---

## 10. CLI and CI — P0-B mandatory

### 10.1 Command

```bash
sealdiff check --env production --file ./production.env
```

Secrets are supplied through environment variables, not CLI arguments:

```text
SEALDIFF_URL=https://<deployed-app>
SEALDIFF_TOKEN=<CI-bearer-token>
SEALDIFF_KEY=<project-key>
```

Never print these values. CI secrets must be masked and never echoed.

### 10.2 CLI execution sequence

1. Read candidate file from local filesystem.
2. Parse locally and derive flags locally.
3. Call `/api/v1/gate/context` using CI bearer token.
4. Decode project key from `SEALDIFF_KEY`.
5. Compute keyCheck locally using the exact project ID and versioned message.
6. Compare locally with returned `keyCheck`. If mismatch, do not call gate/check.
7. Seal candidate values locally using shared `packages/core`.
8. Send only names, seals, safe flags, duplicates and allowed metadata to `/api/v1/gate/check`.
9. Print PASS/HOLD and redacted findings only. Never print values, key or token.
10. Exit with exact code.

### 10.3 Exit codes

- `0`: PASS.
- `1`: HOLD due to blocking configuration finding.
- `2`: could not safely evaluate — missing configuration, wrong key, invalid/revoked token, network/API error, parse failure or unexpected response.

CI must fail for every non-zero exit. Exit code 2 must never be interpreted as success.

### 10.4 Minimum CLI tests

- Bad Production fixture → exit 1.
- Fixed Production fixture → exit 0.
- Wrong project key → exit 2 and no gate/check request.
- Invalid/revoked token → exit 2.
- Network failure/API error → exit 2.
- No raw value/project key in stdout, stderr or request body.
- Candidate gate evaluation does not persist a snapshot.

### 10.5 Minimal GitHub Actions workflow

- Use a public-repository GitHub-hosted runner where available under the free plan.
- Install with `npm ci`.
- Set only required secrets as GitHub Actions secrets.
- Run `sealdiff check` on a pull request or designated workflow.
- Every non-zero exit must fail the job. Do not use `continue-on-error: true` for the gate.
- Do not echo environment variables or enable shell tracing that could reveal them.

---

## 11. Testing and acceptance criteria

Tests must be written with the implementation and actually executed. A test file existing is not proof that the test passed.

### 11.1 Core unit tests

- Browser Web Crypto and Node HMAC produce identical fixed-vector outputs for keyCheck and seal.
- Key decoder rejects malformed, padded/wrong-prefix and wrong-length keys.
- Key-check valid/wrong-key cases.
- Parser strips BOM and supports LF/CRLF.
- Parser handles `export`, single/double quotes, escaped values and selected multiline dialect.
- Parser differential results agree with selected dotenv parser on synthetic corpus.
- Duplicate keys: last wins; duplicate name/count recorded.
- Flags: empty, placeholder, localhost, hashCut and whitespace.
- All `any`, `match`, `differ` combinations and required environment cases.
- Missing target snapshot returns HOLD.
- Any unwaived BLOCK returns HOLD.
- No blockers and valid target snapshot returns PASS.
- Findings sort deterministically.
- Project ID and variable name are included in HMAC test vectors and change the result.

Target at least 90% line coverage for `packages/core`; prioritize useful behavioural tests over a global percentage.

### 11.2 MongoDB verification

- Verify six intended Mongoose model/collection names. P1 `waivers` may be absent until P1 is implemented; README must label it planned/not shipped.
- Initialise models and inspect `listIndexes()` to verify email, project owner/slug, rule, token hash, waiver unique and latest-snapshot compound indexes.
- Verify each implemented collection has the optional demo TTL index on `demoExpiresAt` with `expireAfterSeconds: 0`.
- Provide `npm run db:indexes` to run `createIndexes()` and report results. Do not use destructive `syncIndexes()` as deployment shortcut.
- Seeded demo docs have BSON Date `demoExpiresAt`; ordinary user docs omit the field.
- Application queries exclude expired demo records before asynchronous MongoDB TTL cleanup.
- Multiple snapshots per environment return only latest; equal timestamp test validates `_id` tie-break.
- No snapshot update/delete route in P0; correction creates a new snapshot.
- Do not test TTL by sleeping a fixed duration. Test index config and app-level expiry filter; optional slow test may poll boundedly.

### 11.3 API integration tests

- Register/login/logout/current user.
- Generic login error; invalid credentials 401.
- Unauthenticated access 401.
- User B accessing User A project returns 404.
- Duplicate email or project/environment conflict returns 409.
- KeyCheck initialisation succeeds only once.
- Snapshot payload with `value`, `raw`, `content`, `file`, `fileName`, `path`, `secret`, `projectKey` or unknown fields returns 400.
- Malformed ObjectId, seal, variable name, flag types and oversized request rejected.
- Matrix matches synthetic fixtures.
- Token creation returns plaintext once; DB contains only token hash; no endpoint can retrieve plaintext/hash.
- Revoked token rejected; gate token cannot call project-management endpoints.
- Gate check overlays candidate but does not persist it.
- Controlled DB/network error returns safe response without stack trace.

### 11.4 Playwright privacy canary

Use unique synthetic test values such as `canary-sealdiff-jwt-9f31` and a synthetic project key.

1. Capture every request URL, headers and body through the full demo workflow.
2. Capture relevant console output and browser storage state.
3. Assert no raw canary value or project key appears in any request URL, header or body.
4. Assert project key is absent from localStorage, sessionStorage, IndexedDB and cookies.
5. Assert production requests are same-origin.
6. Assert outgoing payload contains only names, 64-hex seals, allowed booleans, duplicate metadata and safe source metadata.
7. Send malicious payload containing `value` or `projectKey`; assert 400.
8. Demonstrate the canary harness fails under a controlled injected leak in a test-only branch, then revert the injection and run green. Do not leave a leak or weaken the assertion.
9. Do not print fixture secrets in test logs.

### 11.5 Manual edge cases

Wrong key; empty file; BOM; Windows CRLF; duplicate variable; quoted edge whitespace; unquoted `#`; multiline value; file over limit; more than 300 variables; offline upload; expired session; double-click upload; protected production with no snapshot; shared secret; localhost URL; placeholder; missing required variable; fixed Production fixture; revoked token; wrong CLI key; network failure.

### 11.6 Final product acceptance criteria

- Fresh clone installs and runs using README commands.
- React, Express and MongoDB work together.
- Authentication and ownership work.
- Browser values stay local in intended workflow.
- Project key is not persisted or sent to backend.
- API rejects raw-value/key fields.
- Rule table matches fixture expectations.
- Missing protected target snapshot and blocking findings produce HOLD.
- Fixed production fixture produces PASS.
- Privacy canary passes and has been observed failing under controlled leak mutation.
- P0-B release-gate API and `sealdiff check` CLI work with tested PASS/HOLD/error codes.
- GitHub Actions fails on every non-zero CLI exit.
- Tests, lint and production build actually pass.
- No credentials or real environment files are committed.
- README truthfully documents architecture, MongoDB and limitations.
- Three to five genuine Code0 development activities are documented with evidence.

---

## 12. Free-only tooling and deployment

**Hard budget: ₹0. Never add a payment method or enable paid usage for this assessment.** Free tiers can change; verify live account screens before use.

### 12.1 Tools

- VS Code and Git for Windows.
- Node.js and npm.
- React, Vite, Express, Mongoose and other open-source dependencies.
- MongoDB Community Server locally; Atlas Free optional.
- Vitest, Supertest, MongoDB Memory Server and Playwright.
- GitHub public repository and standard free public-repository CI allowance, subject to current account limits.
- Antigravity individual free tier, subject to its displayed quota.
- CodeZero extension and a supported free connected agent/model, only if current quota and access permit it.

Do not assume CodeZero includes a free model quota. Do not purchase AI credits, API usage, paid model plans or auto top-ups.

### 12.2 Free database and hosting constraints

- Prefer local MongoDB Community for development and as permanent fallback.
- Atlas Free is optional and small; keep synthetic sample data limited.
- Optional deployment: one Render Free web service with Express serving compiled React from same origin and Atlas Free database. Render free services may sleep and use ephemeral filesystem. A live demo is a bonus, not a dependency.
- Always preserve local run instructions and a short screen recording/screenshots in case cloud hosting sleeps or becomes unavailable.
- No paid persistent disks, paid add-ons, Atlas Flex/Dedicated or separate paid web services.

### 12.3 No-spend guardrails

- Do not enter card details.
- Do not enable AI credit overages or paid API billing.
- Do not use paid fonts, icon packs, analytics, database addons or trial-only services that convert to paid.
- If a free provider is unavailable, use local execution rather than payment.
- README must say which plan/tier was actually used and the date checked; do not promise a provider's free tier will remain unchanged.

---

## 13. Code0 evidence and Antigravity responsibility

### 13.1 Responsibility split

**Antigravity is the primary bulk implementation agent** for the React application, Express APIs, shared core, MongoDB, CLI, CI, tests and engineering documentation. Code0 is used for genuine, targeted understanding/review/testing activities. Code0 and Antigravity are not assumed to be directly integrated; handoff occurs through committed Markdown files in the same repository. Do not let both edit the same files simultaneously.

### 13.2 Code0 activities

The assessment requires 3–5 genuine Code0 activities. Use three to five real activities, depending on actual access/quota. Mission 1 architecture analysis has already been performed and its report was reviewed. The corrected implementation plan in this document is human-prepared; do not claim Code0 generated or committed it. Do not spend additional Code0 quota on rewriting this document.

Suggested documented activities:

| Activity | When | Code0 role | Independent verification |
|---|---|---|---|
| 1. Requirements/architecture review | Completed before build | Read spec, identify privacy invariants, milestones and risks | Compare report with `docs/PLAN.md`; record corrections accepted/rejected |
| 2. Upload/API flow trace | After first vertical slice | Trace file selection → parser → HMAC → safe payload → snapshot API → MongoDB | Inspect source, DevTools Network and stored documents |
| 3. Rule engine and gate edge-case review | After P0-B gate | Identify missing/duplicate/match/differ/stale/wrong-key/token/exit-code cases | Manually calculate expected results and execute table-driven tests |
| 4. Security review | After privacy controls | Review key handling, forbidden fields, logging, ownership, CI token and CSP | Reproduce findings with test/inspection; reject false positives |
| 5. Debug/refactor real issue | During final hardening | Investigate one actual parser/privacy/gate defect | Capture reproduction, patch, regression test and passing output |

Only log activities that actually occurred. For each, record date, mode, provider/model if applicable, exact prompt, contribution, independent verification, accepted/rejected suggestions, commit hash and genuine screenshot.

If Code0 actually creates/changes a file, review and commit through Code0's Git panel where available. Verify the `Co-authored-by: Code-Zero <codezero@frigga.cloud>` trailer only on a commit actually made through that panel. Never manually manufacture attribution. Antigravity commits remain attributed according to their actual author/tool.

### 13.3 Public evidence files

```text
docs/
├── PLAN.md
├── IMPLEMENTATION_PLAN.md
├── ARCHITECTURE.md
├── DATABASE_DESIGN.md
├── THREAT_MODEL.md
├── TESTING.md
├── LIMITATIONS.md
├── PACKAGE_COMPATIBILITY.md
├── PACKAGE_PREFLIGHT.txt
├── CODE0_LOG.md
├── evidence/
└── adr/
    ├── 001-hmac-over-plain-hash.md
    ├── 002-values-stay-client-side.md
    └── 003-single-express-deployment.md
```

Do not put personal notes, credentials or secrets in the public repository. Keep only assessment-appropriate technical decisions and genuine usage evidence.

---

## 14. 72-hour execution schedule

All hours are measured from receipt of the company assignment email. Preserve hours 66–72 as contingency. This is a target schedule, not a guarantee; prioritize mandatory acceptance criteria over optional polish.

| Hours | Phase | Deliverable / exit condition |
|---|---|---|
| 0–1 | Toolchain and Code0 smoke test | Code0 access/repository indexing and one genuine initial mission recorded; quota checked; live npm preflight recorded |
| 1–3 | Phase 0: project skeleton | npm workspaces, Node pin, React/Vite shell, Express app, `/health`, lint/test/build scripts, CI green |
| 3–10 | Phase 1: shared core | Parser, flags, key decoder, keyCheck, seals, rule engine; fixed vectors/fixtures pass |
| 10–22 | Phase 2: API and MongoDB | Auth, project/env models, one-time key setup, safe snapshot API, rules, matrix; Supertest green |
| 22–36 | Phase 3: browser workbench | Auth/project screens, key flow, Glass Envelope, upload, matrix, findings and rule editor |
| 36–43 | Phase 4: privacy/security proof | Playwright canary, forbidden-field tests, storage scan, CSP/Network review |
| 43–55 | Phase 5: mandatory gate/CLI | Tokens, gate context/check, `sealdiff check`, exit codes, basic CI; negative and positive cases pass |
| 55–60 | Phase 6: stabilization | Error/loading/empty states, accessibility, responsive layout, synthetic fixtures, fix defects; no P1 unless P0 green |
| 60–66 | Phase 7: ship | README, actual test results, Code0 log, limitations, screenshots/video, fresh clone, public URL if free deploy works |
| 66–72 | Buffer | Blockers only; no new features |

### 14.1 Critical path

P0-A must be fully green before P0-B begins. P0-B must be complete before the submission is described as complete. Cut P1 first. Do not spend time on waivers, history UI or animations while the gate/CLI is unfinished.

---

## 15. Git discipline, CI, deployment and README

### 15.1 Git workflow

Use small, reviewable commits such as:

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

Never commit `.env`, real keys, access tokens, raw fixture values or logs containing values. Commit synthetic `.env.example` fixtures only. Every substantial feature commit should be tested before push.

### 15.2 CI

On pull request/push run:

1. `npm ci`
2. `npm run lint`
3. `npm test`
4. `npm run build`
5. Core coverage report.
6. Playwright privacy canary on main or dedicated security workflow.

Use standard GitHub Actions functionality available to a public repository. No paid third-party CI actions. CLI gate workflow must fail on all non-zero exit codes.

### 15.3 Optional deployment

Preferred optional topology:

- MongoDB Atlas Free.
- One Render Free web service.
- Express serves `apps/web/dist` and `/api/v1` from one origin.
- Host env vars: `MONGODB_URI`, `JWT_SECRET`, `NODE_ENV=production`, `APP_ORIGIN`, `PORT`.
- Set trust proxy correctly for secure cookies behind Render.
- Never commit host secrets.

If cloud free hosting is unavailable, a local demo plus recorded walkthrough is sufficient. Do not sacrifice core testing for deployment.

### 15.4 README required order

1. Product name and one-line promise.
2. Screenshots/demo GIF/live demo URL if available/CI badge.
3. “Verify the privacy claim yourself” DevTools walkthrough.
4. Problem and core features.
5. Privacy architecture and data-flow diagram.
6. Server can learn / never receives table.
7. Threat model and limitations.
8. MERN technology stack.
9. Repository structure.
10. Installation and environment variables.
11. Run web/API locally.
12. Synthetic sample workflow.
13. Test commands and actual results.
14. **CLI usage** with `sealdiff check`, PASS/HOLD/error examples and exit codes. CLI must not be described as optional.
15. **MongoDB engineering deep dive:** six planned collections; clearly mark P1 `waivers` as not shipped if P1 omitted; environments embedded in projects; latest-snapshot aggregation; unique/compound indexes; demo-only TTL; `npm run db:indexes`; snapshots append-only through API but not WORM against DB admin.
16. **AI development disclosure:** Antigravity was the primary implementation agent for bulk work; Code0 was used only for actual logged activities. State actual tool/model names and dates and what was independently verified. Do not claim Antigravity work was done by Code0. Include CodeZero co-author evidence only for genuine CodeZero Git-panel commits.
17. Known limitations and future improvements.

Suggested truthful disclosure (edit to reflect actual usage):

“Antigravity was the primary implementation agent for the bulk of this project, including the frontend, backend, shared core, MongoDB integration, CLI and test work. CodeZero was used for focused engineering activities documented in `docs/CODE0_LOG.md`, including architecture review and selected implementation/security reviews. The developer independently reviewed the generated plans and executed the documented tests. Tool versions, model names, dates and outcomes are recorded accurately.”

### 15.5 90-second demo

| Time | Demonstration |
|---|---|
| 0–10s | Configuration drift problem |
| 10–25s | Create/unlock project; key stays in tab memory |
| 25–40s | Select synthetic fixtures; show Glass Envelope exact outgoing payload |
| 40–55s | Show HOLD and findings; Network tab confirms no canary values/key |
| 55–70s | Upload fixed Production fixture; show PASS |
| 70–82s | Run CLI against bad/fixed fixtures; show exit 1/0 and exit 2 when practical |
| 82–90s | Show real Code0 activity/evidence and independent verification |

Record with OBS Studio or another free local recorder. Keep screenshots/video as backup to sleeping hosting. Do not expose credentials in recordings.

---

## 16. Interview readiness

Be able to explain without reading the README:

- Why HMAC instead of plain SHA-256? HMAC uses a secret project key, reducing offline guessing against low-entropy values.
- Why seal rather than encrypt values? Comparison needs equality, not recovery; not storing values reduces exposure.
- What equality does the server learn? Equal seals for the same variable within a project reveal equality patterns.
- What can the server still learn? Names, environments, snapshot structure, equality patterns, flags, timestamps and verdicts.
- Can server prove `PLACEHOLDER` is correct? No. Value-based flags are client-attested; server independently checks seal relationships and missing state.
- What if frontend JS is compromised? It can steal in-memory values/key; CSP and no third-party code reduce exposure but cannot protect against compromised first-party code.
- What if the project key is lost? It cannot be recovered; no backdoor or key recovery exists.
- How is tenant/project isolation enforced? Every project-owned query and aggregation is scoped through the authenticated owner; another user's resource returns 404.
- What does fail closed mean? Missing target snapshot or evaluation error never returns success; CLI errors exit non-zero.
- How does CLI preserve privacy? Read/parse/seal locally; only safe metadata is sent; credentials are never printed.
- What did Code0 do? Describe only genuine logged activities and actual independently executed checks.

Before submission, close the AI tools, draw the upload and gate flows from memory, and make one small code/test change yourself.

---

## 17. Antigravity implementation procedure and copy-ready prompts

Antigravity is the primary builder. It must work in the existing repository, implement one phase at a time and stop for review at each milestone. Do not instruct it to build everything in one uncontrolled operation.

### 17.1 Initial handoff and plan-only prompt

```text
You are the primary full-stack implementation engineer for Sealdiff, a Frigga Cloud Labs MERN technical assessment.

Read docs/PLAN.md and docs/IMPLEMENTATION_PLAN.md completely. docs/PLAN.md is the definitive source of truth. Inspect the existing repository and distinguish existing files from planned files.

Your responsibility is the bulk implementation: React UI, Express API, shared core, MongoDB integration, cryptography, release gate, CLI, CI and tests.

Before making changes:
1. Summarise Sealdiff's purpose and non-negotiable privacy invariants.
2. Confirm exact keyCheck and value-seal message formats, including projectId, versioned domain tags, NUL delimiters, UTF-8 and full 64-character lowercase hex output.
3. Confirm the six collections and priorities: users/projects/snapshots/rules (P0-A), apiTokens (P0-B), waivers (P1); environments are embedded in projects.
4. Confirm the exact MongoDB indexes, demoExpiresAt TTL behaviour and deterministic latest-snapshot aggregation.
5. Confirm canonical /api/v1 endpoints and the one-time plaintext CI bearer-token response; only tokenHash is stored.
6. Confirm P0-A followed by mandatory P0-B; CLI and gate are not optional.
7. Review docs/PACKAGE_PREFLIGHT.txt and docs/PACKAGE_COMPATIBILITY.md; verify current stable package compatibility before installation.
8. Identify specification contradictions or missing decisions; do not silently invent a different cryptographic or API contract.
9. Present Phase 0 file changes, commands and exit criteria only.
10. Confirm every tool/service remains within ₹0 or has a local fallback.

Do not modify files, install dependencies, run destructive commands or begin product implementation until I approve the Phase 0 plan.
```

### 17.2 Phase 0 — skeleton prompt

```text
Implement only Phase 0 from docs/IMPLEMENTATION_PLAN.md: npm workspaces; pin the verified Node runtime; React/Vite shell; importable Express app; /health; central error handler; environment validation; lint/test/build scripts; .gitignore; .env.example; and basic public-repository GitHub Actions CI. Do not build product screens, database models or product APIs yet. Run all Phase 0 checks and show actual outputs. Stop when the exit conditions are met.
```

### 17.3 Phase 1 — shared core prompt

```text
Implement only the shared core from docs/PLAN.md and docs/IMPLEMENTATION_PLAN.md: dotenv-compatible parser, duplicate tracking, local flag derivation, project-key decoder, exact versioned keyCheck/value HMAC messages, safe payload builder and deterministic rule engine/verdict. Preserve exact UTF-8/NUL/domain-tag formats and full 64-character lowercase hex. Add fixed browser/Node known-answer vectors, parser differential tests and rule-table tests. Do not add Express/Mongoose/React dependencies to core. Run tests and report actual coverage. Stop for review.
```

### 17.4 Phase 2 — API and MongoDB prompt

```text
Implement only P0-A API and MongoDB work. Create users, projects with embedded environments, snapshots and rules. Use bcryptjs async methods, secure same-origin JWT cookie, strict Zod schemas, owner-scoped queries/aggregations, one-time key-check setup, append-only snapshot creation, deterministic latest-snapshot aggregation and matrix/rule endpoints. Implement the exact /api/v1 routes in the plan. Reject forbidden raw/key fields. Add index initialisation via createIndexes and Supertest coverage. Do not implement P0-B tokens yet. Run tests and stop for review.
```

### 17.5 Phase 3 — React workbench prompt

```text
Implement the P0-A React screens and workflows using the shared core. Include auth, project list, key setup/unlock in memory only, environment matrix, Glass Envelope exact-payload preview, local parse/seal, upload, findings drawer and rule editor. Use real API data; no hardcoded metrics or fake matrix state. Keep raw values local and show the exact safe payload before confirmation. Add loading/empty/error/offline/session-expired/parse-error states and accessible responsive UI. Run frontend tests and production build; stop for review.
```

### 17.6 Phase 4 — privacy/security proof prompt

```text
Implement and execute the Playwright privacy canary and P0-A security tests. Capture every request URL/header/body during the synthetic fixture workflow. Assert no canary raw value or project key appears. Assert key absence from localStorage/sessionStorage/IndexedDB/cookies. Verify strict forbidden-field rejection, same-origin production requests, CSP, ownership isolation and safe error/logging behaviour. Demonstrate the canary fails under a controlled test-only injected leak, revert it and rerun green. Never print secrets in test logs. Report exact commands/results and stop for review.
```

### 17.7 Phase 5 — mandatory P0-B gate/CLI prompt

```text
Implement mandatory P0-B; do not demote it. Create project-scoped 32-byte random CI bearer tokens, display plaintext exactly once, store only SHA-256 tokenHash, scope gate:check, restrict allowed environment IDs and support revocation. Implement GET /api/v1/gate/context and POST /api/v1/gate/check. Build apps/cli so `sealdiff check --env production --file ./production.env` reads/parses/seals locally with the same packages/core, checks keyCheck locally, sends only safe metadata, never prints credentials, and returns exactly 0=PASS, 1=HOLD, 2=evaluation error. Add a minimal GitHub Actions workflow failing every non-zero result. Test pass, hold, wrong key/no gate request, invalid/revoked token, network failure, no raw values in network/stdout/stderr, and no candidate snapshot persistence. Run all tests; stop for review.
```

### 17.8 Phase 6 — stabilization and shipping prompt

```text
Do final P0 stabilization only. Run lint, full unit/integration/e2e suites, coverage, production build, MongoDB index verification, fresh-clone README verification and CLI exit-code checks. Fix only real defects and add regression tests. Confirm there are no secrets/raw fixtures in Git. Complete ARCHITECTURE.md, DATABASE_DESIGN.md, THREAT_MODEL.md, TESTING.md, LIMITATIONS.md, README MongoDB deep dive and truthful AI-use disclosure. Do not add P1 until all P0-A and P0-B criteria are green. Provide a final engineering report with actual commands, results, known issues and incomplete items. Do not claim unrun tests or unimplemented features.
```

---

## 18. Corrections incorporated into this plan

This corrected plan resolves discrepancies identified in the first Code0 report and the subsequent generated plan:

1. Node 26 is treated as a real Active LTS target on the assessment date; actual local runtime and live package compatibility must still be checked and pinned consistently.
2. The architecture now matches the definitive specification's packages: `apps/web`, `apps/api`, `apps/cli`, `packages/core`.
3. The six collection names and priorities are correct: `users`, `projects`, `snapshots`, `rules`, `apiTokens`, `waivers`; environments are embedded in projects.
4. Project uniqueness uses `{ ownerId, slug }`, not `{ ownerId, name }` or a nonexistent projectId field.
5. Snapshots explicitly include `environmentId`, `duplicates`, `source` and `createdBy`.
6. Rules use `variableName` and `requiredIn`.
7. Demo expiration uses `demoExpiresAt` and `expireAfterSeconds: 0`; no TTL on ordinary `createdAt` fields.
8. Latest-snapshot aggregation uses deterministic sorting by environmentId, createdAt and `_id`, supported by the matching compound index.
9. Key-check and value-seal messages include exact versioned domain tags, projectId and NUL separators from the specification. Digests are full 32-byte HMAC-SHA-256 encoded as 64 lowercase hex characters.
10. CI token creation returns the plaintext bearer token once; only SHA-256 hash is stored. Management URLs use opaque token record IDs, never token hashes.
11. API endpoints use `/api/v1` and canonical project-scoped routes from `docs/PLAN.md`.
12. The plan includes context and measurable product acceptance criteria, without replacing the existing test strategy.
13. P0-B gate/CLI remains mandatory; waivers/history UI remain P1.
14. Antigravity is the bulk builder; Code0 is reserved for genuine, logged targeted activities. No fabricated co-author attribution.
15. ₹0 no-spend policy and local MongoDB fallback are explicit.

---

## 19. Pre-build verification and approval checklist

Before authorising Antigravity to implement Phase 0, verify in PowerShell from the repository root:

```powershell
Test-Path docs/PLAN.md
Test-Path docs/IMPLEMENTATION_PLAN.md
Test-Path docs/PACKAGE_PREFLIGHT.txt
Test-Path docs/PACKAGE_COMPATIBILITY.md
git diff --check
git status --short
git log -5 --oneline
node -v
npm -v
mongosh "mongodb://127.0.0.1:27017" --eval "db.adminCommand({ ping: 1 })"
```

The first four `Test-Path` checks should return `True` once the documents have been saved. `git diff --check` should produce no output on a clean diff. `git status --short` should be understood and reviewed; it need not be empty until all intended documents are committed. MongoDB ping should return `{ ok: 1 }` when local MongoDB is running.

### Approval gate

- [ ] `docs/PLAN.md` is the definitive specification.
- [ ] This corrected plan is saved as `docs/IMPLEMENTATION_PLAN.md`.
- [ ] Package preflight results are actual and recorded; no invented versions.
- [ ] MongoDB is available locally.
- [ ] `.gitignore` prevents real secrets and `.env` files from being committed.
- [ ] Existing Git history and working tree are understood.
- [ ] Code0 Mission 1 is documented truthfully; no false co-author trailer.
- [ ] Antigravity is signed in on its free plan and quota is checked.
- [ ] Antigravity has opened the same local repository.
- [ ] Antigravity has read both documents and presented a Phase 0 plan.
- [ ] Human reviewed and approved Phase 0 only.

**Do not begin implementation until the human owner approves the Phase 0 plan.**

---

## 20. Final instruction to the implementation agent

Build Sealdiff as a real security-sensitive MERN product, not a static mockup. Follow `docs/PLAN.md` as the source of truth and this document as the execution sequence. Preserve the privacy boundary, exact cryptographic message construction, MongoDB ownership/index/TTL rules, canonical REST API, mandatory P0-B gate and CLI, and ₹0 cost limit. Implement and test one milestone at a time. Report what actually changed, what actually passed, what remains incomplete and what was independently verified. Never fabricate tests, screenshots, tool usage, commit attribution or completion status.
