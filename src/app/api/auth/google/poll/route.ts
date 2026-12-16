import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * POLL STATUS SERAH-TERIMA (v1.3.49) — GET /api/auth/google/poll?state=…
 *
 * Dipanggil berulang oleh halaman /auth/google/menunggu di WebView aplikasi
 * Android selama pengguna menyetujui persetujuan Google di Chrome. Begitu
 * callback Google selesai (baris GoogleHandoff ada untuk `state` ini),
 * halaman menunggu menukar token via /api/auth/google/tukar dan aplikasi
 * langsung masuk — tanpa satu pun ketukan di Chrome.
 *
 * Kunci `state` = 192-bit acak yang HANYA diketahui aplikasi (dari URL
 * persetujuan yang di-intercept) — respons selalu 200 dgn `siap` boolean
 * agar tidak ada oracle keberadaan; token TIDAK dikirim di sini (penukaran
 * satu pakai lewat /tukar).
 */
export async function GET(req: NextRequest) {
  const state = (req.nextUrl.searchParams.get("state") ?? "").trim();
  let siap = false;
  if (state && state.length <= 128) {
    try {
      const row = await db.googleHandoff.findUnique({ where: { state } });
      siap = !!row && !row.usedAt && row.expiresAt >= new Date();
    } catch {
      // DB sesaat tak terjangkau — anggap belum siap; halaman menunggu
      // akan mencoba lagi pada siklus berikutnya.
    }
  }
  return NextResponse.json(
    { ok: true, siap },
    { headers: { "Cache-Control": "no-store" } },
  );
}
