-- 022-voucher-product-scope.sql — voucher khusus item produk tertentu.
-- MURNI ADITIF & IDEMPOTEN — aman dijalankan berulang.
-- productIds = JSON array berisi id Product. NULL = voucher berlaku umum
-- (semua produk) — perilaku lama semua voucher yang sudah ada tidak berubah.

ALTER TABLE "Voucher" ADD COLUMN IF NOT EXISTS "productIds" JSONB;
