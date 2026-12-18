# Sealdiff MongoDB Database Design

Sealdiff defines six Mongoose models in `apps/api/src/models/`. Environments are embedded directly inside `projects` rather than stored in a separate collection.

## 1. Collection Inventory & Delivery Status

| Collection | Model File | Tier | Purpose | Key Indexes | Lifecycle |
|---|---|---|---|---|---|
| `users` | `User.js` | P0-A | Registered user accounts (`bcryptjs` hash) | `{ email: 1 }` unique; `{ demoExpiresAt: 1 }` TTL (`expireAfterSeconds: 0`) | Normal records omit `demoExpiresAt`; seeded demo accounts expire |
| `projects` | `Project.js` | P0-A | Owned workspaces, `keyCheck` verifier, embedded `environments` (max 6) | `{ ownerId: 1, slug: 1 }` unique; `{ ownerId: 1, updatedAt: -1 }`; `{ demoExpiresAt: 1 }` TTL (`0`) | Persistent per owner |
| `snapshots` | `Snapshot.js` | P0-A | Sealed variable names, 64-hex HMAC seals, boolean flags, duplicate counts | `{ projectId: 1, environmentId: 1, createdAt: -1, _id: -1 }`; `{ demoExpiresAt: 1 }` TTL (`0`) | Append-only at API level (no update/delete route) |
| `rules` | `Rule.js` | P0-A | Per-variable `requiredIn` & `relation` (`any \| match \| differ`) | `{ projectId: 1, variableName: 1 }` unique; `{ demoExpiresAt: 1 }` TTL (`0`) | Upsert/delete by project owner |
| `apiTokens` | `ApiToken.js` | P0-B | SHA-256 hashes of CI bearer tokens (`gate:check` scope) | `{ tokenHash: 1 }` unique; `{ projectId: 1, revokedAt: 1 }`; `{ demoExpiresAt: 1 }` TTL (`0`) | Plaintext shown once; revocable via `revokedAt` |
| `waivers` | `Waiver.js` | P1 | Finding-fingerprint-bound temporary exception | `{ projectId: 1, environmentId: 1, variableName: 1, findingCode: 1, findingFingerprint: 1 }` unique; `{ demoExpiresAt: 1 }` TTL (`0`) | Valid only while computed `findingFingerprint` matches; lapses automatically on seal/state change |

## 2. Deterministic Latest-Snapshot Aggregation

Before running any snapshot aggregation, the API verifies authenticated project ownership (`ownerId`). It then executes:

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

- `$match` executes first against the leading `projectId` prefix of `{ projectId: 1, environmentId: 1, createdAt: -1, _id: -1 }`.
- Sorting by `(environmentId: 1, createdAt: -1, _id: -1)` breaks equal-timestamp ties deterministically and ensures historical snapshots are never merged.

## 3. Demo-Only TTL & Query Filtering

- Only seeded demonstration records set `demoExpiresAt` (BSON `Date`). Ordinary user documents omit the field.
- Because MongoDB's background TTL monitor runs asynchronously (~60s intervals), every query and aggregation applies `activeDemoFilter()` (`$or: [{ demoExpiresAt: { $exists: false } }, { demoExpiresAt: null }, { demoExpiresAt: { $gt: now } }]`) so expired demo documents are excluded immediately.

## 4. Index Initialization (`npm run db:indexes`)

`apps/api/src/scripts/initIndexes.js` calls `createIndexes()` (never destructive `syncIndexes()`) for all six models and prints verified `listIndexes()` output.

## 5. Immutability Boundary

Snapshots are append-only through the REST API (`POST` creates a new snapshot; no `PUT`/`PATCH`/`DELETE` snapshot routes exist). This prevents accidental overwrites in the application workflow, but it is **not** a cryptographic WORM ledger against a database administrator with direct MongoDB write access.
