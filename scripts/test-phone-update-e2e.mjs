/**
 * UJI END-TO-END popup nomor HP (v1.3.51) di PRODUKSI — lapisan API:
 * 1) buat pengguna uji sekali pakai (CUSTOMER, phone NULL, kebijakan SUDAH
 *    disetujui — persis kondisi pasca login Google + consent)
 * 2) buat sesi langsung di DB (cookie agsi_session)
 * 3) PUT /api/auth/me {name, phone:"6281234567890"} → 200, user.phone tersimpan
 * 4) GET /api/auth/me → nomor terbaca kembali (popup hilang di UI)
 * 5) PUT dengan nomor tak valid → 400 (server menolak)
 * 6) bersihkan SEMUA data uji (session, user)
 * Jalankan: node scripts/test-phone-update-e2e.mjs <BASE_URL>
 */
import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const BASE = (process.argv[2] ?? "https://ayamgepreksambalijo.vercel.app").replace(/\/+$/, "");
const db = new PrismaClient({ log: ["error"] });
const email = `phone-test-${Date.now()}@agsi-uji.local`;
let userId = "";

function cek(label, ok, detail = "") {
  console.log(`${ok ? "✓" : "✗ GAGAL"} ${label}${detail ? " — " + detail : ""}`);
  if (!ok) process.exitCode = 1;
}

try {
  const user = await db.user.create({
    data: {
      email,
      name: "Uji Nomor HP",
      role: "CUSTOMER",
      memberCode: "TEST-" + randomBytes(4).toString("hex").toUpperCase(),
      passwordHash: randomBytes(32).toString("hex"),
      // kebijakan sudah disetujui — kondisi popup "welcome" di AppShell
      dataConsentAt: new Date(),
      appTermsAt: new Date(),
    },
  });
  userId = user.id;
  cek("pengguna uji dibuat (phone null, consent valid)", user.phone === null);

  const token = randomBytes(32).toString("hex");
  await db.session.create({
    data: { token, userId, expiresAt: new Date(Date.now() + 3600_000) },
  });
  const cookie = `agsi_session=${token}`;

  // 3) PUT nomor dalam format 62… (yang dikirim popup sudah dinormalisasi
  //    klien ke 08…; uji KEDUA format diterima server)
  let r = await fetch(`${BASE}/api/auth/me`, {
    method: "PUT",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ name: "Uji Nomor HP", phone: "081234567890" }),
  });
  let d = await r.json();
  cek("PUT /api/auth/me menyimpan nomor", r.status === 200 && d.user?.phone === "081234567890", `status=${r.status} phone=${d.user?.phone}`);

  // 4) GET ulang — nomor terbaca (di UI: popup tidak tampil lagi)
  r = await fetch(`${BASE}/api/auth/me`, { headers: { cookie } });
  d = await r.json();
  cek("GET /api/auth/me membaca nomor kembali", r.status === 200 && d.user?.phone === "081234567890", `status=${r.status}`);

  // 5) PUT nomor tak valid → ditolak
  r = await fetch(`${BASE}/api/auth/me`, {
    method: "PUT",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ name: "Uji Nomor HP", phone: "abc!!1234567890123456789" }),
  });
  cek("PUT nomor tak valid ditolak", r.status === 400, `status=${r.status}`);

  // 6) tanpa sesi → 401 (popup hanya utk akun masuk)
  r = await fetch(`${BASE}/api/auth/me`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "X", phone: "081234567890" }),
  });
  cek("PUT tanpa sesi ditolak 401", r.status === 401, `status=${r.status}`);
} catch (e) {
  console.log("✗ GAGAL kesalahan tak terduga —", e?.message ?? e);
  process.exitCode = 1;
} finally {
  if (userId) {
    await db.session.deleteMany({ where: { userId } }).catch(() => undefined);
    await db.user.deleteMany({ where: { id: userId } }).catch(() => undefined);
    console.log("data uji dibersihkan (session, user)");
  }
  await db.$disconnect().catch(() => undefined);
}
