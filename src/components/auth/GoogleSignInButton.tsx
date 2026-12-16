"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

/**
 * TOMBOL "LANJUTKAN DENGAN GOOGLE" (v1.3.49) — Google OAuth 2.0/OIDC.
 *
 * Desain: putih, border abu-abu, sudut membulat, ikon "G" resmi Google
 * berwarna (SVG resmi 4 warna). Menjalankan Authorization Code Flow penuh:
 * browser diarahkan ke /api/auth/google/start (server yang memegang Client
 * Secret) — tidak ada secret di frontend.
 *
 * Hanya untuk PELANGGAN — Owner/admin/kasir tetap memakai email & kata
 * sandi AGSI (ditolak server walau dibuka paksa).
 */

/** Ikon "G" resmi Google (logo 4 warna). */
export function GoogleIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
      />
    </svg>
  );
}

export function GoogleSignInButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        // Alur OAuth penuh via server — halaman berganti ke persetujuan Google.
        setBusy(true);
        window.location.href = "/api/auth/google/start";
      }}
      className="press-effect flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-neutral-200 bg-white text-sm font-bold text-neutral-700 shadow-sm transition hover:bg-neutral-50 hover:shadow-md disabled:opacity-60"
    >
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin text-neutral-400" />
      ) : (
        <GoogleIcon />
      )}
      Lanjutkan dengan Google
    </button>
  );
}
