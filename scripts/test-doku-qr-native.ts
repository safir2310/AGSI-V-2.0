/**
 * Uji TAMPILAN BARU: createQrisDokuPayment channelMode "ALL" — harus
 * mengembalikan provider "doku-mcp" + qrString EMVCo asli (QR native) +
 * webUrl invoice "semua metode" (opsional). Jalur cadangan: checkout ganda.
 * Jalankan: npx tsx scripts/test-doku-qr-native.ts
 * Checkout uji Rp1.000 — kedaluwarsa otomatis, tanpa dana berpindah.
 * Nilai rahasia TIDAK dicetak.
 */
import { createQrisDokuPayment, isDokuCheckoutPath } from "../src/lib/qris-doku";

const amount = 1000;
const reference = `UJI-QR-NATIVE-${Date.now()}`;

(async () => {
  const trx = await createQrisDokuPayment({
    amount,
    reference,
    channelMode: "ALL",
    callbackRef: "uji-qr-native",
  });

  console.log("=== HASIL createQrisDokuPayment (ALL, Rp1.000) ===");
  console.log("provider      :", trx.provider ?? "(kosong)");
  console.log("trxId         :", trx.trxId);
  console.log("qrString?     :", trx.qrString ? `ADA (${trx.qrString.length} ch, awal ${trx.qrString.slice(0, 12)}…)` : "TIDAK");
  console.log("paymentUrl?   :", trx.paymentUrl ?? "-");
  console.log("webTrxId?     :", trx.webTrxId ?? "-");
  console.log("webUrl?       :", trx.webUrl ?? "-");
  console.log("qrPage?       :", trx.qrPage ?? false);
  console.log("expiresAt     :", trx.expiresAt ?? "-");
  console.log("isCheckoutPath:", isDokuCheckoutPath());

  const native = !!trx.qrString && !trx.qrPage;
  console.log(native ? "TAMPILAN BARU AKTIF (QR native)" : "FALLBACK checkout ganda (iframe)");
  if (!trx.qrString && !trx.paymentUrl) process.exit(1);
})();
