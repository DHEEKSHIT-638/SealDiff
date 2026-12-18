# ADR 002: Raw Values and Project Keys Stay Exclusively Client-Side

- **Status**: Accepted
- **Context**: Uploading `.env` files to a backend parser—even "ephemerally" in memory—creates a server-side secret exposure boundary (reverse proxy logs, crash dumps, middleware bugs, disk swap).
- **Decision**: Parse `.env` files, derive boolean flags, and compute HMAC seals exclusively in browser memory (`apps/web`) or the local CLI process (`apps/cli`) via the shared `@sealdiff/core` package. Show the exact outgoing JSON payload via Glass Envelope before upload, and reject raw-value/file/key fields at the API with HTTP `400`.
- **Consequences**:
  - Demonstrated privacy claim: DevTools Network and Playwright canary tests prove zero raw values or `sdl1_` keys ever cross the wire.
  - Tradeoff: Value-derived flags (`EMPTY`, `PLACEHOLDER`, `LOCALHOST`, `WHITESPACE`, `HASH_CUT`) are client-attested metadata rather than server-verified truths.
