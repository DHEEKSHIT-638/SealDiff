# ADR 003: Single Same-Origin Express Deployment

- **Status**: Accepted
- **Context**: Cookie-based JWT authentication (`httpOnly`, `SameSite=Strict`) and restrictive CSP (`connect-src 'self'`, `script-src 'self'`) are vulnerable to cross-origin complexity and CORS credential leaks if frontend and API are split across separate origins on free-tier hosting.
- **Decision**: Serve the Vite-built React bundle (`apps/web/dist`) and `/api/v1` from a single Express 5 service in production (`NODE_ENV=production`), using Vite's `/api` dev proxy only during local development.
- **Consequences**:
  - Eliminates cross-origin CORS exposure, enables `SameSite=Strict` cookies plus `Origin` verification, and fits a single free-tier web service deployment with zero paid infrastructure.
