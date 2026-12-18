# ADR 001: Project-Scoped HMAC-SHA-256 Seals Over Plain Hashing or Reversible Encryption

- **Status**: Accepted
- **Context**: Sealdiff must detect identical values across environments (e.g., `JWT_SECRET` reused between `staging` and `production`, or `match`/`differ` rules) without transmitting or storing plaintext `.env` values.
- **Decision**: Compute `HMAC-SHA-256` keyed by a client-held 256-bit random key (`sdl1_...`) using domain-separated UTF-8 messages (`"sealdiff:v1:value\0" + projectId + "\0" + variableName + "\0" + parsedValue`).
- **Consequences**:
  - Plain SHA-256 hashes of low-entropy configuration values (ports, booleans, weak secrets) are vulnerable to offline dictionary guessing on DB compromise; HMAC with a 256-bit key prevents offline guessing without the key.
  - Unlike reversible ciphertext (AES-GCM), Sealdiff never stores anything that can decrypt back into raw secrets, minimizing database breach blast radius.
  - Tradeoff: Losing the project key means users cannot compare new uploads against historical seals without re-uploading all environments under a new project.
