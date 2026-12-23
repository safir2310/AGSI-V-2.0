import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser, isAdminRole } from "@/lib/auth";

/**
 * GET /api/chat/image/[id] — foto pada pesan chat, disajikan ON-DEMAND.
 * Daftar pesan tidak membawa bytes (kolom imageData tidak di-select), jadi
 * gelembung chat memuat gambar lewat endpoint ini (auth via cookie/token):
 *   - pemilik utas (pelanggan itu sendiri) boleh melihat;
 *   - ADMIN/OWNER (petugas CS) boleh melihat semua utas;
 *   - CASHIER & orang lain → 403.
 * Foto pesan bersifat abadi → Cache-Control privat + immutable agar tidak
 * diunduh ulang setiap polling 4 detik.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }
  const { id } = await params;
  try {
    const message = await db.chatMessage.findUnique({
      where: { id },
      select: { imageData: true, imageMime: true, thread: { select: { userId: true } } },
    });
    if (!message || !message.imageData || !message.imageMime) {
      return NextResponse.json({ error: "Foto tidak ditemukan." }, { status: 404 });
    }
    const allowed = isAdminRole(user.role) || message.thread.userId === user.id;
    if (!allowed) {
      return NextResponse.json({ error: "Tidak diizinkan." }, { status: 403 });
    }
    const buf = Buffer.from(message.imageData, "base64");
    if (!buf.byteLength) {
      return NextResponse.json({ error: "Foto tidak ditemukan." }, { status: 404 });
    }
    return new Response(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": message.imageMime,
        "Content-Length": String(buf.byteLength),
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Terjadi kesalahan server." }, { status: 500 });
  }
}
