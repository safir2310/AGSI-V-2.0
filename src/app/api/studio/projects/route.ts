import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { uid } from "@/lib/studio/types";

export const dynamic = "force-dynamic";

/**
 * /api/studio/projects — daftar & buat proyek desain (AGSI POSTER & BANNER
 * STUDIO v1.4.0). GET mengembalikan metadata RINGAN (tanpa `data` penuh)
 * agar daftar proyek tetap cepat; data desain diambil per proyek.
 */

export async function GET(req: NextRequest) {
  const user = await getCurrentUser().catch(() => null);
  if (!user) return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });

  const projects = await db.designProject.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      name: true,
      folder: true,
      favorite: true,
      width: true,
      height: true,
      thumbnail: true,
      updatedAt: true,
      createdAt: true,
    },
  });
  return NextResponse.json({ projects });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser().catch(() => null);
  if (!user) return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const name = String(body?.name ?? "Desain Tanpa Judul").slice(0, 80);
  const folder = String(body?.folder ?? "Umum").slice(0, 40);
  const data = body?.data ?? null;
  const width = Number(body?.width ?? 1080);
  const height = Number(body?.height ?? 1080);
  if (!data || typeof data !== "object") {
    return NextResponse.json({ error: "Data desain wajib ada." }, { status: 400 });
  }

  const project = await db.designProject.create({
    data: {
      id: uid().replace("el", "dp"),
      userId: user.id,
      name,
      folder,
      width: Math.max(64, Math.min(8192, Math.round(width))),
      height: Math.max(64, Math.min(8192, Math.round(height))),
      data,
      thumbnail: typeof body?.thumbnail === "string" ? body.thumbnail.slice(0, 200_000) : null,
    },
  });
  return NextResponse.json({ project }, { status: 201 });
}
