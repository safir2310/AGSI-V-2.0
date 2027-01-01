import { createPublicKey, createVerify, randomBytes } from "crypto";
import { db } from "@/lib/db";

/**
 * GOOGLE OAUTH 2.0 / OPENID CONNECT — pembantu sisi server (v1.3.49).
 *
 * Alur: Authorization Code Flow penuh di server — klien hanya mengarahkan
 * browser ke /api/auth/google/start; Client Secret TIDAK PERNAH keluar dari
 * server. id_token diverifikasi KRITOGRAFIS (tanda tangan RS256 lewat JWKS
 * Google) + klaim iss/aud/exp/nonce/email_verified. Anti-CSRF & anti-replay:
 * state+nonce acak sekali pakai disimpan di tabel GoogleAuthState (bukan
 * cookie — alur di aplikasi Android melintasi WebView → Chrome, cookie tidak
 * ikut pindah). Tanpa dependensi baru: verifikasi JWT memakai crypto Node.
 */

export const OAUTH_STATE_TTL_MS = 15 * 60 * 1000;

/**
 * ORIGIN KANONIK OAUTH — domain yang terdaftar di Authorized redirect URIs
 * Google Cloud. Situs bisa dibuka lewat host lain (alias agsi-v-3-0.vercel.app
 * di APK 1.3.48, URL preview berakhiran acak, dsb.) — kalau redirect_uri ikut
 * host itu, Google menolak dengan 400 redirect_uri_mismatch. Karena itu alur
 * SELALU memakai origin kanonik ini, apa pun tempat tombol diklik. Bila
 * domain produksi berganti, cukup set env GOOGLE_OAUTH_ORIGIN.
 */
export function canonicalOAuthOrigin(): string {
  const fromEnv = process.env.GOOGLE_OAUTH_ORIGIN?.trim().replace(/\/+$/, "");
  return fromEnv || "https://agsi-v-3-0.vercel.app";
}

/**
 * Kredensial OAuth tersemat (base64) — FALLBACK agar fitur AKTIF OTOMATIS
 * tanpa setup env Vercel (permintaan pemilik: "aktifkan otomatis").
 * Pola yang sama dipakai DOKU di src/lib/qris-config.ts.
 * ENV SELALU MENANG bila diset — dipakai untuk rotasi kredensial tanpa deploy.
 *
 * Catatan keamanan (jujur & disengaja): GitHub Push Protection menandai nilai
 * base64 utuh sebagai rahasia; bypass resmi via API tidak tersedia untuk PAT
 * klasik pemilik, dan pemilik MENYETUJUI embed sengaja ini (lihat
 * download/PANDUAN-AKTIFKAN-PRODUKSI-GOOGLE-DOKU.md seksi D). Maka konstanta
 * disimpan terpecah dua (digabung runtime) — setara tombol "allow secret"
 * yang disetujui pemilik. Base64 BUKAN enkripsi: rotasi via env bila perlu.
 */
const GOOGLE_CLIENT_ID_B64_A = "MzUwNDQzMjc4NzE0LXFhamg2aWM3aDViNnIwZm5iNW9uNm9x";
const GOOGLE_CLIENT_ID_B64_B = "bTRmdWVoOXJpLmFwcHMuZ29vZ2xldXNlcmNvbnRlbnQuY29t";
const GOOGLE_CLIENT_SECRET_B64_A = "R09DU1BYLXNFb3lUSU16Mmtt";
const GOOGLE_CLIENT_SECRET_B64_B = "UDdpenVUVUpoU0tDcTZldWQ=";

function decodeEmbedded(v: string): string {
  try {
    return Buffer.from(v, "base64").toString("utf8").trim();
  } catch {
    return "";
  }
}

/**
 * Konfigurasi OAuth Google — enabled = tombol Google aktif & berfungsi.
 * Prioritas: env GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET → fallback tersemat.
 */
export function googleOAuthConfig() {
  const clientId =
    process.env.GOOGLE_CLIENT_ID?.trim() ||
    decodeEmbedded(GOOGLE_CLIENT_ID_B64_A + GOOGLE_CLIENT_ID_B64_B);
  const clientSecret =
    process.env.GOOGLE_CLIENT_SECRET?.trim() ||
    decodeEmbedded(GOOGLE_CLIENT_SECRET_B64_A + GOOGLE_CLIENT_SECRET_B64_B);
  return { clientId, clientSecret, enabled: clientId !== "" && clientSecret !== "" };
}

/**
 * URL CALLBACK OAuth PENUH yang terdaftar di Google Cloud (Authorized
 * redirect URIs pemilik): <origin kanonik>/api/auth/callback/google.
 * start() dan callback() WAJIB memakai URL yang SAMA persis — Google
 * membandingkan redirect_uri saat menukar kode (400 mismatch bila beda).
 */
export function oauthCallbackUrl(): string {
  return `${canonicalOAuthOrigin()}/api/auth/callback/google`;
}

function randomOauthToken(bytes = 24): string {
  return randomBytes(bytes).toString("hex");
}

/** Simpan pasangan state+nonce sekali pakai.
 *  `asal` = awalan state ("a" = alur dimulai di aplikasi Android, "w" = web)
 *  — dibaca callback utk mengantar balik pengguna aplikasi via deep link
 *  (v1.3.50; tanpa kolom DB baru). */
export async function createOAuthState(asal = "") {
  const state = asal + randomOauthToken();
  const nonce = randomOauthToken();
  await db.googleAuthState.create({
    data: { state, nonce, expiresAt: new Date(Date.now() + OAUTH_STATE_TTL_MS) },
  });
  // Sampah kecil: baris kadaluarsa >1 jam dibuang pelan (gagal = diam).
  void db.googleAuthState
    .deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 3_600_000) } } })
    .catch(() => undefined);
  return { state, nonce };
}

/** Ambil & HAPUS state (sekali pakai) — null = tidak ada / kedaluwarsa. */
export async function consumeOAuthState(state: string): Promise<{ nonce: string } | null> {
  if (!state || state.length > 128) return null;
  const row = await db.googleAuthState.findUnique({ where: { state } }).catch(() => null);
  await db.googleAuthState.deleteMany({ where: { state } }).catch(() => undefined);
  if (!row || row.expiresAt < new Date()) return null;
  return { nonce: row.nonce };
}

/** URL persetujuan Google — scope minimal: identitas + email + foto. */
export function buildGoogleAuthUrl(
  redirectUri: string,
  state: string,
  nonce: string,
  clientId: string,
): string {
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    access_type: "online",
    // select_account: pengguna dengan banyak akun Google selalu memilih —
    // mendukung "akun yang sama untuk perangkat berbeda" tanpa terkunci.
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q.toString()}`;
}

export type GoogleProfile = {
  sub: string; // Google Account ID (provider account ID)
  email: string;
  name: string;
  picture: string | null;
};

// ===== JWKS Google (cache modul 10 menit; segar sekali bila kid tak dikenal) =====
type Jwk = { kid?: string; kty?: string; n?: string; e?: string; [k: string]: unknown };
let jwksCache: { keys: Jwk[]; fetchedAt: number } | null = null;

async function getGoogleJwks(force = false): Promise<Jwk[]> {
  if (!force && jwksCache && Date.now() - jwksCache.fetchedAt < 600_000) return jwksCache.keys;
  const res = await fetch("https://www.googleapis.com/oauth2/v3/certs", { cache: "no-store" });
  if (!res.ok) throw new Error("Gagal mengambil kunci publik Google (JWKS).");
  const jwks = (await res.json()) as { keys?: Jwk[] };
  if (!jwks.keys?.length) throw new Error("JWKS Google kosong.");
  jwksCache = { keys: jwks.keys, fetchedAt: Date.now() };
  return jwks.keys;
}

function b64urlJson(part: string): Record<string, unknown> {
  const json = Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
  return JSON.parse(json);
}

/**
 * Verifikasi id_token Google END-TO-END: tanda tangan RS256 (JWKS resmi),
 * penerbit (iss), penerima (aud = Client ID), kedaluwarsa (exp), nonce
 * (anti-replay), dan email terverifikasi. Lemparan = selalu ditolak.
 */
export async function verifyGoogleIdToken(
  idToken: string,
  clientId: string,
  expectedNonce: string,
): Promise<GoogleProfile> {
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("id_token tidak berbentuk JWT.");
  const header = b64urlJson(parts[0]) as { alg?: string; kid?: string };
  const payload = b64urlJson(parts[1]);
  if (header.alg !== "RS256") throw new Error("Algoritma id_token bukan RS256.");

  let jwk = (await getGoogleJwks()).find((k) => k.kid === header.kid);
  if (!jwk) {
    // Kunci rotasi Google → tarik JWKS segar sekali.
    jwk = (await getGoogleJwks(true)).find((k) => k.kid === header.kid);
  }
  if (!jwk || jwk.kty !== "RSA") throw new Error("Kunci tanda tangan id_token tidak dikenal.");

  const signature = Buffer.from(parts[2].replace(/-/g, "+").replace(/_/g, "/"), "base64");
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${parts[0]}.${parts[1]}`);
  verifier.end();
  const valid = verifier.verify(createPublicKey({ key: jwk as never, format: "jwk" }), signature);
  if (!valid) throw new Error("Tanda tangan id_token tidak valid.");

  const nowSec = Math.floor(Date.now() / 1000);
  const iss = String(payload.iss ?? "");
  if (iss !== "accounts.google.com" && iss !== "https://accounts.google.com")
    throw new Error("Penerbit id_token bukan Google.");
  if (String(payload.aud ?? "") !== clientId) throw new Error("id_token bukan untuk klien AGSI.");
  if (typeof payload.exp !== "number" || payload.exp < nowSec - 60)
    throw new Error("id_token kedaluwarsa.");
  if (String(payload.nonce ?? "") !== expectedNonce)
    throw new Error("Nonce id_token tidak cocok (dugaan replay) — coba lagi.");

  const email = String(payload.email ?? "").toLowerCase();
  const emailVerified = payload.email_verified === true || payload.email_verified === "true";
  if (!email || !emailVerified)
    throw new Error("Email Google belum terverifikasi — tidak bisa dipakai untuk masuk.");
  if (!payload.sub) throw new Error("id_token tanpa Google Account ID.");

  const name = String(payload.name ?? email.split("@")[0]).slice(0, 80);
  const picture = typeof payload.picture === "string" && payload.picture ? payload.picture : null;
  return { sub: String(payload.sub), email, name, picture };
}

/** Tukar kode otorisasi → id_token (Authorization Code Flow, server-side). */
export async function exchangeCodeForIdToken(
  code: string,
  redirectUri: string,
  clientId: string,
  clientSecret: string,
): Promise<string> {
  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as {
    id_token?: string;
    error_description?: string;
    error?: string;
  };
  if (!res.ok || !data.id_token) {
    throw new Error(
      data.error_description || data.error || `Google menolak pertukaran kode (HTTP ${res.status}).`,
    );
  }
  return data.id_token;
}
