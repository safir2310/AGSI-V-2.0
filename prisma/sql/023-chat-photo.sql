-- 023-chat-photo.sql — fitur kirim foto di chat CS.
-- MURNI ADITIF & IDEMPOTEN — aman dijalankan berulang.
-- imageData = base64 murni (tanpa awalan data-URL), imageMime = image/jpeg dsb.
-- Daftar pesan TIDAK menyajikan bytes; gambar diambil on-demand lewat
-- /api/chat/image/[id] yang ber-auth.

ALTER TABLE "ChatMessage" ADD COLUMN IF NOT EXISTS "imageData" TEXT;
ALTER TABLE "ChatMessage" ADD COLUMN IF NOT EXISTS "imageMime" TEXT;
