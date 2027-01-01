// Fingerprint ALL candidate DBs vs production /api/settings
// Usage: node scripts/fingerprint-all.mjs
// URLs come from scripts/tmp-envs.json (decrypted Vercel envs) + scripts/.dburl-neon + scripts/.dburl-prisma-blue
// No secret values are printed — only hosts + fingerprint rows.
import { readFileSync, existsSync } from "node:fs";
import pg from "pg";

const candidates = [];
try {
  for (const o of JSON.parse(readFileSync("/home/z/my-project/scripts/tmp-dburls.json", "utf8"))) {
    if (o.value?.startsWith("postgres")) candidates.push({ name: `old-project:${o.key}`, url: o.value });
  }
} catch {}
for (const [name, f] of [[".dburl-neon", "scripts/.dburl-neon"], ["dburl-prisma-blue", "scripts/.dburl-prisma-blue"]]) {
  if (existsSync(`/home/z/my-project/${f}`)) {
    const u = readFileSync(`/home/z/my-project/${f}`, "utf8").trim();
    if (u.startsWith("postgres")) candidates.push({ name, url: u });
  }
}

const SQLS = [
  `SELECT 'StoreSetting.banner' AS f, "bannerUpdatedAt"::text AS v, "ewalletEnabled"::text AS extra FROM "StoreSetting" LIMIT 1`,
  `SELECT 'StoreSetting.flags' AS f, ('ewallet='||"ewalletEnabled"||' qris='||"qrisEnabled") AS v, "updatedAt"::text AS extra FROM "StoreSetting" LIMIT 1`,
  `SELECT 'cols' AS f, string_agg(column_name, ',' ORDER BY ordinal_position) AS v, '' AS extra FROM information_schema.columns WHERE table_name='StoreSetting' AND column_name IN ('motion','menuPromo','payChannels','payVaEnabled','courierAnim')`,
  `SELECT 'orders' AS f, COUNT(*)::text AS v, MAX("createdAt")::text AS extra FROM "Order"`,
];

for (const c of candidates) {
  const host = (() => { try { return new URL(c.url.replace("postgres://", "postgresql://")).hostname; } catch { return "?"; } })();
  const client = new pg.Client({
    connectionString: c.url.includes("sslmode=") ? c.url.replace(/sslmode=[^&]+/, "sslmode=no-verify") : c.url + (c.url.includes("?") ? "&" : "?") + "sslmode=no-verify",
    connectionTimeoutMillis: 8000,
  });
  console.log(`\n### ${c.name} (host: ${host})`);
  try {
    await client.connect();
    for (const sql of SQLS) {
      try { const r = await client.query(sql); console.log("  ", r.rows[0]); }
      catch (e) { console.log("   ERR:", e.message.split("\n")[0]); }
    }
  } catch (e) {
    console.log("   CONNECT FAIL:", e.message.split("\n")[0]);
  } finally {
    await client.end().catch(() => {});
  }
}
