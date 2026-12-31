#!/usr/bin/env python3
"""switch-domain-3-0.py — pindahkan semua referensi domain produksi AGSI ke
https://agsi-v-3-0.vercel.app (alias lama mati HTTP 402) + naikkan versi APK
ke 1.3.51 (versionCode 65). Idempoten: penggantian berbasis pasangan persis.
"""
import pathlib

ROOT = pathlib.Path("/home/z/my-project")
OLD_HOSTS = ("agsi-v-2-0.vercel.app", "ayamgepreksambalijo.vercel.app")
NEW = "agsi-v-3-0.vercel.app"

# (file, [(old, new), ...]) — penggantian string persis
JOBS = [
    ("prisma/schema.prisma", [
        ("""  // Prisma Postgres (Vercel-ready): postgres://…@db.prisma.io:5432/postgres?sslmode=require
  // variabel DATABASE_URL dipakai CLI (db push) sekaligus runtime aplikasi.
  provider = "postgresql"
  url      = env("DATABASE_URL")""",
         """  // NEON POSTGRES (Vercel) — ep-late-brook-bsm5k0ie (aws ap-southeast-1).
  // Runtime: DATABASE_URL = endpoint POOLED (PgBouncer) → param `pgbouncer=true`
  // mematikan prepared statement. directUrl: endpoint langsung khusus CLI/migrate.
  // Era sebelumnya: Supabase, Turso/libSQL (prisma/sql/sqlite-schema.sql), Prisma Postgres.
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")"""),
    ]),
    ("src/lib/qris-config.ts", [
        ('"https://agsi-v-2-0.vercel.app/api/webhooks/qris"', f'"https://{NEW}/api/webhooks/qris"'),
        ('"https://agsi-v-2-0.vercel.app"\n)', f'"https://{NEW}"\n)'),
    ]),
    ("src/lib/google-auth.ts", [
        ('return fromEnv || "https://ayamgepreksambalijo.vercel.app";', f'return fromEnv || "https://{NEW}";'),
        ("(alias agsi-v-2-0.vercel.app", f"(alias {NEW}"),
    ]),
    ("src/app/kebijakan-privasi/page.tsx", [
        ("<b>agsi-v-2-0.vercel.app/kebijakan-privasi</b>", f"<b>{NEW}/kebijakan-privasi</b>"),
    ]),
    ("src/lib/biometric-client.ts", [
        ('"Masuk ke agsi-v-2-0.vercel.app', f'"Masuk ke {NEW}'),
    ]),
    ("src/components/admin/PosterGeneratorSheet.tsx", [
        ('"https://agsi-v-2-0.vercel.app/unduh"', f'"https://{NEW}/unduh"'),
    ]),
    ("src/components/studio/StudioPanels.tsx", [
        ('"https://ayamgepreksambalijo.vercel.app"', f'"https://{NEW}"'),
    ]),
    ("download/agsi-android/gradle.properties", [
        ("# - Produksi (default) : https://agsi-v-2-0.vercel.app", f"# - Produksi (default) : https://{NEW}"),
        ("WEB_APP_URL=https://agsi-v-2-0.vercel.app", f"WEB_APP_URL=https://{NEW}"),
    ]),
    ("download/agsi-android/app/src/main/java/com/agsi/app/SiteConfig.kt", [
        ('private const val PRIMARY_HOST = "agsi-v-2-0.vercel.app"', f'private const val PRIMARY_HOST = "{NEW}"'),
    ]),
    ("download/agsi-android/app/build.gradle.kts", [
        ("versionCode = 64", "versionCode = 65"),
        ('versionName = "1.3.50"', 'versionName = "1.3.51"'),
    ]),
    ("src/lib/app-version.ts", [
        (""" *  sesi berjalan. */
export const LATEST_APP_VERSION = "1.3.50";""",
         """ *  sesi berjalan.
 *  1.3.51 — DOMAIN PRODUKSI BARU: URL internal (QR unduh, webhook DOKU,
 *  fallback origin OAuth, WEB_APP_URL APK) pindah ke https://agsi-v-3-0.vercel.app
 *  karena alias lama agsi-v-2-0.vercel.app mati (HTTP 402 Payment required).
 *  APK dibangun ulang agar perangkat terpasang kembali bisa dipakai. */
export const LATEST_APP_VERSION = "1.3.51";"""),
    ]),
    (".gitignore", [
        ("# keranjang kerja sementara (frame video, montase, hasil render studio)\nscripts/tmp/\n", ""),
        ("public/agsi-app.apk\n", "public/agsi-app.apk\nscripts/tmp/\ndownload/backup-db-lama-agsi.json\n"),
    ]),
]

changed = skipped = 0
for rel, pairs in JOBS:
    p = ROOT / rel
    text = p.read_text()
    orig = text
    for old, new in pairs:
        if old in text:
            text = text.replace(old, new)
        elif new in text:
            skipped += 1  # sudah diterapkan (idempoten)
            continue
        else:
            print(f"  ⚠ pola tidak ditemukan di {rel}: {old[:60]!r}")
    if text != orig:
        p.write_text(text)
        changed += 1
        print(f"  ✓ {rel}")
    else:
        print(f"  • {rel} (tidak berubah)")

print(f"\nselesai: {changed} file berubah, {skipped} penggantian sudah ada")
