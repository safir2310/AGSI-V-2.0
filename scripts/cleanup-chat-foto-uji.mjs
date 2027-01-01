/**
 * scripts/cleanup-chat-foto-uji.mjs — hapus sisa DATA UJI fitur kirim foto chat
 * (akun chat-foto-uji-1/2@agsi-uji.local + utas chat + pesan fotonya).
 *
 * Dijalankan dari sandbox saat jaringan ke DB produksi pulih:
 *   DATABASE_URL=$(...) node scripts/cleanup-chat-foto-uji.mjs
 *
 * DATABASE_URL diambil dari env var Vercel BWMZ6wRKtMO5Y54H (prj_Cm4GS5HjWjgA1bAo2Q3COSiyhgxK).
 */
import { PrismaClient } from "@prisma/client";

const EMAILS = ["chat-foto-uji-1@agsi-uji.local", "chat-foto-uji-2@agsi-uji.local"];

const db = new PrismaClient();
for (let a = 1; a <= 5; a++) {
  try {
    for (const email of EMAILS) {
      const u = await db.user.findUnique({ where: { email } });
      if (u) {
        await db.chatThread.deleteMany({ where: { userId: u.id } }); // pesan ikut (cascade)
        await db.session.deleteMany({ where: { userId: u.id } });
        await db.user.delete({ where: { id: u.id } });
        console.log("terhapus:", email);
      } else {
        console.log("tidak ada (sudah bersih):", email);
      }
    }
    await db.$disconnect();
    process.exit(0);
  } catch (e) {
    console.log(`percobaan ${a} gagal:`, String(e.message).match(/Can't reach[^\`]*/)?.[0] ?? e.message.slice(0, 100));
    await new Promise((r) => setTimeout(r, 10_000));
  }
}
process.exit(1);
