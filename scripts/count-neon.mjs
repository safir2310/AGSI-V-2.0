/**
 * count-neon.mjs — hitung baris per tabel di database aktif (Neon).
 * Jalankan: node scripts/count-neon.mjs
 */
process.env.NODE_ENV = "production";
const { PrismaClient } = await import("@prisma/client");
const db = new PrismaClient();

const tables = [
  "user", "product", "order", "orderItem", "voucher", "session",
  "pointTransaction", "chatThread", "chatMessage", "pushToken",
  "biometricCredential", "courierSetoran", "storeSetting", "googleAuthState",
  "passwordReset", "courier", "courierAccount",
];

try {
  const counts = {};
  for (const t of tables) {
    try {
      counts[t] = await db[t].count();
    } catch {
      counts[t] = "(tabel tidak ada)";
    }
  }
  console.log(JSON.stringify(counts, null, 2));
  // contoh produk untuk cek kesegaran
  const p = await db.product.findFirst({ orderBy: { createdAt: "desc" }, select: { name: true, price: true, available: true } });
  console.log("produk terbaru:", p);
  const u = await db.user.findFirst({ orderBy: { createdAt: "desc" }, select: { email: true, role: true, createdAt: true } });
  console.log("user terbaru:", u);
  const o = await db.order.findFirst({ orderBy: { createdAt: "desc" }, select: { id: true, createdAt: true, status: true } });
  console.log("order terbaru:", o);
} finally {
  await db.$disconnect();
}
