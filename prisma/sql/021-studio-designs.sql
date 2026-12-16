-- 021-studio-designs.sql — tabel proyek desain AGSI POSTER & BANNER STUDIO
-- (v1.4.0). MURNI ADITIF & IDEMPOTEN — aman dijalankan berulang.

CREATE TABLE IF NOT EXISTS "DesignProject" (
  "id"         TEXT         NOT NULL PRIMARY KEY,
  "userId"     TEXT         NOT NULL,
  "name"       TEXT         NOT NULL DEFAULT 'Desain Tanpa Judul',
  "folder"     TEXT         NOT NULL DEFAULT 'Umum',
  "favorite"   BOOLEAN      NOT NULL DEFAULT false,
  "width"      INTEGER      NOT NULL DEFAULT 1080,
  "height"     INTEGER      NOT NULL DEFAULT 1080,
  -- JSON desain (bg + daftar elemen): teks/gambar/bentuk/QR dsb.
  "data"       JSONB        NOT NULL,
  -- thumbnail kecil (dataURL JPEG ~300px) untuk daftar proyek
  "thumbnail"  TEXT,
  -- riwayat versi: [{ at, data }] (maks 15 — dipangkas server)
  "versions"   JSONB        NOT NULL DEFAULT '[]'::jsonb,
  -- riwayat ekspor: [{ at, format, resolution, kb }]
  "exportLog"  JSONB        NOT NULL DEFAULT '[]'::jsonb,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "DesignProject_userId_idx" ON "DesignProject"("userId");
CREATE INDEX IF NOT EXISTS "DesignProject_updatedAt_idx" ON "DesignProject"("updatedAt");
