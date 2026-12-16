import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { buildGoogleAuthUrl, canonicalOAuthOrigin, createOAuthState, googleOAuthConfig } from "@/lib/google-auth";

export const dynamic = "force-dynamic";

/**
 * MULAI ALUR GOOGLE SIGN-IN (v1.3.49) — GET /api/auth/google/start
 *
 * Authorization Code Flow: state+nonce acak sekali pakai dibuat di server
 * (tabel GoogleAuthState — TAHAN LINTAS BROWSER: di aplikasi Android alur
 * dimulai di WebView lalu lanjut di Chrome, cookie tidak ikut pindah), lalu
 * pengguna diarahkan ke persetujuan Google. Client Secret tidak menyentuh
 * klien sama sekali.
 *
 * Di aplikasi Android: accounts.google.com di luar daftar host aplikasi →
 * WebView otomatis melanjutkan ke browser eksternal (Chrome) — sesuai
 * kebijakan Google yang menolak OAuth di WebView. WebView diberi halaman
 * perantara singkat dulu supaya pemilik tahu apa yang terjadi.
 */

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
  const cfg = googleOAuthConfig();
  if (!cfg.enabled) {
    return NextResponse.redirect(
      new URL("/auth/google/selesai?status=gagal&alasan=nonaktif", origin),
    );
  }

  // Sudah login → jangan tampilkan alur lagi; langsung ke halaman selesai
  // yang meneruskan ke Beranda (pengguna tak melihat halaman masuk lagi).
  const existing = await getCurrentUser().catch(() => null);
  if (existing) {
    return NextResponse.redirect(new URL("/auth/google/selesai", origin));
  }

  const { state, nonce } = await createOAuthState(
    (req.headers.get("user-agent") ?? "").includes("AGSIAndroidApp") ? "a" : "w",
  );
  // redirect_uri SELALU origin kanonik terdaftar di Google Cloud — host
  // tempat tombol diklik (domain APK, alias, URL preview berakhiran acak)
  // tidak boleh ikut jadi redirect_uri, kalau tidak Google menjawab
  // 400 redirect_uri_mismatch.
  const googleUrl = buildGoogleAuthUrl(
    `${canonicalOAuthOrigin()}/api/auth/google/callback`,
    state,
    nonce,
    cfg.clientId,
  );

  // Aplikasi Android (WebView) — halaman perantara + lanjut otomatis:
  // navigasi ke accounts.google.com diambil alih aplikasi → Chrome.
  if ((req.headers.get("user-agent") ?? "").includes("AGSIAndroidApp")) {
    const html = `<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="1;url=${googleUrl.replace(/&/g, "&amp;")}">
<title>Melanjutkan ke Google…</title>
<style>body{font-family:system-ui,sans-serif;background:#fff7ed;color:#44403c;display:flex;min-height:70vh;align-items:center;justify-content:center;margin:0}main{max-width:340px;padding:24px;text-align:center}h1{font-size:16px;color:#ea580c;margin:8px 0}p{font-size:13px;line-height:1.6;margin:6px 0}</style>
</head><body><main>
<h1>Melanjutkan ke Google…</h1>
<p>Halaman persetujuan Google dibuka di <b>browser (Chrome)</b> sesuai kebijakan keamanan Google.</p>
<p>Setelah memilih akun, kamu otomatis DIBAWA BALIK ke aplikasi AGSI.</p>
<p><a href="${googleUrl.replace(/&/g, "&amp;")}">Tidak terjadi apa-apa? Ketuk di sini</a></p>
</main></body></html>`;
    return new NextResponse(html, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  }

  return NextResponse.redirect(googleUrl);
}
