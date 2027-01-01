/**
 * Verifikasi cepat tabel GoogleHandoff di DATABASE_URL aktif.
 * Jalankan: DATABASE_URL=postgres://… node scripts/verify-handoff-table.mjs
 */
import { PrismaClient } from "@prisma/client";

const p = new PrismaClient({ log: ["error"] });
try {
  const r = await p.$queryRaw`SELECT count(*)::int AS n FROM "GoogleHandoff"`;
  console.log("tabel GoogleHandoff OK — jumlah baris:", r[0].n);
  await p.$disconnect();
} catch (e) {
  console.error("GAGAL:", e.message);
  process.exit(1);
}
