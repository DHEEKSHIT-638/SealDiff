# Sealdiff Security & Threat Model

Sealdiff is designed around a **zero-secret server boundary**: the backend and MongoDB database are assumed to be high-value targets (or observable in a breach), while secret `.env` parsing and cryptographic sealing happen exclusively in client memory (`apps/web` or `apps/cli`).

## 1. Non-Negotiable Privacy Invariants

1. **Client-only parsing**: Raw `.env` values are parsed exclusively in browser tab memory (`apps/web`) or the local CLI process (`apps/cli`).
2. **Zero wire leakage**: Raw values never appear in HTTP URLs, query strings, headers, request bodies, telemetry, logs, or error responses.
3. **Zero key transmission**: The `sdl1_` 256-bit project key is never transmitted to the backend; only a one-way `keyCheck` verifier is registered once.
4. **Memory-only key lifecycle**: In the browser, the `sdl1_` key lives in an in-memory `Map` only — never written to `localStorage`, `sessionStorage`, `IndexedDB`, cookies, URLs, or logs.
5. **No file or path leakage**: Original `.env` files, filenames, local filesystem paths, raw lines, and parse excerpts are never uploaded; parse errors report line numbers only.
6. **Metadata-only server logs**: Server logs emit only opaque `requestId`, HTTP method, path (without query string), status code, and latency.
7. **Fail-closed schema firewall**: API validators recursively reject `value`, `raw`, `secret`, `contents`, `content`, `file`, `fileName`, `path`, `fileContent`, `projectKey`, `$`-prefixed MongoDB operator keys, and any unknown fields with HTTP `400`.
8. **Zero third-party frontend assets**: Production builds serve zero remote fonts, external scripts, analytics, or external images under a strict Helmet Content Security Policy.

## 2. Cryptographic Contract

- **Project key**: 32 cryptographically random bytes (`crypto.getRandomValues`) encoded as `sdl1_<unpadded-base64url>`.
- **Key-check verifier**: `HMAC-SHA-256(keyBytes, UTF8("sealdiff:v1:keycheck\0" + projectId))` → 64 lowercase hex chars. Stored once via `PUT /api/v1/projects/:projectId/key-check` (`409` on repeat).
- **Value seal**: `HMAC-SHA-256(keyBytes, UTF8("sealdiff:v1:value\0" + projectId + "\0" + variableName + "\0" + parsedValue))` → 64 lowercase hex chars. Values are never trimmed or normalized before HMAC, so trailing whitespace or comment truncation changes the seal deterministically.

## 3. Trust Boundary: Client-Attested Flags

Because the backend never receives raw values or the `sdl1_` project key, it **cannot independently verify** the boolean diagnostic flags (`empty`, `placeholder`, `localhost`, `whitespace`, `hashCut`). Those flags are treated as **client-attested metadata** computed identically by `@sealdiff/core` in the browser and CLI.

By contrast, the server **independently verifies** cross-environment seal equality (`SHARED_SECRET`, `MISMATCH`, `MUST_DIFFER`), missing required variables (`MISSING`), duplicate counts (`DUPLICATE_KEY`), snapshot presence, and fail-closed `PASS`/`HOLD` verdicts. A modified client or compromised CI runner could falsify local boolean flags, so Sealdiff protects against accidental configuration drift rather than malicious client attestation.

## 4. Threat Matrix

| Threat | Mitigation | Residual Limitation |
|---|---|---|
| Accidental upload of raw `.env` values | Local `@sealdiff/core` parse/seal; Glass Envelope side-by-side preview; strict Zod `.strict()` + forbidden-field rejection (`400`) | A compromised client could place forged strings inside allowed 64-hex seal fields |
| Database compromise | No raw values or `sdl1_` keys stored; 256-bit random project key + HMAC seals | Variable names, snapshot structure, client flags, and same-variable equality patterns are visible |
| Offline dictionary guessing on seals | `HMAC-SHA-256` keyed by a 256-bit random project key instead of plain `SHA-256` | If both the database and the `sdl1_` key leak together, low-entropy values can be brute-forced offline |
| Project key theft in browser | Tab-memory `Map` only; one-time generation display; `"Lock project / clear key"` wipe button; zero persistent browser storage | XSS, malicious browser extensions, or endpoint malware could inspect tab memory while unlocked |
| Compromised frontend delivery | Same-origin Express serving; restrictive Helmet CSP (no `'unsafe-eval'`); zero third-party scripts | A compromised first-party origin server can serve altered JavaScript |
| Cross-user tenant access | Every project-owned query and aggregation explicitly filters by authenticated `ownerId`; cross-user access returns `404` | Relies on session JWT cookie integrity and route-level scoping |
| Stolen CI bearer token | 32-byte CSPRNG token (`sdl_tok_...`); only `SHA-256` hash persisted; environment allowlist; instant revocation (`revokedAt`) | A valid token can call `gate:check` on allowed environments until revoked |
| CSRF / session hijacking | `httpOnly`, `SameSite=Strict`, `Secure` (prod) JWT cookie + `Origin` validation on state-changing requests | Deployment must remain same-origin |
