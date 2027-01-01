/**
 * Probe DB produksi lama (db.prisma.io) — daftar tabel + jumlah baris.
 * URL dibaca dari file .dburl-prisma-blue (tidak pernah dicetak).
 * Jalankan: node scripts/probe-old-db.mjs
 */
import { readFileSync, existsSync } from "node:fs";

const CAND = [
  "/tmp/my-project/scripts/.dburl-prisma-blue",
  "/home/z/my-project/scripts/.dburl-prisma-blue",
];
let url = "";
for (const f of CAND) if (existsSync(f)) { url = readFileSync(f, "utf8").trim(); break; }
if (!url) { console.log("URL tidak ditemukan"); process.exit(3); }

const { PrismaClient } = await import("@prisma/client");
const db = new PrismaClient({ datasources: { db: { url } }, log: ["error"] });

try {
  const v = await db.$queryRawUnsafe("SELECT version() AS v");
  console.log("KONEKSI OK |", String(v[0].v).slice(0, 60));
  const tabs = await db.$queryRawUnsafe(
    `SELECT tablename AS t FROM pg_tables WHERE schemaname='public' ORDER BY tablename`
  );
  let total = 0;
  for (const { t } of tabs) {
    const c = await db.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "${t}"`);
    total += c[0].n;
    console.log(`  ${t.padEnd(30)} ${String(c[0].n).padStart(7)} baris`);
  }
  console.log("TOTAL baris:", total);
} catch (e) {
  console.log("GAGAL:", String(e?.message ?? e).replace(/postgres(ql)?:\/\/[^@\s]+@/g, "postgres://***@").slice(0, 220));
  process.exit(1);
} finally {
  await db.$disconnect();
}
