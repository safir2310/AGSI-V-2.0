import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, createSession, hashPassword } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  canonicalOAuthOrigin,
  consumeOAuthState,
  exchangeCodeForIdToken,
  googleOAuthConfig,
  verifyGoogleIdToken,
} from "@/lib/google-auth";

export const dynamic = "force-dynamic";

/**
 * CALLBACK GOOGLE SIGN-IN (v1.3.49) — GET /api/auth/google/callback
 *
 * 1) Anti-CSRF & anti-replay: `state` dari Google dicocokkan dengan baris
 *    sekali pakai di tabel GoogleAuthState (langsung dihapus).
 * 2) Authorization Code Flow: kode ditukar dengan Client Secret DI SERVER.
 * 3) id_token diverifikasi kriptografis (JWKS) + iss/aud/exp/nonce +
 *    email_verified — email Google HARUS terverifikasi.
 * 4) Akun: cari berdasarkan googleId → lalu email.
 *    - Pelanggan dengan email sama (metode lain) → PENAUTAN aman (kepemilikan
 *      email sudah dibuktikan Google).
 *    - Baru → dibuat sebagai CUSTOMER (memberCode sama seperti registrasi).
 *    - OWNER/ADMIN/CASHIER/COURIER → DITOLAK: masuk Google khusus pelanggan.
 *    - Email terikat Google ID lain → DITOLAK (anti account-takeover).
 * 5) createSession: cookie HttpOnly+Secure (mekanisme sesi AGSI yang sama),
 *    lalu halaman jembatan /auth/google/selesai mengantar pengguna.
 */

const NEW_COOKIE = "agsi_oauth_new";

function originOf(req: NextRequest): string {
  const proto = (req.headers.get("x-forwarded-proto") ?? "https").split(",")[0].trim();
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "")
    .split(",")[0]
    .trim();
  if (!host) return new URL(req.url).origin;
  return `${proto}://${host}`;
}

export async function GET(req: NextRequest) {
  const origin = originOf(req);
  const failUrl = (alasan: string) =>
    new URL(`/auth/google/selesai?status=gagal&alasan=${encodeURIComponent(alasan)}`, origin);
  try {
    const cfg = googleOAuthConfig();
    if (!cfg.enabled) return NextResponse.redirect(failUrl("nonaktif"));

    const qp = req.nextUrl.searchParams;
    const gErr = qp.get("error");
    if (gErr) {
      return NextResponse.redirect(failUrl(gErr === "access_denied" ? "dibatalkan" : gErr));
    }
    const code = qp.get("code") ?? "";
    const state = qp.get("state") ?? "";
    if (!code || !state) return NextResponse.redirect(failUrl("callback-tak-lengkap"));

    // ===== ANTI-CSRF: state sekali pakai (dihapus sejak dibaca) =====
    const st = await consumeOAuthState(state);
    if (!st) return NextResponse.redirect(failUrl("state-kadaluarsa"));

    // ===== Kode → id_token (Authorization Code Flow, server-side) =====
    // redirect_uri harus IDENTIK dengan yang dipakai start = origin kanonik
    // terdaftar (bukan host tempat callback ini kebetulan dijalankan).
    const redirectUri = `${canonicalOAuthOrigin()}/api/auth/google/callback`;
    const idToken = await exchangeCodeForIdToken(
      code,
      redirectUri,
      cfg.clientId,
      cfg.clientSecret,
    );
    const prof = await verifyGoogleIdToken(idToken, cfg.clientId, st.nonce);

    // ===== AKUN: googleId → email (email = identitas unik) =====
    let user = await db.user.findUnique({ where: { googleId: prof.sub } });
    let isNew = false;
    if (user) {
      if (user.role !== "CUSTOMER") return NextResponse.redirect(failUrl("petugas"));
    } else {
      user = await db.user.findUnique({ where: { email: prof.email } });
      if (user) {
        if (user.role !== "CUSTOMER") return NextResponse.redirect(failUrl("petugas"));
        if (user.googleId && user.googleId !== prof.sub) {
          // Email sama tapi sudah terikat Google ID lain — JANGAN pernah
          // menimpa (anti account-takeover / duplikasi).
          return NextResponse.redirect(failUrl("terikat-akun-lain"));
        }
        // ===== PENAUTAN AKUN SECARA AMAN =====
        // Kepemilikan email SUDAH diverifikasi Google (email_verified true +
        // id_token tervalidasi kriptografis) — syarat penautan terpenuhi.
        user = await db.user.update({
          where: { id: user.id },
          data: {
            googleId: prof.sub,
            avatarUrl: prof.picture ?? user.avatarUrl,
            // nama/foto Google hanya dipakai bila profil AGSI masih kosong
            name: user.name.trim() ? user.name : prof.name,
          },
        });
      } else {
        // ===== PENDAFTARAN BARU — SELALU PELANGGAN =====
        isNew = true;
        const { generateMemberCode } = await import("@/lib/points");
        user = await db.user.create({
          data: {
            email: prof.email,
            name: prof.name,
            googleId: prof.sub,
            avatarUrl: prof.picture,
            authProvider: "google",
            role: "CUSTOMER",
            memberCode: generateMemberCode(),
            // TIDAK ADA password Google — hash acak yang mustahil ditebak
            // (kolom wajib di skema). Pemilik akun tetap bisa memakai
            // "Lupa Password" bila kelak ingin masuk dengan kata sandi.
            passwordHash: hashPassword(randomBytes(32).toString("hex")),
          },
        });
      }
    }

    // ===== SESI — mekanisme AGSI yang sudah berjalan (cookie HttpOnly +
    // Secure/SameSite otomatis, baris Session di DB) =====
    await createSession(user.id);

    // ===== SERAH-TERIMA UNTUK APLIKASI ANDROID (v1.3.49) =====
    // Sesi tadi hidup di Chrome (callback di domain kanonik) — WebView
    // aplikasi tidak memegang cookie itu. Baris GoogleHandoff (token sekali
    // pakai, kunci = state yang hanya diketahui aplikasi) membuat WebView
    // bisa MENUNGGU lewat /api/auth/google/poll lalu menukar token via
    // /api/auth/google/tukar menjadi sesinya sendiri — aplikasi masuk
    // OTOMATIS begitu pengguna menyetujui di Chrome, tanpa ketukan di sana.
    // Gagal dibuat → alur manual via halaman selesai tetap berjalan.
    await db.googleHandoff
      .create({
        data: {
          state,
          token: randomBytes(32).toString("hex"),
          userId: user.id,
          isNew,
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        },
      })
      .catch(() => undefined);

    // v1.3.50 — alur yang MULAI dari aplikasi (state berawalan "a" dari
    // /start) diarahkan ke halaman selesai mode "antar balik ke aplikasi":
    // halaman itu menukar token lalu menembak deep link agsi:// yang membuka
    // aplikasi OTOMATIS — sesi tidak berhenti berjalan di web.
    const dariAplikasi = state.startsWith("a");
    const res = NextResponse.redirect(
      new URL(
        dariAplikasi ? "/auth/google/selesai?dari=aplikasi" : "/auth/google/selesai",
        origin,
      ),
    );
    // Penanda "akun baru" utk halaman jembatan (bukan rahasia) — dibaca &
    // dihapus oleh /api/auth/google/exchange.
    const jar = await cookies();
    res.cookies.set(NEW_COOKIE, isNew ? "1" : "0", {
      httpOnly: true,
      sameSite: "lax",
      secure: origin.startsWith("https"),
      path: "/",
      maxAge: 600,
    });
    void jar; // cookie sesi sudah ditulis createSession lewat next/headers
    return res;
  } catch (e) {
    console.warn("google callback gagal:", e instanceof Error ? e.message : e);
    return NextResponse.redirect(failUrl("server"));
  }
}
