-- The native app's access: a one-time pairing code, then a read-only token. Only hashes are stored.
CREATE TABLE native_keys (
  hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('code', 'token')),
  expires_at TEXT NOT NULL
);
