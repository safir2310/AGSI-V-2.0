/**
 * Smoke test fallback kredensial ter-embed (Google + DOKU) — tanpa env.
 * Jalankan: npx tsx scripts/smoke-embed.ts
 * Nilai rahasia hanya dicetak TERMASK; gagal = exit 1.
 */
import { googleOAuthConfig } from "../src/lib/google-auth";
import {
  DOKU_CLIENT_ID,
  DOKU_CLIENT_SECRET,
  DOKU_API_KEY,
  DOKU_IS_PRODUCTION,
  DOKU_API_BASE,
  DOKU_CHECKOUT_READY,
  DOKU_APIKEY_READY,
  DOKU_ENABLED,
} from "../src/lib/qris-config";

function mask(s: string): string {
  return s ? `${s.slice(0, 6)}…(${s.length}ch)` : "(kosong)";
}

const g = googleOAuthConfig();
console.log("google.enabled     :", g.enabled, "| clientId:", mask(g.clientId), "| secret:", mask(g.clientSecret));
console.log("doku.clientId      :", DOKU_CLIENT_ID);
console.log("doku.clientSecret  :", mask(DOKU_CLIENT_SECRET));
console.log("doku.apiKey        :", mask(DOKU_API_KEY));
console.log("doku.isProduction  :", DOKU_IS_PRODUCTION, "| apiBase:", DOKU_API_BASE);
console.log("doku.checkoutReady :", DOKU_CHECKOUT_READY, "| apiKeyReady:", DOKU_APIKEY_READY, "| ENABLED:", DOKU_ENABLED);

const ok =
  g.enabled &&
  DOKU_ENABLED &&
  DOKU_CHECKOUT_READY &&
  DOKU_APIKEY_READY &&
  DOKU_IS_PRODUCTION &&
  DOKU_API_BASE.includes("api.doku.com") &&
  /^BRN-\d{4}-\d+$/.test(DOKU_CLIENT_ID);
console.log(ok ? "SMOKE OK" : "SMOKE GAGAL");
if (!ok) process.exit(1);
