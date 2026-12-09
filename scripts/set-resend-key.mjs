/**
 * set-resend-key.mjs — pasang RESEND_API_KEY (kunci baru dari pemilik) di Vercel.
 * Kunci dibaca dari argumen env RESEND_TEST_KEY; tidak pernah dicetak utuh.
 * Tambahan: PATCH pakai ID env var (bukan nama), pertahankan target lama,
 * dan validasi kunci baru langsung ke Resend (GET /domains) utk status domain.
 */
import { readFileSync } from "node:fs";

const VT = readFileSync("/home/z/my-project/scripts/.vtoken", "utf8").trim();
const T = "team_gSL83YS5Iip6SdjlzMr9gWvR";
const PRJ = "prj_Cm4GS5HjWjgA1bAo2Q3COSiyhgxK";
const KEY = "RESEND_API_KEY";
const VALUE = (process.env.RESEND_TEST_KEY ?? process.env.RK ?? "").trim();
if (!VALUE.startsWith("re_")) {
  console.log("kunci tidak valid (harus diawali re_)"); process.exit(2);
}

const h = { Authorization: `Bearer ${VT}`, "Content-Type": "application/json" };
const base = `https://api.vercel.com/v10/projects/${PRJ}/env`;

const existing = (await (await fetch(`${base}?teamId=${T}`, { headers: h })).json()).envs ?? [];
const cur = existing.find((e) => e.key === KEY);
const from = existing.find((e) => e.key === "RESEND_FROM");
console.log("RESEND_FROM ada:", !!from, from ? `(target ${JSON.stringify(from.target)})` : "");

if (cur) {
  const r = await fetch(`${base}/${cur.id}?teamId=${T}`, {
    method: "PATCH", headers: h,
    body: JSON.stringify({ value: VALUE, target: cur.target?.length ? cur.target : ["production", "preview", "development"] }),
  });
  console.log("PATCH", KEY, r.ok ? "OK — nilai diganti (semua target dipertahankan)" : `GAGAL ${r.status} ${await r.text()}`);
  if (!r.ok) process.exit(1);
} else {
  const r = await fetch(`${base}?teamId=${T}`, {
    method: "POST", headers: h,
    body: JSON.stringify({ key: KEY, value: VALUE, type: "encrypted", target: ["production", "preview", "development"] }),
  });
  console.log("POST", KEY, r.ok ? "OK — variabel baru dibuat" : `GAGAL ${r.status} ${await r.text()}`);
  if (!r.ok) process.exit(1);
}

// Validasi kunci baru langsung ke Resend + status domain pengirim
const rd = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${VALUE}` } })
  .then((r) => r.json()).catch(() => null);
if (rd && Array.isArray(rd.data)) {
  console.log("Kunci Resend VALID ✓ — domain terdaftar:", rd.data.length);
  for (const d of rd.data) console.log(`  - ${d.name}: ${d.status}`);
} else {
  console.log("Kunci Resend: respons tak terduga:", JSON.stringify(rd ?? {}).slice(0, 140));
}
