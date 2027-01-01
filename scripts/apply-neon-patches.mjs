/**
 * Terapkan patch SQL idempoten (prisma/sql 001-023) ke database target (Neon).
 * File sqlite-schema.sql diabaikan (hanya untuk SQLite lokal).
 *
 * Pemakaian:
 *   DATABASE_URL="postgres://..." node scripts/apply-neon-patches.mjs [folder-sql]
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

const dir = process.argv[2] || "/tmp/agsi-neon/sql";
const url = process.env.DATABASE_URL;
if (!url || !/^postgres/.test(url)) {
  console.error("DATABASE_URL (postgres) belum diset");
  process.exit(1);
}

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();

const files = readdirSync(dir)
  .filter((f) => f.endsWith(".sql") && f !== "sqlite-schema.sql")
  .sort();

console.log("Jumlah patch:", files.length);
let ok = 0;
let fail = 0;
for (const f of files) {
  const sql = readFileSync(join(dir, f), "utf8");
  try {
    await client.query(sql); // pg mendukung multi-statement (simple query protocol)
    console.log("OK   ", f);
    ok++;
  } catch (e) {
    console.log("GAGAL", f, "->", (e.message || "").slice(0, 160));
    fail++;
  }
}
console.log(`Selesai: ${ok} OK, ${fail} gagal`);
await client.end();
if (fail > 0) process.exit(1);
