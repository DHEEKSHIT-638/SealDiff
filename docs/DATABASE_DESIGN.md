# Sealdiff MongoDB Database Design

Sealdiff defines six Mongoose models in `apps/api/src/models/`. Environments (`local`, `staging`, `production`, up to 6 per project) are **embedded directly inside `projects`** rather than stored in a separate collection so project ownership checks, environment metadata, and ordering stay atomic within one owner-scoped query.

## 1. Collection Relationship Diagram

```mermaid
erDiagram
  USERS ||--o{ PROJECTS : "owns (ownerId)"
  PROJECTS ||--o{ SNAPSHOTS : "has (projectId)"
  PROJECTS ||--o{ RULES : "defines (projectId)"
  PROJECTS ||--o{ API_TOKENS : "issues (projectId)"
  PROJECTS ||--o{ WAIVERS : "scopes (projectId)"
  USERS ||--o{ SNAPSHOTS : "uploads (createdBy)"

  USERS {
    ObjectId _id PK
    string email UK
    string name
    string passwordHash
    date demoExpiresAt
  }
  PROJECTS {
    ObjectId _id PK
    ObjectId ownerId FK
    string name
    string slug
    string status
    string keyCheck
    array environments
    date demoExpiresAt
  }
  SNAPSHOTS {
    ObjectId _id PK
    ObjectId projectId FK
    ObjectId environmentId
    ObjectId createdBy FK
    string source
    array entries
    array duplicates
    date demoExpiresAt
    date createdAt
  }
  RULES {
    ObjectId _id PK
    ObjectId projectId FK
    string variableName
    array requiredIn
    string relation
    date demoExpiresAt
  }
  API_TOKENS {
    ObjectId _id PK
    ObjectId projectId FK
    string name
    string tokenHash UK
    array scopes
    array allowedEnvironmentIds
    date lastUsedAt
    date revokedAt
    date demoExpiresAt
  }
  WAIVERS {
    ObjectId _id PK
    ObjectId projectId FK
    ObjectId environmentId
    string variableName
    string findingCode
    string findingFingerprint
    string reason
    date demoExpiresAt
  }
```

## 2. Collection Inventory & Delivery Status

| Collection | Model File | Tier | Purpose | Key Indexes | Lifecycle |
|---|---|---|---|---|---|
| `users` | `User.js` | P0-A | Registered user accounts (`bcryptjs` hash, cost `12`) | `{ email: 1 }` unique; `{ demoExpiresAt: 1 }` TTL (`expireAfterSeconds: 0`) | Normal records omit `demoExpiresAt`; seeded demo accounts expire |
| `projects` | `Project.js` | P0-A | Owned workspaces, `keyCheck` verifier, embedded `environments` (max 6) | `{ ownerId: 1, slug: 1 }` unique; `{ ownerId: 1, updatedAt: -1 }`; `{ demoExpiresAt: 1 }` TTL (`0`) | Persistent per owner |
| `snapshots` | `Snapshot.js` | P0-A | Sealed variable names, 64-hex HMAC seals, boolean flags, duplicate counts | `{ projectId: 1, environmentId: 1, createdAt: -1, _id: -1 }`; `{ demoExpiresAt: 1 }` TTL (`0`) | Append-only at API level (no update/delete route) |
| `rules` | `Rule.js` | P0-A | Per-variable `requiredIn` & `relation` (`any \| match \| differ`) | `{ projectId: 1, variableName: 1 }` unique; `{ demoExpiresAt: 1 }` TTL (`0`) | Upsert/delete by project owner |
| `apiTokens` | `ApiToken.js` | P0-B | `SHA-256` hashes of CI bearer tokens (`gate:check` scope) | `{ tokenHash: 1 }` unique; `{ projectId: 1, revokedAt: 1 }`; `{ demoExpiresAt: 1 }` TTL (`0`) | Plaintext shown once; revocable via `revokedAt` |
| `waivers` | `Waiver.js` | P1 | Finding-fingerprint-bound temporary exception | `{ projectId: 1, environmentId: 1, variableName: 1, findingCode: 1, findingFingerprint: 1 }` unique; `{ demoExpiresAt: 1 }` TTL (`0`) | Valid only while computed `findingFingerprint` matches; lapses automatically on seal/state change |

## 3. Deterministic Latest-Snapshot Aggregation

Before running any snapshot aggregation, the API verifies authenticated project ownership (`ownerId`). It then executes `getLatestSnapshotsByEnvironment(projectId)`:

```js
const latestSnapshots = await Snapshot.aggregate([
  {
    $match: {
      projectId: new mongoose.Types.ObjectId(String(projectId)),
      ...activeDemoFilter()
    }
  },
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

Why this pipeline is structured this way:
- `$match` executes first against the leading `projectId` prefix of `{ projectId: 1, environmentId: 1, createdAt: -1, _id: -1 }`.
- Sorting by `(environmentId: 1, createdAt: -1, _id: -1)` breaks equal-timestamp ties deterministically (for rapid consecutive uploads in tests or CI) and selects only the newest snapshot per environment without merging entries from older uploads.

## 4. Demo-Only TTL & Query Filtering

- Only seeded demonstration records set `demoExpiresAt` (BSON `Date`, defaulting to 30 days via `DEMO_DATA_TTL_DAYS`). Ordinary user documents omit `demoExpiresAt` completely and never expire.
- Because MongoDB's background TTL monitor runs asynchronously (~60-second intervals), every query, mutation, and aggregation applies `activeDemoFilter()` (`$or: [{ demoExpiresAt: { $exists: false } }, { demoExpiresAt: null }, { demoExpiresAt: { $gt: now } }]`) so expired demo records become inaccessible immediately rather than waiting for background cleanup.

## 5. Index Initialization (`npm run db:indexes`)

`apps/api/src/scripts/initIndexes.js` calls `createIndexes()` (never destructive `syncIndexes()`) for all six models and prints verified `listIndexes()` output so index creation is idempotent and safe against existing data.

## 6. Immutability Boundary

Snapshots are append-only through the REST API (`POST` creates a new snapshot; no `PUT`/`PATCH`/`DELETE` snapshot routes exist). This preserves auditability and historical seal diffs across application workflows, though it is not a cryptographic WORM store against a database administrator with direct MongoDB write privileges.
