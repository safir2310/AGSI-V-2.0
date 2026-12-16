import { NextRequest, NextResponse } from "next/server";
import { createSession } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * TUKAR SERAH-TERIMA JADI SESI (v1.3.49) — POST /api/auth/google/tukar
 * Body JSON: { "state": "…" }
 *
 * Dipanggil SEKALI oleh /auth/google/menunggu di WebView aplikasi Android
 * setelah /poll melaporkan siap. `state` = penanda alur Google yang HANYA
 * diketahui aplikasi (dari URL persetujuan yang di-intercept, 192-bit acak).
 * Server memetakan state → baris GoogleHandoff, mengklaimnya ATOMIK sekali
 * pakai (updateMany where usedAt: null — dua halaman menunggu tidak bisa
 * menang bersamaan), membuat SESI BARU untuk pengguna tersebut
 * (createSession — cookie HttpOnly+Secure untuk WebView + token di badan
 * respons sebagai fallback Bearer, pola identik login biasa dan
 * /api/auth/google/exchange), lalu mengirim data sesi.
 *
 * Baris handoff kedaluwarsa 10 menit dan hanya dibuat oleh callback Google
 * yang sukses — jendela serah-terima sempit, tidak bisa dipakai memaksa
 * masuk akun lain.
 */
export async function POST(req: NextRequest) {
  let state = "";
  try {
    const body = (await req.json()) as { state?: unknown };
    state = typeof body?.state === "string" ? body.state.trim() : "";
  } catch {
    /* badan bukan JSON → state kosong → ditolak di bawah */
  }
  if (!state || state.length > 128) {
    return NextResponse.json(
      { ok: false, error: "Penanda serah-terima tidak valid." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const row = await db.googleHandoff.findUnique({ where: { state } }).catch(() => null);
  if (!row || row.usedAt || row.expiresAt < new Date()) {
    return NextResponse.json(
      { ok: false, error: "Sesi serah-terima sudah dipakai atau kedaluwarsa — masuk lagi ya." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  // Klaim satu pakai ATOMIK: hanya permintaan pertama yang menang.
  const claim = await db.googleHandoff.updateMany({
    where: { id: row.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  if (claim.count === 0) {
    return NextResponse.json(
      { ok: false, error: "Sesi serah-terima sudah dipakai — masuk lagi ya." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const user = await db.user.findUnique({ where: { id: row.userId } });
  if (!user || user.role !== "CUSTOMER") {
    return NextResponse.json(
      { ok: false, error: "Akun tidak dapat masuk lewat Google." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  // Sesi BARU milik WebView (cookie untuk origin aplikasi + token Bearer).
  const sessionToken = await createSession(user.id);

  return NextResponse.json(
    {
      ok: true,
      token: sessionToken,
      isNew: row.isNew,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        memberCode: user.memberCode,
        avatarUrl: user.avatarUrl,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
