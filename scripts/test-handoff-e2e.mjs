/**
 * UJI END-TO-END serah-terima Google → aplikasi di PRODUKSI (v1.3.49).
 * 1) buat pengguna uji sekali pakai (CUSTOMER)
 * 2) buat baris GoogleHandoff (state+token acak, persis pola callback)
 * 3) GET /api/auth/google/poll?state=…   → siap:true
 * 4) POST /api/auth/google/tukar {state} → ok + token + user
 * 5) klaim kedua (pakai ulang state)     → ditolak 401 (sekali pakai)
 * 6) poll setelah dipakai                → siap:false
 * 7) bersihkan SEMUA data uji (session, handoff, user)
 * Jalankan: node scripts/test-handoff-e2e.mjs <BASE_URL>
 */
import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const BASE = (process.argv[2] ?? "https://ayamgepreksambalijo.vercel.app").replace(/\/+$/, "");
const db = new PrismaClient({ log: ["error"] });
const email = `handoff-test-${Date.now()}@agsi-uji.local`;
let userId = "";

function cek(label, ok, detail = "") {
  console.log(`${ok ? "✓" : "✗ GAGAL"} ${label}${detail ? " — " + detail : ""}`);
  if (!ok) process.exitCode = 1;
}

try {
  const user = await db.user.create({
    data: {
      email,
      name: "Uji Handoff",
      role: "CUSTOMER",
      memberCode: "TEST-" + randomBytes(4).toString("hex").toUpperCase(),
      passwordHash: randomBytes(32).toString("hex"),
    },
  });
  userId = user.id;

  const state = randomBytes(24).toString("hex");
  await db.googleHandoff.create({
    data: {
      state,
      token: randomBytes(32).toString("hex"),
      userId,
      isNew: false,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    },
  });

  // 3) poll — harus siap
  let r = await fetch(`${BASE}/api/auth/google/poll?state=${state}`);
  let d = await r.json();
  cek("poll melaporkan siap", r.status === 200 && d.ok === true && d.siap === true, JSON.stringify(d));

  // 4) tukar — harus dapat token sesi
  r = await fetch(`${BASE}/api/auth/google/tukar`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ state }),
  });
  d = await r.json();
  cek(
    "tukar mengirim token sesi + user",
    r.status === 200 && d.ok === true && typeof d.token === "string" && d.user?.role === "CUSTOMER",
    `status=${r.status} user=${d.user?.email ?? "?"}`,
  );
  const setCookieOk = (r.headers.get("set-cookie") ?? "").includes("agsi_session=");
  cek("tukar menyetel cookie sesi", setCookieOk);

  // 5) penukaran kedua — harus ditolak (sekali pakai)
  r = await fetch(`${BASE}/api/auth/google/tukar`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ state }),
  });
  cek("tukar kedua ditolak 401", r.status === 401, `status=${r.status}`);

  // 6) poll setelah dipakai — tidak siap lagi
  r = await fetch(`${BASE}/api/auth/google/poll?state=${state}`);
  d = await r.json();
  cek("poll pasca-pakai siap:false", r.status === 200 && d.siap === false);

  // 7) state acak tak dikenal — tetap ok:false-siap (tanpa oracle)
  r = await fetch(`${BASE}/api/auth/google/poll?state=${randomBytes(24).toString("hex")}`);
  d = await r.json();
  cek("poll state tak dikenal siap:false", r.status === 200 && d.siap === false);
} finally {
  // Bersihkan SEMUA jejak uji
  if (userId) {
    await db.session.deleteMany({ where: { userId } }).catch(() => undefined);
    await db.googleHandoff.deleteMany({ where: { userId } }).catch(() => undefined);
    await db.user.delete({ where: { id: userId } }).catch(() => undefined);
    console.log("data uji dibersihkan (session, handoff, user)");
  }
  await db.$disconnect();
}
