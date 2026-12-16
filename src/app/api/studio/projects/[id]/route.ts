import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Design, VersionSnapshot } from "@/lib/studio/types";

export const dynamic = "force-dynamic";

/**
 * /api/studio/projects/[id] — muat, AUTOSAVE, hapus.
 *
 * PUT (autosave klien, dipanggil debounce 1,2 dtk):
 *  - data/name/folder/favorite/thumbnail/width/height opsional.
 *  - SNAPSHOT VERSI OTOMATIS: sebelum menimpa `data`, bila snapshot terakhir
 *    lebih tua dari 5 menit → simpan versi lama (maks 15, terbaru dipangkas)
 *    sehingga riwayat perubahan bisa dibuka & dipulihkan.
 *  - exportLog: body.exportEntry utk mencatat riwayat ekspor (maks 30).
 */

type Ctx = { params: Promise<{ id: string }> };

async function milikUser(id: string) {
  const user = await getCurrentUser().catch(() => null);
  if (!user) return { error: NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 }) };
  const project = await db.designProject.findUnique({ where: { id } });
  if (!project || project.userId !== user.id) {
    return { error: NextResponse.json({ error: "Proyek tidak ditemukan." }, { status: 404 }) };
  }
  return { user, project };
}

export async function GET(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const { error, project } = await milikUser(id);
  if (error) return error;
  return NextResponse.json({ project });
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const { error, project } = await milikUser(id);
  if (error) return error;

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Body tidak valid." }, { status: 400 });

  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim().slice(0, 80);
  if (typeof body.folder === "string" && body.folder.trim()) patch.folder = body.folder.trim().slice(0, 40);
  if (typeof body.favorite === "boolean") patch.favorite = body.favorite;
  if (typeof body.thumbnail === "string") patch.thumbnail = body.thumbnail.slice(0, 200_000);
  if (Number.isFinite(body.width)) patch.width = Math.max(64, Math.min(8192, Math.round(body.width)));
  if (Number.isFinite(body.height)) patch.height = Math.max(64, Math.min(8192, Math.round(body.height)));

  // ===== SNAPSHOT VERSI (riwayat perubahan) =====
  let versions = (Array.isArray(project.versions) ? project.versions : []) as VersionSnapshot[];
  if (body.data && typeof body.data === "object") {
    const last = versions[versions.length - 1];
    const now = Date.now();
    const perluSnapshot = !last || now - new Date(last.at).getTime() > 5 * 60 * 1000;
    if (perluSnapshot) {
      versions = [
        ...versions.slice(-14),
        { at: new Date().toISOString(), data: project.data as unknown as Design },
      ];
      patch.versions = versions;
    }
    patch.data = body.data;
  }

  // ===== RIWAYAT EKSPOR =====
  if (body.exportEntry && typeof body.exportEntry === "object") {
    const log = (Array.isArray(project.exportLog) ? project.exportLog : []).slice(-29);
    patch.exportLog = [...log, body.exportEntry];
  }

  const updated = await db.designProject.update({ where: { id }, data: patch });
  return NextResponse.json({ project: updated });
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const { error } = await milikUser(id);
  if (error) return error;
  await db.designProject.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
