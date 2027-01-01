import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCurrentUser, isAdminRole } from "@/lib/auth";
import { buildQrisPayload, QRIS_MERCHANT_ID, QRIS_MERCHANT_NAME } from "@/lib/qris";
import {
  createQrisGatewayPayment,
  QRIS_SANDBOX_ENABLED,
} from "@/lib/qris-gateway";
import {
  CASAKU_ENABLED,
  DANA_ENABLED,
  DANA_IS_PRODUCTION,
  DOKU_ENABLED,
  DOKU_IS_PRODUCTION,
  MIDTRANS_ENABLED,
  MIDTRANS_IS_PRODUCTION,
} from "@/lib/qris-config";
import { cancelQrisOrderIfExpired, QRIS_PAYMENT_TIMEOUT_MS } from "@/lib/order-expiry";
import { isDigitalPayment } from "@/lib/payments";

/** Penyedia aktif — untuk label layar pembayaran */
const PROVIDER = DOKU_ENABLED
  ? DOKU_IS_PRODUCTION
    ? "doku"
    : "doku-sandbox"
  : DANA_ENABLED
  ? DANA_IS_PRODUCTION
    ? "dana"
    : "dana-sandbox"
  : CASAKU_ENABLED
    ? "casaku"
    : MIDTRANS_ENABLED
      ? MIDTRANS_IS_PRODUCTION
        ? "midtrans"
        : "midtrans-sandbox"
      : "internal";

type Params = { params: Promise<{ id: string }> };

/**
 * GET /api/orders/[id]/qris
 * Kode bayar QRIS untuk sebuah pesanan.
 *
 * Utama: buat transaksi QRIS DINAMIS di penyedia gateway (verifikasi otomatis
 * aktif — sistem akan melunaskan pesanan saat dana masuk).
 * Fallback: bila gateway error/tidak aktif, kode QRIS lokal tetap ditampilkan
 * (mode LOCAL, autoVerify false) supaya pelanggan tetap bisa melihat kodenya.
 */
export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Silakan masuk." }, { status: 401 });
  }

  const order = await db.order.findUnique({ where: { id } });
  if (!order) {
    return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
  }

  const allowed =
    isAdminRole(user.role) || user.role === "CASHIER" || order.userId === user.id;
  if (!allowed) {
    return NextResponse.json({ error: "Tidak diizinkan." }, { status: 403 });
  }

  if (!isDigitalPayment(order.paymentMethod)) {
    return NextResponse.json(
      { error: "Pesanan ini menggunakan pembayaran tunai." },
      { status: 400 }
    );
  }
  if (order.paymentStatus === "PAID") {
    // Sudah lunas — layar pembayaran cukup menampilkan sukses
    return NextResponse.json({
      paid: true,
      amount: order.total,
      orderCode: order.code,
    });
  }
  if (order.status === "CANCELLED") {
    return NextResponse.json(
      {
        error: "Pesanan ini sudah dibatalkan.",
        cancelled: true,
      },
      { status: 400 }
    );
  }

  // Lewat batas 5 menit & belum dibayar -> batal otomatis, jangan buat kode baru
  const expired = await cancelQrisOrderIfExpired(order);
  if (expired.cancelled) {
    return NextResponse.json(
      {
        error:
          "Waktu pembayaran habis — pesanan dibatalkan otomatis. Silakan buat pesanan baru.",
        cancelled: true,
      },
      { status: 400 }
    );
  }

  // Batas waktu pesanan (dibuat + 5 menit) untuk hitung mundur di layar
  const cancelAt = new Date(order.createdAt.getTime() + QRIS_PAYMENT_TIMEOUT_MS).toISOString();

  if (order.total <= 0) {
    return NextResponse.json(
      { error: "Total pesanan nol — tidak perlu QRIS." },
      { status: 400 }
    );
  }

  const base = {
    amount: order.total,
    merchantName: QRIS_MERCHANT_NAME,
    merchantId: QRIS_MERCHANT_ID,
    orderCode: order.code,
    paymentMethod: order.paymentMethod,
  };

  // ==== 1) Transaksi gateway yang masih hidup -> pakai cache ====
  const gatewayAlive =
    order.qrisTrxId &&
    order.qrisMode === "GATEWAY" &&
    (!order.qrisExpiresAt || order.qrisExpiresAt.getTime() > Date.now());
  if (gatewayAlive && order.qrisPayload) {
    // Provider aktual transaksi tersimpan: kolom qrisProvider (transaksi baru),
    // fallback heuristik prefix "SBX-" = gateway bawaan untuk transaksi lama.
    const cachedProvider =
      order.qrisProvider ??
      (order.qrisTrxId?.startsWith("SBX-") ? "internal" : PROVIDER);
    // Nominal final yang harus dibayar (total + kode unik Casaku bila ada)
    const payAmount = order.qrisAmount ?? order.total;
    const uniqueCode = payAmount > order.total ? payAmount - order.total : null;
    // Jalur DOKU Checkout: payload tersimpan adalah URL halaman bayar
    const cachedPaymentUrl =
      cachedProvider.startsWith("doku") &&
      order.qrisPayload?.startsWith("http")
        ? order.qrisPayload
        : undefined;
    // Checkout ganda: qrisPayload = halaman QRIS DOKU ASLI (kanal QRIS saja)
    // dan TIDAK ada fallbackReason (kanal QRIS aktif) → kartu QR layar
    // pembayaran merender halaman itu (iframe), bukan QR tautan.
    const cachedQrPage =
      !!cachedPaymentUrl &&
      cachedProvider.startsWith("doku") &&
      !order.qrisFallbackReason;
    // TAMPILAN BARU: payload = string QRIS EMVCo ASLI (QR native dirender
    // aplikasi — MCP agentic DOKU / kode QRIS lokal) bukan URL halaman.
    const cachedQrEmvco =
      !!order.qrisPayload && !order.qrisPayload.startsWith("http") && !cachedQrPage;
    return NextResponse.json({
      ...base,
      amount: payAmount,
      ...(uniqueCode !== null ? { uniqueCode } : {}),
      payload: order.qrisPayload,
      ...(cachedPaymentUrl ? { paymentUrl: cachedPaymentUrl } : {}),
      ...(cachedQrPage ? { qrPage: true } : {}),
      ...(cachedQrEmvco ? { qrEmvco: true } : {}),
      ...(order.qrisWebUrl ? { webUrl: order.qrisWebUrl } : {}),
      mode: "GATEWAY",
      autoVerify: true,
      // tombol simulasi dana masuk hanya untuk gateway bawaan (sandbox lokal)
      sandbox: cachedProvider === "internal" && QRIS_SANDBOX_ENABLED,
      provider: cachedProvider,
      // Alasan penyedia utama ditolak (jejak transparansi fallback)
      ...(order.qrisFallbackReason ? { fallbackReason: order.qrisFallbackReason } : {}),
      // Sandbox Midtrans: QR berisi tautan simulator uji pembayaran —
      // ditampilkan layar pembayaran agar pengujian tanpa dompet nyata bisa jalan.
      sandboxSimulatorUrl:
        cachedProvider === "midtrans-sandbox" && order.qrisPayload.startsWith("http")
          ? order.qrisPayload
          : undefined,
      trxId: order.qrisTrxId,
      expiresAt: order.qrisExpiresAt?.toISOString() ?? null,
      cancelAt,
      // Kanal pilihan pelanggan (halaman Metode Pembayaran) + data instruksinya
      ...(order.payChannel ? { payChannel: order.payChannel } : {}),
      ...(order.payMeta ? { payMeta: order.payMeta } : {}),
    });
  }

  // ==== 2) Buat transaksi baru di penyedia gateway ====
  // UPDATE (permintaan pemilik, 2026-11-26): CHECKOUT GANDA DOKU untuk kartu
  // QR QRIS asli + semua metode:
  //   - PRIMARY: checkout kanal ["QRIS"] → halaman QRIS DOKU ASLI (invoice
  //     dasar) — dirender sebagai kartu QR di layar pembayaran (iframe),
  //     karena API Checkout DOKU tidak mengembalikan string QRIS EMVCo dan
  //     jalur SNAP qr-mpm butuh MID yang belum dimiliki akun produksi.
  //   - WEB: checkout tanpa filter (semua kanal aktif — DOKU Wallet, DANA,
  //     OVO, ShopeePay, LinkAja, VA, dll.), invoice dasar + "-WEB" — tombol
  //     "Semua Metode" di layar pembayaran.
  // Pelanggan boleh lunas lewat SALAH SATU invoice; status digabung
  // (polling getQrisDokuStatusMulti + webhook kedua invoice) → PAID begitu
  // dana masuk lewat jalur mana pun — hanya SISTEM yang melunaskan.
  // callbackRef = id pesanan: redirect browser setelah bayar diarahkan ke
  // halaman IN-APP /pay/<orderId> — tetap dalam satu aplikasi.
  try {
    const trx = await createQrisGatewayPayment({
      amount: order.total,
      reference: order.code,
      channelMode: "ALL",
      callbackRef: order.id,
    });
    // Jalur DOKU Checkout tidak mengembalikan QR string — URL halaman bayar
    // disimpan di qrisPayload (pola sama dengan simulator Midtrans sandbox).
    const payload = trx.qrString ?? trx.paymentUrl ?? null;
    // Casaku (kode unik aktif): nominal final = total + kode unik — pelanggan
    // wajib membayar nominal PERSIS ini agar verifikasi cocok.
    const payAmount = trx.finalAmount ?? order.total;
    const uniqueCode = payAmount > order.total ? payAmount - order.total : null;
    await db.order.update({
      where: { id: order.id },
      data: {
        qrisTrxId: trx.trxId,
        qrisPayload: payload,
        qrisMode: "GATEWAY",
        qrisExpiresAt: trx.expiresAt ? new Date(trx.expiresAt) : null,
        qrisAmount: payAmount,
        // Jejak penyedia aktual + alasan fallback (transparansi layar bayar)
        qrisProvider: trx.provider ?? null,
        qrisFallbackReason: trx.fallbackReason ?? null,
        // Checkout ganda DOKU: invoice + URL halaman "semua metode" (bila ada)
        qrisWebTrxId: trx.webTrxId ?? null,
        qrisWebUrl: trx.webUrl ?? null,
        // Layar kembali ke QR default → kanal pilihan lama tidak berlaku lagi
        payChannel: null,
        payMeta: Prisma.JsonNull,
      },
    });
    const trxProvider =
      trx.provider === "midtrans"
        ? PROVIDER // "midtrans" | "midtrans-sandbox" untuk UI
        : trx.provider ?? "internal";
    const paymentUrl =
      trxProvider.startsWith("doku") && payload !== null && payload.startsWith("http")
        ? payload
        : undefined;
    // TAMPILAN BARU: payload = string QRIS EMVCo ASLI dari DOKU (MCP agentic)
    // atau kode QRIS lokal — QR native dirender aplikasi (bukan iframe).
    const qrEmvco = !!payload && !payload.startsWith("http") && !paymentUrl;
    return NextResponse.json({
      ...base,
      amount: payAmount,
      ...(uniqueCode !== null ? { uniqueCode } : {}),
      payload,
      imageUrl: trx.imageUrl ?? undefined,
      ...(paymentUrl ? { paymentUrl } : {}),
      // Kartu QR = halaman QRIS DOKU asli (iframe) + tombol semua metode
      ...(trx.qrPage && paymentUrl ? { qrPage: true } : {}),
      ...(qrEmvco ? { qrEmvco: true } : {}),
      ...(trx.webUrl ? { webUrl: trx.webUrl } : {}),
      mode: "GATEWAY",
      autoVerify: true,
      sandbox: trxProvider === "internal" && QRIS_SANDBOX_ENABLED,
      provider: trxProvider,
      sandboxSimulatorUrl:
        trxProvider === "midtrans-sandbox" && payload !== null && payload.startsWith("http")
          ? payload
          : undefined,
      ...(trx.fallbackReason ? { fallbackReason: trx.fallbackReason } : {}),
      trxId: trx.trxId,
      expiresAt: trx.expiresAt ?? null,
      cancelAt,
    });
  } catch (err) {
    // ==== 3) Gateway tidak aktif -> fallback kode lokal (tanpa verifikasi otomatis) ====
    const gatewayError =
      err instanceof Error ? err.message : "Penyedia QRIS tidak dapat dihubungi.";
    try {
      const payload = buildQrisPayload({ amount: order.total, reference: order.code });
      await db.order.update({
        where: { id: order.id },
        data: {
          qrisPayload: payload,
          qrisMode: "LOCAL",
          qrisExpiresAt: null,
          qrisAmount: null,
          qrisProvider: null,
          qrisFallbackReason: null,
        },
      });
      return NextResponse.json({
        ...base,
        payload,
        mode: "LOCAL",
        autoVerify: false,
        gatewayError,
        cancelAt,
      });
    } catch {
      return NextResponse.json({ error: "Gagal membuat kode QRIS." }, { status: 500 });
    }
  }
}
