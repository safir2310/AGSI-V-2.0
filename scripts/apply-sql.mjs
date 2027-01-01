/**
 * Terapkan satu berkas SQL migrasi ke DATABASE_URL aktif via query engine
 * (prisma db execute CLI macet di sandbox ini — jalur engine terbukti jalan).
 * Jalankan: DATABASE_URL=postgres://… node scripts/apply-sql.mjs <berkas.sql>
 */
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const file = process.argv[2];
if (!file) {
  console.error("pemakaian: node scripts/apply-sql.mjs <berkas.sql>");
  process.exit(1);
}
const sql = readFileSync(file, "utf8");
// Pooler pgbouncer (transaction mode) menolak multi-command dalam satu
// prepared statement — pecah per statement (baris berakhir `;`), buang
// statement yang isinya hanya komentar/kosong.
const stmts = sql
  .split(/;[ \t]*(?=\n|$)/)
  .map((s) => s.trim())
  .filter((s) => s.replace(/--[^\n]*/g, "").trim().length > 0);
const p = new PrismaClient({ log: ["error"] });
try {
  for (const [i, st] of stmts.entries()) {
    await p.$executeRawUnsafe(st);
    console.log(`  statement ${i + 1}/${stmts.length} OK`);
  }
  console.log(`SQL terpasang: ${file}`);
  await p.$disconnect();
} catch (e) {
  console.error("GAGAL:", e.message);
  process.exit(1);
}
