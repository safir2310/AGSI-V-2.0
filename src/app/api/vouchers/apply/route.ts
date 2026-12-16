import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  checkVoucherForUser,
  normalizeVoucherCode,
  productNamesForIds,
  serializeVoucher,
  voucherProductIds,
} from "@/lib/voucher";

/**
 * POST /api/vouchers/apply — validasi kode voucher untuk pratinjau di keranjang.
 * Body: { code: string, subtotal: number, items?: [{ productId, qty }] }
 * `items` wajib untuk voucher KHUSUS ITEM (potongan dihitung dari subtotal item
 * yang memenuhi saja, harga diambil dari DB). Belum mencatat pemakaian —
 * pencatatan terjadi saat pesanan dibuat (server memvalidasi ulang di transaksi).
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }
  try {
    const body = await req.json();
    const code = normalizeVoucherCode(body.code);
    if (!code) {
      return NextResponse.json({ error: "Masukkan dulu kode vouchernya ya." }, { status: 400 });
    }
    const subtotal = Math.max(0, Math.round(Number(body.subtotal) || 0));
    const items = Array.isArray(body.items)
      ? body.items
          .map((it: { productId?: unknown; qty?: unknown }) => ({
            productId: it?.productId ? String(it.productId) : null,
            qty: Math.max(1, Math.round(Number(it?.qty) || 1)),
          }))
          .filter((it: { productId: string | null }) => !!it.productId)
      : [];

    const result = await checkVoucherForUser(code, user.id, subtotal, items);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    const ids = voucherProductIds(result.voucher.productIds);
    const names = ids ? await productNamesForIds(ids) : undefined;
    return NextResponse.json({
      voucher: serializeVoucher(result.voucher, false, names),
      discount: result.discount,
    });
  } catch {
    return NextResponse.json({ error: "Terjadi kesalahan server." }, { status: 500 });
  }
}
