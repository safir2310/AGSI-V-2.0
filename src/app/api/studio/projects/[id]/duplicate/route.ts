import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** POST /api/studio/projects/[id]/duplicate — duplikat proyek milik sendiri. */

export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getCurrentUser().catch(() => null);
  if (!user) return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  const src = await db.designProject.findUnique({ where: { id } });
  if (!src || src.userId !== user.id) {
    return NextResponse.json({ error: "Proyek tidak ditemukan." }, { status: 404 });
  }
  const copy = await db.designProject.create({
    data: {
      userId: user.id,
      name: `${src.name} (salinan)`.slice(0, 80),
      folder: src.folder,
      width: src.width,
      height: src.height,
      data: src.data as object,
      thumbnail: src.thumbnail,
      favorite: false,
      versions: [],
      exportLog: [],
    },
  });
  return NextResponse.json({ project: copy }, { status: 201 });
}
