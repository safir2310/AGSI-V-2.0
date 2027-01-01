/**
 * Backup JSON semua tabel DB produksi lama (db.prisma.io).
 * URL dibaca dari file .dburl-prisma-blue (tidak pernah dicetak).
 * Hasil: /home/z/my-project/db/dump-old-<timestamp>.json
 * Jalankan: node scripts/dump-old-db-json.mjs
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync } from "node:fs";

const CAND = [
  "/tmp/my-project/scripts/.dburl-prisma-blue",
  "/home/z/my-project/scripts/.dburl-prisma-blue",
];
let url = "";
for (const f of CAND) if (existsSync(f)) { url = readFileSync(f, "utf8").trim(); break; }
if (!url) { console.log("URL sumber tidak ditemukan"); process.exit(3); }

const { PrismaClient } = await import("@prisma/client");
const db = new PrismaClient({ datasources: { db: { url } }, log: ["error"] });

try {
  const tabs = await db.$queryRawUnsafe(
    `SELECT tablename AS t FROM pg_tables WHERE schemaname='public' ORDER BY tablename`
  );
  const out = { dumpedAt: new Date().toISOString(), source: "db.prisma.io", tables: {} };
  let total = 0;
  for (const { t } of tabs) {
    const rows = await db.$queryRawUnsafe(`SELECT * FROM "${t}"`);
    out.tables[t] = rows;
    total += rows.length;
    console.log(`  ${t.padEnd(26)} ${String(rows.length).padStart(7)} baris`);
  }
  mkdirSync("/home/z/my-project/db", { recursive: true });
  const f = `/home/z/my-project/db/dump-old-${Date.now()}.json`;
  writeFileSync(f, JSON.stringify(out));
  const mb = (statSync(f).size / 1048576).toFixed(1);
  console.log(`SELESAI: ${total} baris -> ${f} (${mb} MB)`);
} catch (e) {
  console.log("GAGAL:", String(e?.message ?? e).replace(/postgres(ql)?:\/\/[^@\s]+@/g, "postgres://***@").slice(0, 200));
  process.exit(1);
} finally {
  await db.$disconnect();
}
