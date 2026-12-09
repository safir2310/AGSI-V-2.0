/**
 * set-resend-from.mjs — pasang RESEND_FROM (pengirim OTP email) di Vercel.
 * Domain agsi.web.id sudah VERIFIED di Resend (dicek set-resend-key.mjs),
 * jadi email boleh dikirim ke siapa pun — bukan hanya pemilik akun Resend.
 * Pakai:  RF='AGSI POS <noreply@agsi.web.id>' node scripts/set-resend-from.mjs
 */
import { readFileSync } from "node:fs";

const VT = readFileSync("/home/z/my-project/scripts/.vtoken", "utf8").trim();
const T = "team_gSL83YS5Iip6SdjlzMr9gWvR";
const PRJ = "prj_Cm4GS5HjWjgA1bAo2Q3COSiyhgxK";
const KEY = "RESEND_FROM";
const VALUE = (process.env.RF ?? "").trim();
if (!VALUE.includes("@")) {
  console.log("RF tidak valid (harus 'Nama <email@domain>')"); process.exit(2);
}

const h = { Authorization: `Bearer ${VT}`, "Content-Type": "application/json" };
const base = `https://api.vercel.com/v10/projects/${PRJ}/env`;

const existing = (await (await fetch(`${base}?teamId=${T}`, { headers: h })).json()).envs ?? [];
const cur = existing.find((e) => e.key === KEY);
if (cur) {
  const r = await fetch(`${base}/${cur.id}?teamId=${T}`, {
    method: "PATCH", headers: h,
    body: JSON.stringify({ value: VALUE, target: cur.target?.length ? cur.target : ["production", "preview", "development"] }),
  });
  console.log("PATCH", KEY, r.ok ? "OK — pengirim diganti" : `GAGAL ${r.status} ${await r.text()}`);
  if (!r.ok) process.exit(1);
} else {
  const r = await fetch(`${base}?teamId=${T}`, {
    method: "POST", headers: h,
    body: JSON.stringify({ key: KEY, value: VALUE, type: "encrypted", target: ["production", "preview", "development"] }),
  });
  console.log("POST", KEY, r.ok ? "OK — variabel baru" : `GAGAL ${r.status} ${await r.text()}`);
  if (!r.ok) process.exit(1);
}
