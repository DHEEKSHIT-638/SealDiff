# Sealdiff Security & Threat Model

## 1. Non-Negotiable Privacy Invariants

1. Raw `.env` values are parsed only in the browser (`apps/web`) or local CLI (`apps/cli`).
2. Raw values never appear in HTTP URLs, query strings, headers, request bodies, telemetry, logs, or error responses.
3. The `sdl1_` 256-bit project key is never transmitted to the backend.
4. The project key is stored in application memory only—never written to `localStorage`, `sessionStorage`, `IndexedDB`, cookies, URLs, logs, or server files.
5. Original `.env` files, filenames, local filesystem paths, raw lines, and parse excerpts are never uploaded.
6. Server logs emit only opaque `requestId`, method, path (without query string), status code, and latency.
7. API schemas reject `value`, `raw`, `secret`, `contents`, `content`, `file`, `fileName`, `path`, `fileContent`, `projectKey`, `$`-prefixed MongoDB operators, and unknown properties with HTTP `400`.
8. Production frontend serves zero remote fonts, third-party scripts, analytics, or external images.

## 2. Cryptographic Contract

- **Project key**: 32 random bytes (`crypto.getRandomValues`) encoded as `sdl1_<unpadded-base64url>`.
- **Key-check verifier**: `HMAC-SHA-256(keyBytes, UTF8("sealdiff:v1:keycheck\0" + projectId))` → 64 lowercase hex. Stored once via `PUT /api/v1/projects/:projectId/key-check` (`409` on repeat).
- **Value seal**: `HMAC-SHA-256(keyBytes, UTF8("sealdiff:v1:value\0" + projectId + "\0" + variableName + "\0" + parsedValue))` → 64 lowercase hex. Values are never trimmed or normalized prior to HMAC.

## 3. Trust Boundary: Client-Attested Flags

Because the backend never receives raw values or the project key, it **cannot independently verify** `empty`, `placeholder`, `localhost`, `whitespace`, or `hashCut` boolean flags. Those flags are treated as **client-attested metadata** produced by the shared `@sealdiff/core` package in the browser and CLI. The backend independently verifies cross-environment seal equality, missing variable rules, `match`/`differ` relations, and target snapshot presence.

A malicious project owner or modified client/runner can falsify locally derived flags. Sealdiff protects against accidental configuration drift in the reviewed workflow; it is not remote cryptographic attestation against a compromised client.

## 4. Threat Matrix

| Threat | Mitigation | Residual Limitation |
|---|---|---|
| Accidental upload of raw `.env` values | Local `@sealdiff/core` parse/seal; Glass Envelope preview; strict Zod `.strict()` + forbidden-field rejection (`400`) | Compromised client JS could send arbitrary strings inside allowed seal/name fields if formatted as 64-hex |
| Database compromise | No raw values or project keys stored; 256-bit random project key + HMAC seals | Variable names, snapshot structure, client flags, and same-variable equality patterns are visible |
| Offline dictionary guessing on seals | HMAC-SHA-256 keyed by 256-bit random project key instead of plain SHA-256 | If both DB and project key leak together, low-entropy values can be tested offline |
| Project key theft in browser | In-memory `Map` only; one-time generation display; `"Lock project / clear key"` button; zero persistent browser storage | XSS, malicious browser extensions, or endpoint malware could read tab memory while unlocked |
| Compromised frontend delivery | Same-origin Express serving; Helmet restrictive CSP (no `'unsafe-eval'`); zero third-party scripts | A compromised origin server can serve altered JavaScript |
| Cross-user tenant access | Every project-owned query/aggregation scopes by authenticated `ownerId`; cross-user access returns `404` | Relies on auth cookie integrity and tested route scoping |
| Stolen CI bearer token | 32-byte CSPRNG token (`sdl_tok_...`); only `SHA-256` hash persisted; environment allowlist; revocation (`revokedAt`) | A valid token can invoke `gate:check` on allowed environments until revoked |
| CSRF / session hijacking | `httpOnly`, `SameSite=Strict`, `Secure` (prod) JWT cookie + `Origin` validation on state-changing requests | Deployment must remain same-origin |
