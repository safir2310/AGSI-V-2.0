import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * EXCHANGE HALAMAN JEMBATAN (v1.3.49) — GET /api/auth/google/exchange
 *
 * Dipanggil oleh /auth/google/selesai SETELAH callback menetapkan cookie
 * sesi: server membaca cookie sesi (HttpOnly) dan mengirim TOKEN sesi ke
 * klien — pola IDENTIK dengan /api/auth/login (token di badan respons untuk
 * penyimpanan localStorage sebagai fallback Bearer). Penanda "akun baru"
 * ikut dikirim lalu cookie-nya dihapus.
 */
export async function GET() {
  const user = await getCurrentUser().catch(() => null);
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Sesi Google tidak ditemukan — coba masuk lagi." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value ?? "";
  const isNew = jar.get("agsi_oauth_new")?.value === "1";

  const res = NextResponse.json(
    { ok: true, token, isNew, user },
    { headers: { "Cache-Control": "no-store" } },
  );
  res.cookies.delete("agsi_oauth_new");
  return res;
}
