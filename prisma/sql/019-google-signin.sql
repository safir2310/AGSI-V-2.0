-- 019-google-signin.sql — kolom & tabel Google Sign-In (v1.3.49).
-- MURNI ADITIF & IDEMPOTEN — aman dijalankan berulang di setiap deploy.

-- ===== User: identitas Google =====
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "googleId" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "avatarUrl" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "authProvider" TEXT NOT NULL DEFAULT 'password';
CREATE UNIQUE INDEX IF NOT EXISTS "User_googleId_key" ON "User"("googleId");

-- ===== State OAuth sekali pakai (anti-CSRF + nonce) =====
CREATE TABLE IF NOT EXISTS "GoogleAuthState" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "state" TEXT NOT NULL,
  "nonce" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "GoogleAuthState_state_key" ON "GoogleAuthState"("state");
