-- 020-google-handoff.sql — tabel serah-terima sesi Google utk aplikasi
-- (v1.3.49). MURNI ADITIF & IDEMPOTEN — aman dijalankan berulang.

CREATE TABLE IF NOT EXISTS "GoogleHandoff" (
  "id"        TEXT        NOT NULL PRIMARY KEY,
  "state"     TEXT        NOT NULL,
  "token"     TEXT        NOT NULL,
  "userId"    TEXT        NOT NULL,
  "isNew"     BOOLEAN     NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt"    TIMESTAMP(3)
);

CREATE UNIQUE INDEX IF NOT EXISTS "GoogleHandoff_state_key" ON "GoogleHandoff"("state");
CREATE UNIQUE INDEX IF NOT EXISTS "GoogleHandoff_token_key" ON "GoogleHandoff"("token");
CREATE INDEX IF NOT EXISTS "GoogleHandoff_userId_idx" ON "GoogleHandoff"("userId");
