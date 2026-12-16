import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * POST /api/studio/ai/image — pembangkit gambar AI generatif (premium).
 *
 * Mencoba SDK z-ai bila tersedia di runtime (butuh kredensial env). Bila
 * tidak tersedia → 503 { available:false } dan KLIEN otomatis jatuh ke
 * generator latar prosedural (ai.ts) sehingga fitur tetap berfungsi.
 * POST body: { prompt: string, w?: number, h?: number }
 */

export async function POST(req: NextRequest) {
  const user = await getCurrentUser().catch(() => null);
  if (!user) return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });

  const body = await req.json().catch(() => null);
  const prompt = String(body?.prompt ?? "").slice(0, 600);
  if (!prompt.trim()) return NextResponse.json({ error: "Deskripsi wajib ada." }, { status: 400 });

  try {
    // Import dinamis: modul hanya diuji saat dipanggil — bila kredensial
    // tidak ada, gagal tertangkap dan dilaporkan jujur ke klien.
    const mod = (await import("z-ai-web-dev-sdk")) as unknown as {
      default?: { create?: () => Promise<unknown> };
    };
    const factory = mod.default?.create ?? mod.default;
    if (typeof factory !== "function") throw new Error("SDK tidak tersedia");
    const zai = await (factory as () => Promise<{
      images?: { generate?: (args: { prompt: string; size?: string }) => Promise<{ base64?: string; url?: string }> };
    }>)();
    const size =
      (body?.w ?? 0) >= (body?.h ?? 0) ? "1024x1024" : "1024x1024";
    const result = await zai.images?.generate?.({ prompt, size });
    const b64 = result?.base64;
    if (b64) {
      return NextResponse.json({ available: true, dataUrl: `data:image/png;base64,${b64}` });
    }
    if (result?.url) return NextResponse.json({ available: true, dataUrl: result.url });
    throw new Error("SDK tidak menghasilkan gambar");
  } catch {
    return NextResponse.json(
      { available: false, error: "Layanan gambar AI belum tersedia — generator latar pintar studio dipakai sebagai gantinya." },
      { status: 503 },
    );
  }
}
