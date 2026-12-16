import { NextResponse } from "next/server";
import { googleOAuthConfig } from "@/lib/google-auth";

/**
 * STATUS GOOGLE SIGN-IN (v1.3.49) — GET /api/auth/google
 * Halaman masuk memanggil ini untuk memutuskan apakah tombol
 * "Lanjutkan dengan Google" ditampilkan. HANYA status booleans —
 * Client Secret tidak pernah keluar dari server env.
 */
export async function GET() {
  const cfg = googleOAuthConfig();
  return NextResponse.json(
    { ok: true, enabled: cfg.enabled },
    { headers: { "Cache-Control": "no-store" } },
  );
}
