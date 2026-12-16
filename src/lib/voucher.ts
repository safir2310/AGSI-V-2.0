import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { computeVoucherDiscount, formatIDR, type VoucherAdminInfo, type VoucherInfo } from "@/lib/types";

/** Tipe Prisma Voucher (baris database) */
type VoucherRow = {
  id: string;
  code: string;
  title: string;
  description: string | null;
  type: string;
  value: number;
  minPurchase: number;
  maxDiscount: number | null;
  productIds: Prisma.JsonValue | null;
  quota: number;
  usedCount: number;
  expiresAt: Date | null;
  isActive: boolean;
  ownerId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** Normalisasi productIds dari kolom JSON → daftar id unik (null = berlaku umum) */
export function voucherProductIds(raw: Prisma.JsonValue | null): string[] | null {
  if (!Array.isArray(raw)) return null;
  const ids = [...new Set(raw.filter((x): x is string => typeof x === "string" && x.length > 0))];
  return ids.length ? ids : null;
}

/** Item keranjang ringkas untuk validasi voucher khusus item */
export type VoucherCartItem = { productId?: string | null; qty: number };

/** Validasi daftar id produk dari input admin → array unik (null = berlaku umum) */
export async function parseAdminProductIds(
  raw: unknown
): Promise<{ ok: true; ids: string[] | null } | { ok: false; error: string }> {
  if (raw == null || raw === "") return { ok: true, ids: null };
  if (!Array.isArray(raw)) return { ok: false, error: "Daftar produk tidak valid." };
  const ids = [...new Set(raw.map((x) => String(x).trim()).filter(Boolean))];
  if (ids.length > 50) return { ok: false, error: "Maksimal 50 produk per voucher." };
  if (!ids.length) return { ok: true, ids: null };
  const found = await db.product.findMany({ where: { id: { in: ids } }, select: { id: true } });
  if (found.length !== ids.length) {
    return { ok: false, error: "Ada produk yang tidak ditemukan — muat ulang halaman lalu coba lagi." };
  }
  return { ok: true, ids };
}

/** Nama produk untuk daftar id (urut sesuai ids) — untuk tampilan kartu voucher */
export async function productNamesForIds(ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await db.product.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  const map = new Map(rows.map((r) => [r.id, r.name]));
  return ids.map((id) => map.get(id)).filter((x): x is string => !!x);
}

/** Normalisasi kode voucher: huruf besar, buang spasi */
export function normalizeVoucherCode(raw: unknown): string {
  return String(raw ?? "").trim().toUpperCase().replace(/\s+/g, "");
}

/** Validasi format kode voucher: 3-24 karakter A-Z, 0-9, tanda hubung */
export function isValidVoucherCode(code: string): boolean {
  return /^[A-Z0-9-]{3,24}$/.test(code);
}

export function isVoucherExpired(v: { expiresAt: Date | null }): boolean {
  return !!v.expiresAt && v.expiresAt.getTime() < Date.now();
}

/** Voucher masih bisa dipakai sama sekali? (aktif + belum kedaluwarsa + kuota tersisa) */
export function isVoucherUsable(v: { isActive: boolean; expiresAt: Date | null; quota: number; usedCount: number }): boolean {
  return v.isActive && !isVoucherExpired(v) && v.usedCount < v.quota;
}

/** Serialize voucher untuk halaman pelanggan */
export function serializeVoucher(v: VoucherRow, usedByMe: boolean, productNames?: string[]): VoucherInfo {
  const ids = voucherProductIds(v.productIds);
  return {
    id: v.id,
    code: v.code,
    title: v.title,
    description: v.description,
    type: v.type === "FIXED" ? "FIXED" : "PERCENT",
    value: v.value,
    minPurchase: v.minPurchase,
    maxDiscount: v.maxDiscount,
    expiresAt: v.expiresAt ? v.expiresAt.toISOString() : null,
    remaining: Math.max(0, v.quota - v.usedCount),
    usedByMe,
    ownerOnly: !!v.ownerId,
    productIds: ids,
    ...(ids && productNames ? { productNames } : {}),
  };
}

/** Serialize voucher versi admin */
export function serializeVoucherAdmin(v: VoucherRow, usedByMe = false): VoucherAdminInfo {
  return {
    ...serializeVoucher(v, usedByMe),
    quota: v.quota,
    usedCount: v.usedCount,
    isActive: v.isActive,
    createdAt: v.createdAt.toISOString(),
  };
}

/**
 * Validasi voucher untuk seorang pelanggan, subtotal, dan item keranjang.
 * Aturan "sekali pakai": satu userId hanya boleh menukar voucher yang sama sekali.
 * Dipakai baik oleh /api/vouchers/apply (pratinjau) maupun /api/orders (checkout final).
 * `client` bisa berupa db biasa atau klien transaksi — checkout memakai transaksi
 * agar dua pesanan bersamaan tidak bisa menyedot kuota yang sama.
 *
 * VOUCHER KHUSUS ITEM (productIds terisi):
 * - keranjang wajib memuat salah satu item tsb (harga diambil dari DB, bukan klien);
 * - minimal belanja dihitung dari subtotal item khusus itu saja;
 * - potongan (persen/nominal) juga dihitung dari subtotal item khusus itu saja.
 */
export async function checkVoucherForUser(
  code: string,
  userId: string,
  subtotal: number,
  items: VoucherCartItem[] = [],
  client: Prisma.TransactionClient = db
): Promise<{ ok: true; voucher: VoucherRow; discount: number } | { ok: false; error: string }> {
  const voucher = await client.voucher.findUnique({ where: { code } });
  if (!voucher || !voucher.isActive) {
    return { ok: false, error: "Kode voucher tidak ditemukan atau tidak aktif." };
  }
  if (isVoucherExpired(voucher)) {
    return { ok: false, error: "Voucher ini sudah kedaluwarsa." };
  }
  if (voucher.usedCount >= voucher.quota) {
    return { ok: false, error: "Kuota voucher ini sudah habis dipakai." };
  }
  const used = await client.voucherRedemption.findUnique({
    where: { voucherId_userId: { voucherId: voucher.id, userId } },
  });
  if (used) {
    return { ok: false, error: "Voucher ini sudah pernah kamu pakai — sekali pakai saja ya 😊" };
  }
  // Voucher pribadi (hasil tukar poin) hanya boleh dipakai pemilik kodenya
  if (voucher.ownerId && voucher.ownerId !== userId) {
    return { ok: false, error: "Voucher ini bukan milik akunmu." };
  }

  // ===== Cakupan item khusus =====
  const scopedIds = voucherProductIds(voucher.productIds);
  let base = subtotal;
  if (scopedIds) {
    const idSet = new Set(scopedIds);
    const dbProducts = await client.product.findMany({
      where: { id: { in: scopedIds } },
      select: { id: true, name: true, price: true },
    });
    const priceMap = new Map(dbProducts.map((p) => [p.id, p]));
    const eligible = items.filter((it) => it.productId && idSet.has(it.productId));
    base = eligible.reduce((sum, it) => {
      const p = priceMap.get(it.productId as string);
      return sum + (p ? p.price * Math.max(1, Math.round(it.qty || 1)) : 0);
    }, 0);
    if (base <= 0) {
      const names = dbProducts.map((p) => p.name);
      const label =
        names.length <= 2
          ? names.join(" & ")
          : `${names[0]} & ${names[1]} +${names.length - 2} lainnya`;
      return {
        ok: false,
        error: `Voucher ini khusus item: ${label || "produk terpilih"}. Tambahkan salah satunya ke keranjang dulu ya 🛒`,
      };
    }
  }

  if (base < voucher.minPurchase) {
    return {
      ok: false,
      error: scopedIds
        ? `Minimal belanja item khusus ${formatIDR(voucher.minPurchase)} untuk memakai voucher ini.`
        : `Minimal belanja ${formatIDR(voucher.minPurchase)} untuk memakai voucher ini.`,
    };
  }
  const discount = Math.min(
    computeVoucherDiscount(
      {
        type: voucher.type === "FIXED" ? "FIXED" : "PERCENT",
        value: voucher.value,
        minPurchase: voucher.minPurchase,
        maxDiscount: voucher.maxDiscount,
      },
      base
    ),
    base
  );
  return { ok: true, voucher, discount };
}
