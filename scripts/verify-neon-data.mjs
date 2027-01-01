/**
 * Verifikasi data hasil migrasi di Neon (ringkas, tanpa data sensitif).
 * Jalankan: DATABASE_URL="postgres://...neon..." node scripts/verify-neon-data.mjs
 */
const pg = (await import("pg")).default;
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

const q = async (sql) => (await db.query(sql)).rows;

const prod = await q(`SELECT count(*)::int AS n FROM "Product"`);
const nama = await q(`SELECT name FROM "Product" ORDER BY "createdAt" LIMIT 4`);
const roles = await q(`SELECT role, count(*)::int AS n FROM "User" GROUP BY role ORDER BY n DESC`);
const order = await q(`SELECT count(*)::int AS n, COALESCE(sum(total), 0)::bigint AS total FROM "Order"`);
const chat = await q(`SELECT count(*)::int AS n FROM "ChatMessage"`);
const sesi = await q(`SELECT count(*)::int AS n FROM "Session"`);
const voucher = await q(`SELECT count(*)::int AS n FROM "Voucher"`);
const media = await q(`SELECT "bannerImageData" IS NOT NULL AS banner_ada, LENGTH("bannerImageData") AS banner_len, LENGTH("menuHeroImageData") AS hero_len, LENGTH("videoPromoSlot1Data") AS video_len FROM "StoreSetting" LIMIT 1`);

console.log("Produk      :", prod[0].n, "| contoh:", nama.map((r) => r.name).join(", "));
console.log("Peran user  :", roles.map((r) => `${r.role}=${r.n}`).join(", "));
console.log("Order       :", order[0].n, "| total nilai:", order[0].total);
console.log("Sesi aktif  :", sesi[0].n, "| pesan chat:", chat[0].n, "| voucher:", voucher[0].n);
if (media.length) console.log("Media settings:", `banner ada=${media[0].banner_ada} (${media[0].banner_len ?? 0} B) | hero=${media[0].hero_len ?? 0} B | video=${media[0].video_len ?? 0} B`);

await db.end();
