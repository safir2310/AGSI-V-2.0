/**
 * Uji kredensial DOKU yang dibaca dari ENV (DOKU_CLIENT_ID / DOKU_CLIENT_SECRET /
 * DOKU_API_KEY / DOKU_IS_PRODUCTION) — kredensial TIDAK di-commit (repo publik).
 * Jalankan: DOKU_CLIENT_ID=... DOKU_CLIENT_SECRET=... DOKU_IS_PRODUCTION=true \
 *   npx tsx scripts/test-doku-embed.ts
 * Membuat 1 checkout uji Rp1.000 (tidak memotong dana — kedaluwarsa otomatis).
 * Nilai rahasia TIDAK dicetak.
 */
import {
  DOKU_CLIENT_ID,
  DOKU_CLIENT_SECRET,
  DOKU_API_KEY,
  DOKU_API_BASE,
  DOKU_IS_PRODUCTION,
  DOKU_SNAP_READY,
  DOKU_CHECKOUT_READY,
  DOKU_APIKEY_READY,
  DOKU_ENABLED,
} from "../src/lib/qris-config";
import { createQrisDokuPayment, getQrisDokuStatus, isDokuCheckoutPath } from "../src/lib/qris-doku";

function mask(s: string): string {
  return s ? `${s.slice(0, 6)}…(${s.length}ch)` : "(kosong)";
}

console.log("=== UJI KREDENSIAL DOKU (dari env) ===");
console.log("CLIENT_ID      :", DOKU_CLIENT_ID);
console.log("SECRET         :", mask(DOKU_CLIENT_SECRET));
console.log("API_KEY        :", mask(DOKU_API_KEY));
console.log("API_BASE       :", DOKU_API_BASE);
console.log("IS_PRODUCTION  :", DOKU_IS_PRODUCTION);
console.log("SNAP_READY     :", DOKU_SNAP_READY);
console.log("CHECKOUT_READY :", DOKU_CHECKOUT_READY);
console.log("APIKEY_READY   :", DOKU_APIKEY_READY);
console.log("DOKU_ENABLED   :", DOKU_ENABLED);

const bentukOk =
  /^BRN-\d{4}-\d+$/.test(DOKU_CLIENT_ID) &&
  DOKU_CLIENT_SECRET.length >= 20 &&
  DOKU_API_KEY.startsWith("doku_key_");
console.log("bentuk kredensial ok:", bentukOk);
if (!bentukOk || !DOKU_ENABLED) process.exit(1);

(async () => {
  console.log("\n=== createQrisDokuPayment (mode ALL, Rp1.000) ===");
  const t = await createQrisDokuPayment({
    amount: 1000,
    reference: `UJI-DOKU-${Date.now()}`,
    channelMode: "ALL",
    callbackRef: "uji-doku",
  });
  console.log("trxId :", t.trxId);
  console.log("url   :", "paymentUrl" in t ? (t as { paymentUrl?: string }).paymentUrl : "(lihat objek)");
  console.log("expiresAt:", t.expiresAt);
  console.log("jalur checkout:", isDokuCheckoutPath());

  console.log("\n=== getQrisDokuStatus ===");
  const st = await getQrisDokuStatus(t.trxId);
  console.log("status:", st);

  console.log("\n✅ ALUR PEMBAYARAN DOKU AKTIF & TERUJI (kredensial env valid)");
})().catch((e) => {
  console.error("❌ GAGAL:", e instanceof Error ? e.message : e);
  process.exit(1);
});
