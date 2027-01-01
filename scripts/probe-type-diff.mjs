/**
 * Probe perbedaan tipe kolom sumber (db.prisma.io) vs Neon + sampel nilai
 * kolom yang tipenya beda (dipotong, kredensial tidak dicetak).
 * Jalankan: DATABASE_URL="postgres://...neon..." node scripts/probe-type-diff.mjs
 */
import { readFileSync, existsSync } from "node:fs";
import pg from "pg";

const CAND = ["/tmp/my-project/scripts/.dburl-prisma-blue", "/home/z/my-project/scripts/.dburl-prisma-blue"];
let srcUrl = "";
for (const f of CAND) if (existsSync(f)) { srcUrl = readFileSync(f, "utf8").trim(); break; }
const dstUrl = process.env.DATABASE_URL;

const src = new pg.Client({ connectionString: srcUrl });
const dst = new pg.Client({ connectionString: dstUrl });
await src.connect();
await dst.connect();

const srcCols = (await src.query(`SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name, ordinal_position`)).rows;
const dstCols = (await dst.query(`SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name, ordinal_position`)).rows;

const dstMap = new Map(dstCols.map((c) => [`${c.table_name}.${c.column_name}`, c.data_type]));
console.log("=== KOLOM DENGAN TIPE BEDA ===");
const diffs = [];
for (const c of srcCols) {
  const d = dstMap.get(`${c.table_name}.${c.column_name}`);
  if (d && d !== c.data_type) diffs.push({ ...c, dst: d });
}
for (const d of diffs) console.log(`  ${d.table_name}.${d.column_name}: ${d.data_type} (lama) -> ${d.dst} (neon)`);

console.log("=== SAMPEL NILAI (maks 180 char) ===");
for (const d of diffs.slice(0, 8)) {
  const v = (await src.query(`SELECT "${d.column_name}" AS v FROM "${d.table_name}" LIMIT 1`)).rows[0]?.v;
  const t = v === null ? "NULL" : typeof v === "string" ? JSON.stringify(v).slice(0, 180) : `${typeof v}: ${String(JSON.stringify(v)).slice(0, 180)}`;
  console.log(`  ${d.table_name}.${d.column_name} -> ${t}`);
}

console.log("=== KOLOM DI NEON YANG TIDAK ADA DI SUMBER ===");
const srcSet = new Set(srcCols.map((c) => `${c.table_name}.${c.column_name}`));
const dstOnly = dstCols.filter((c) => !srcSet.has(`${c.table_name}.${c.column_name}`));
for (const c of dstOnly.slice(0, 25)) console.log(`  ${c.table_name}.${c.column_name} (${c.data_type})`);

await src.end();
await dst.end();
