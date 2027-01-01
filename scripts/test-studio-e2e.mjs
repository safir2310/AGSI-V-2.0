/**
 * UJI END-TO-END AGSI POSTER & BANNER STUDIO (v1.4.0) di PRODUKSI — lapisan API:
 * 1) buat pengguna uji (ADMIN) + sesi langsung di DB
 * 2) POST proyek baru (design JSON) → 201
 * 3) GET daftar proyek → muncul (metadata ringan tanpa data)
 * 4) GET detail → data lengkap utuh
 * 5) PUT autosave (data baru + nama) → snapshot versi otomatis terbentuk
 * 6) PUT favorite → true
 * 7) POST duplicate → proyek kedua "(salinan)"
 * 8) DELETE kedua proyek + user uji (bersih)
 * Jalankan: node scripts/test-studio-e2e.mjs <BASE_URL>  (DATABASE_URL wajib)
 */
import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const BASE = (process.argv[2] ?? "https://ayamgepreksambalijo.vercel.app").replace(/\/+$/, "");
const db = new PrismaClient({ log: ["error"] });
const email = `studio-test-${Date.now()}@agsi-uji.local`;
let userId = "";

function cek(label, ok, detail = "") {
  console.log(`${ok ? "✓" : "✗ GAGAL"} ${label}${detail ? " — " + detail : ""}`);
  if (!ok) process.exitCode = 1;
}

const DESIGN = {
  w: 1080,
  h: 1080,
  bg: { kind: "gradient", color: "#FFF7ED", gradient: { from: "#FFF7ED", to: "#EA580C", angle: 160 }, src: null, opacity: 1 },
  elements: [
    { id: "el1", type: "text", x: 90, y: 90, rot: 0, opacity: 1, text: "PROMO UJI", fontSize: 72, fontFamily: "Bebas Neue", bold: true, italic: false, fill: "#C2410C", fillGradient: null, stroke: "", strokeWidth: 0, letterSpacing: 0, lineHeight: 1.1, align: "center", width: 900, curve: null, bg: null, shadow: null, glow: null },
  ],
};

try {
  const user = await db.user.create({
    data: {
      email,
      name: "Uji Studio",
      role: "ADMIN",
      memberCode: "TEST-" + randomBytes(4).toString("hex").toUpperCase(),
      passwordHash: randomBytes(32).toString("hex"),
    },
  });
  userId = user.id;
  const token = randomBytes(32).toString("hex");
  await db.session.create({ data: { token, userId, expiresAt: new Date(Date.now() + 3600_000) } });
  const cookie = `agsi_session=${token}`;

  // 2) create
  let r = await fetch(`${BASE}/api/studio/projects`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ name: "Poster Uji Studio", folder: "Pemasaran", width: 1080, height: 1080, data: DESIGN }),
  });
  let d = await r.json();
  cek("POST buat proyek → 201", r.status === 201 && d.project?.id, `status=${r.status}`);
  const pid = d.project?.id;
  if (!pid) throw new Error("tidak ada id");

  // 3) list
  r = await fetch(`${BASE}/api/studio/projects`, { headers: { cookie } });
  d = await r.json();
  const meta = (d.projects ?? []).find((p) => p.id === pid);
  cek("GET daftar memuat proyek (tanpa data penuh)", r.status === 200 && meta && !("data" in meta), `jumlah=${(d.projects ?? []).length}`);

  // 4) detail
  r = await fetch(`${BASE}/api/studio/projects/${pid}`, { headers: { cookie } });
  d = await r.json();
  cek("GET detail — data desain utuh", r.status === 200 && d.project?.data?.elements?.length === 1, `elemen=${d.project?.data?.elements?.length}`);

  // 5) autosave → snapshot versi otomatis
  const DESIGN2 = JSON.parse(JSON.stringify(DESIGN));
  DESIGN2.elements[0].text = "PROMO UJI REVISI";
  r = await fetch(`${BASE}/api/studio/projects/${pid}`, {
    method: "PUT",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ data: DESIGN2, name: "Poster Uji Studio v2" }),
  });
  d = await r.json();
  const versions = d.project?.versions ?? [];
  cek("PUT autosave menyimpan + snapshot versi otomatis", r.status === 200 && versions.length === 1 && versions[0].data.elements[0].text === "PROMO UJI", `versi=${versions.length}`);

  // 6) favorite
  r = await fetch(`${BASE}/api/studio/projects/${pid}`, {
    method: "PUT",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ favorite: true }),
  });
  d = await r.json();
  cek("PUT favorite → true", r.status === 200 && d.project?.favorite === true);

  // 7) duplikat
  r = await fetch(`${BASE}/api/studio/projects/${pid}/duplicate`, { method: "POST", headers: { cookie } });
  d = await r.json();
  cek("POST duplikat → salinan bernama sama + (salinan)", r.status === 201 && /salinan/.test(d.project?.name ?? ""), `nama=${d.project?.name}`);
  const pid2 = d.project?.id;

  // 8) tanpa sesi → 401
  r = await fetch(`${BASE}/api/studio/projects`);
  cek("GET tanpa sesi ditolak 401", r.status === 401, `status=${r.status}`);

  // bersihkan
  for (const id of [pid, pid2].filter(Boolean)) {
    await fetch(`${BASE}/api/studio/projects/${id}`, { method: "DELETE", headers: { cookie } });
  }
  console.log("data uji dibersihkan (proyek, session, user)");
} catch (e) {
  console.log("✗ GAGAL kesalahan tak terduga —", e?.message ?? e);
  process.exitCode = 1;
} finally {
  if (userId) {
    await db.designProject.deleteMany({ where: { userId } }).catch(() => undefined);
    await db.session.deleteMany({ where: { userId } }).catch(() => undefined);
    await db.user.deleteMany({ where: { id: userId } }).catch(() => undefined);
  }
  await db.$disconnect().catch(() => undefined);
}
