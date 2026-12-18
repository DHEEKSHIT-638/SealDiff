# Package Compatibility Record

Date checked: 17/12/2026

Operating system: Windows 11
Node.js version: v24.15.0
npm version: 11.13.0
Registry URL: https://registry.npmjs.org/

## Registry results

Full output: [PACKAGE_PREFLIGHT.txt](PACKAGE_PREFLIGHT.txt)

## Final selected versions

- Node.js: `24.15.0` (pinned in `.nvmrc` and CI; supported per `docs/IMPLEMENTATION_PLAN.md` Section 2.4)
- React / React DOM: `19.3.1`
- Vite: `8.4.4` (`@vitejs/plugin-react`: `6.3.1`)
- React Router: `8.5.5`
- TanStack React Query: `5.108.7`
- Express: `5.3.0`
- Mongoose: `9.13.6` (driver `mongodb: ~7.9`)
- Zod: `4.6.7`
- Helmet: `9.0.0`
- express-rate-limit: `8.7.6`
- cookie-parser: `1.4.7`
- jsonwebtoken: `9.0.3`
- bcryptjs: `3.0.3` (pure JS, zero native build tools required)
- dotenv: `18.0.10`
- Vitest / `@vitest/coverage-v8`: `5.1.2`
- Supertest: `7.3.2`
- `@testing-library/dom`: `10.4.2` / `jsdom`: `31.3.0` / `@testing-library/react`: `16.3.3` / `@testing-library/jest-dom`: `8.0.0`
- ESLint: `10.17.0` (`@eslint/js`: `10.0.1`, `globals`: `17.15.0`, `eslint-plugin-react-hooks`: `7.1.1`, `eslint-plugin-react-refresh`: `0.5.8`)
- Deferred to Phase 2 / Phase 4 as needed: `mongodb-memory-server` (`12.0.0`), `playwright` / `@playwright/test` (`1.66.0`)

## Compatibility decisions

1. **Node.js 24.15.0 LTS alignment**: Local environment runs Node `v24.15.0`. All selected latest stable packages (`vite@8.4.4`, `vitest@5.1.2`, `react-router@8.5.5`, `helmet@9.0.0`, `mongoose@9.13.6`, `eslint@10.17.0`, `jsdom@31.3.0`) explicitly list Node 24 (`>=24`, `^24.0.0`, or `>=22.22.0`) as supported in `engines.node`. Pinned `.nvmrc` to `24.15.0` and matched CI to avoid runtime drift.
2. **Vitest + Vite + React plugin**: `vitest@5.1.2` explicitly lists `vite: ^8.0.0` in `peerDependencies`, matching `vite@8.4.4` and `@vitejs/plugin-react@6.3.1`.
3. **Pure-JS password hashing**: Selected `bcryptjs@3.0.3` over native `argon2` to eliminate Windows native C++ toolchain issues while preserving bcrypt format compatibility.
4. **Testing library & ESLint 10**: `@testing-library/jest-dom@8.0.0` targets `vitest >=5 <6`; `@testing-library/dom@10.4.2` satisfies both `@testing-library/react@16.3.3` and `@testing-library/jest-dom@8.0.0`; `eslint-plugin-react-hooks@7.1.1` and `eslint-plugin-react-refresh@0.5.8` both support `eslint ^10.0.0`.

## Verification

- `npm ls --all`: Exit 0 (349 packages audited, 0 missing/invalid dependencies, 0 vulnerabilities)
- `npm run lint`: Exit 0 (`eslint .`)
- `npm test`: Exit 0 (4 test files passed, 10 tests passed across `core`, `cli`, `api`, `web`)
- Production build: Exit 0 (`vite build` produced `apps/web/dist` in 738ms)
- Result: Pass (Phase 0 baseline verified on Node v24.15.0 / npm 11.13.0)
