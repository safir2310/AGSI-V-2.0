/**
 * Salin seluruh data dari DB produksi lama (db.prisma.io) ke Neon.
 * - URL sumber dibaca dari file .dburl-prisma-blue (tidak pernah dicetak)
 * - URL tujuan lewat env DATABASE_URL (Neon)
 * - Urutan tabel: topological sort berdasarkan foreign key
 * - Kolom: irisan kolom kedua database
 * - INSERT multi-baris ON CONFLICT DO NOTHING (aman dijalankan ulang)
 * - Sequence serial/identity diperbaiki otomatis setelah salin
 * Jalankan: DATABASE_URL="postgres://...neon..." node scripts/copy-old-to-neon.mjs
 */
import { readFileSync, existsSync } from "node:fs";
import pg from "pg";

const CAND = [
  "/tmp/my-project/scripts/.dburl-prisma-blue",
  "/home/z/my-project/scripts/.dburl-prisma-blue",
];
let srcUrl = "";
for (const f of CAND) if (existsSync(f)) { srcUrl = readFileSync(f, "utf8").trim(); break; }
if (!srcUrl) { console.error("URL sumber tidak ditemukan"); process.exit(3); }
const dstUrl = process.env.DATABASE_URL;
if (!dstUrl || !/^postgres/.test(dstUrl)) { console.error("DATABASE_URL (Neon) belum diset"); process.exit(3); }

const src = new pg.Client({ connectionString: srcUrl });
const dst = new pg.Client({ connectionString: dstUrl });
await src.connect();
await dst.connect();

// 1. Daftar tabel sumber
const srcTables = (await src.query(`SELECT tablename AS t FROM pg_tables WHERE schemaname='public' ORDER BY tablename`)).rows.map((r) => r.t);

// 2. Kolom kedua sisi (irisan) + tipe data
const srcCols = (await src.query(`SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name, ordinal_position`)).rows;
const dstCols = (await dst.query(`SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema='public'`)).rows;
const colSet = {}; // tabel -> [{name, type}]
for (const r of srcCols) {
  const ada = dstCols.some((d) => d.table_name === r.table_name && d.column_name === r.column_name);
  if (ada) (colSet[r.table_name] ??= []).push({ name: r.column_name, type: r.data_type });
}
const JSON_TYPES = new Set(["json", "jsonb"]);

// 3. Graf FK + topological sort (induk dulu)
const fks = (await src.query(`SELECT conrelid::regclass::text AS tbl, confrelid::regclass::text AS ref FROM pg_constraint WHERE contype='f' AND connamespace='public'::regnamespace`)).rows;
const deps = {};
for (const r of fks) {
  const t = r.tbl.replace(/"/g, ""), f = r.ref.replace(/"/g, "");
  if (t !== f && srcTables.includes(f)) (deps[t] ??= new Set()).add(f);
}
const order = [], seen = {}, visiting = {};
function visit(t) {
  if (seen[t]) return;
  if (visiting[t]) return; // hindari siklus
  visiting[t] = true;
  for (const d of deps[t] || []) visit(d);
  visiting[t] = false;
  seen[t] = true;
  order.push(t);
}
for (const t of srcTables) visit(t);

// 4. Salin data
let grand = 0;
const masalah = [];
console.log("=== PENYALINAN ===");
for (const t of order) {
  const cols = colSet[t] || [];
  if (!cols.length) { console.log(`  ${t.padEnd(26)} (tidak ada kolom bersama) LEWAT`); continue; }
  const cnt = (await src.query(`SELECT count(*)::int AS n FROM "${t}"`)).rows[0].n;
  if (cnt === 0) { console.log(`  ${t.padEnd(26)} 0 baris (kosong)`); continue; }
  const rows = (await src.query(`SELECT ${cols.map((c) => `"${c.name}"`).join(", ")} FROM "${t}"`)).rows;
  let inserted = 0;
  const CHUNK = 100;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const part = rows.slice(i, i + CHUNK);
    const params = [];
    const values = part.map((row) => {
      const ph = cols.map((c) => {
        const v = row[c.name];
        // jsonb: nilai dari pg sudah di-parse ke JS — string-kan kembali agar
        // jsonb tujuan identik 100% dengan sumber (string/objek apa pun, lossless)
        params.push(JSON_TYPES.has(c.type) ? (v === null ? null : JSON.stringify(v)) : v);
        return `$${params.length}`;
      });
      return `(${ph.join(", ")})`;
    });
    const sql = `INSERT INTO "${t}" (${cols.map((c) => `"${c.name}"`).join(", ")}) VALUES ${values.join(", ")} ON CONFLICT DO NOTHING`;
    const res = await dst.query(sql, params);
    inserted += res.rowCount;
  }
  grand += rows.length;
  const flag = rows.length === inserted ? "" : "  !! SELISIH";
  if (rows.length !== inserted) masalah.push(t);
  console.log(`  ${t.padEnd(26)} ${String(rows.length).padStart(7)} baris -> ${inserted} tersalin${flag}`);
}
console.log("TOTAL baris diproses:", grand);

// 5. Perbaiki sequence (serial/identity)
const seqs = (await dst.query(`SELECT sequencename FROM pg_sequences WHERE schemaname='public'`)).rows;
for (const s of seqs) {
  const own = (await dst.query(
    `SELECT table_name AS tbl, column_name AS col, pg_get_serial_sequence(quote_ident(table_name), column_name) AS seq
     FROM information_schema.columns
     WHERE table_schema='public' AND column_default LIKE 'nextval%' AND pg_get_serial_sequence(quote_ident(table_name), column_name) LIKE '%${s.sequencename}' LIMIT 1`
  )).rows[0];
  if (!own) continue;
  await dst.query(`SELECT setval('${s.sequencename}', (SELECT COALESCE(MAX("${own.col}"), 0) FROM "${own.tbl}") + 1, false)`);
  console.log(`  sequence ${s.sequencename} -> lanjut dari MAX(${own.tbl}.${own.col})`);
}

// 6. Verifikasi jumlah baris sumber vs tujuan
console.log("=== VERIFIKASI ===");
const dstTables = (await dst.query(`SELECT tablename AS t FROM pg_tables WHERE schemaname='public' ORDER BY tablename`)).rows.map((r) => r.t);
let semuaCocok = true;
const gabung = Array.from(new Set([...srcTables, ...dstTables]));
for (const t of gabung) {
  const a = srcTables.includes(t) ? (await src.query(`SELECT count(*)::int AS n FROM "${t}"`)).rows[0].n : 0;
  const b = dstTables.includes(t) ? (await dst.query(`SELECT count(*)::int AS n FROM "${t}"`)).rows[0].n : 0;
  const cocok = a === b;
  if (!cocok) semuaCocok = false;
  console.log(`  ${t.padEnd(26)} sumber=${String(a).padStart(7)} neon=${String(b).padStart(7)} ${cocok ? "COCOK" : "SELISIH !!"}`);
}
console.log(semuaCocok && masalah.length === 0 ? "MIGRASI DATA SELESAI — SEMUA COCOK" : "ADA SELISIH — periksa tabel bertanda !!");

await src.end();
await dst.end();
