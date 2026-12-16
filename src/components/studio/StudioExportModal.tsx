"use client";

/**
 * StudioExportModal.tsx — mesin ekspor HD studio: PNG / JPG / WebP / PDF,
 * resolusi hingga 8K (pixelRatio dari desain), DPI 72/150/300 (PDF), latar
 * transparan, slider kualitas, ekspor seluruh kanvas atau elemen terpilih,
 * pratinjau sebelum unduh, simpan ke perangkat (bridge APK Unduhan/AGSI
 * lewat nativeSaveFileAuto; browser → unduh biasa), catat riwayat ekspor.
 */
import { useState } from "react";
import { Download, ImageDown, Loader2, Save, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useNoticeStore } from "@/lib/store";
import { nativeSaveFileAuto, nativeSaveSupported } from "@/lib/native-file";
import { EXPORT_SIZES } from "@/lib/studio/templates";
import { estimateDataUrlKb } from "@/lib/studio/image-tools";
import type { EditorApi } from "./StudioEditor";
import { cn } from "@/lib/utils";

type Fmt = "png" | "jpg" | "webp" | "pdf";

export function StudioExportModal({ api, onClose }: { api: EditorApi; onClose: () => void }) {
  const showNotice = useNoticeStore((s) => s.show);
  const [fmt, setFmt] = useState<Fmt>("png");
  const [sizeIdx, setSizeIdx] = useState(0);
  const [custom, setCustom] = useState(0);
  const [transparent, setTransparent] = useState(false);
  const [onlySelected, setOnlySelected] = useState(false);
  const [quality, setQuality] = useState(95);
  const [dpi, setDpi] = useState(300);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [previewKb, setPreviewKb] = useState(0);

  const premium = api.premium;
  const customMode = sizeIdx === EXPORT_SIZES.length;
  const label = customMode ? "Kustom" : EXPORT_SIZES[sizeIdx].label;
  const targetLong = customMode ? custom : EXPORT_SIZES[sizeIdx].w || EXPORT_SIZES[sizeIdx].h;
  const hd = targetLong > 1080;

  const buat = async () => {
    setBusy(true);
    setPreview(null);
    try {
      const url = await api.api.exportStage({ format: fmt, targetLong, transparent: transparent && fmt !== "jpg", quality: quality / 100, dpi, onlySelected });
      if (!url) throw new Error("gagal");
      setPreview(url);
      setPreviewKb(estimateDataUrlKb(url));
    } catch {
      showNotice({ type: "error", title: "Ekspor gagal", message: "Coba resolusi lebih kecil atau muat ulang halaman." });
    } finally {
      setBusy(false);
    }
  };

  const unduh = async () => {
    if (!preview) return;
    const ext = fmt === "pdf" ? "pdf" : fmt;
    const fname = `${api.projectName.replace(/[^\w\-]+/g, "_") || "desain"}_${label.replace(/[^\dx×]+/g, "")}.${ext}`;
    try {
      if (nativeSaveSupported()) {
        const b64 = preview.split(",")[1] ?? "";
        const r = await nativeSaveFileAuto(b64, fname, fmt === "pdf" ? "application/pdf" : `image/${fmt === "jpg" ? "jpeg" : fmt}`);
        showNotice({
          type: "success",
          title: r.ok ? "Tersimpan ✓" : "Gagal simpan",
          message: r.ok ? `${fname} → Unduhan/AGSI (${previewKb} KB)` : r.message || "Coba unduh biasa.",
        });
        if (!r.ok) throw new Error("fallback");
      } else {
        throw new Error("fallback");
      }
    } catch {
      const a = document.createElement("a");
      a.href = preview;
      a.download = fname;
      a.click();
      showNotice({ type: "success", title: "Diunduh ✓", message: `${fname} (${previewKb} KB)` });
    } finally {
      // catat riwayat ekspor ke proyek (riwayat ekspor tampil di manager)
      api.api.logExport({ format: fmt.toUpperCase(), resolution: label, kb: previewKb });
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-neutral-900/80 p-4 backdrop-blur-md" role="dialog" aria-modal="true">
      <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white text-neutral-900 shadow-2xl ring-1 ring-orange-200">
        <header className="flex items-center justify-between bg-gradient-to-r from-orange-700 via-orange-600 to-orange-500 px-5 py-3.5 text-white">
          <p className="text-sm font-black">Ekspor Desain</p>
          <button onClick={onClose} className="press-effect rounded-lg p-1 hover:bg-white/15" aria-label="Tutup"><X className="h-4.5 w-4.5" /></button>
        </header>
        <div className="px-5 py-4">
          <p className="mb-1.5 text-[9px] font-black uppercase tracking-widest text-neutral-400">Format</p>
          <div className="mb-3 grid grid-cols-4 gap-1.5">
            {(["png", "jpg", "webp", "pdf"] as Fmt[]).map((f) => (
              <button key={f} onClick={() => setFmt(f)} className={cn("press-effect rounded-xl border py-2 text-[11px] font-black uppercase transition", fmt === f ? "border-orange-500 bg-orange-600 text-white" : "border-neutral-200 hover:bg-neutral-50")}>
                {f}
              </button>
            ))}
          </div>

          <p className="mb-1.5 text-[9px] font-black uppercase tracking-widest text-neutral-400">Resolusi</p>
          <div className="mb-1.5 grid grid-cols-2 gap-1.5">
            {EXPORT_SIZES.map((s, i) => (
              <button
                key={s.label}
                onClick={() => {
                  if (s.premium && !premium) {
                    showNotice({ type: "error", title: "Ekspor HD Premium", message: "Resolusi besar tersedia untuk Admin/Owner." });
                    return;
                  }
                  setSizeIdx(i);
                }}
                className={cn("press-effect rounded-xl border py-2 text-[11px] font-bold transition", sizeIdx === i ? "border-orange-500 bg-orange-50 text-orange-700" : "border-neutral-200 hover:bg-neutral-50", s.premium && !premium && "opacity-50")}
              >
                {s.label}{s.premium && !premium ? " 🔒" : ""}
              </button>
            ))}
            <button onClick={() => setSizeIdx(EXPORT_SIZES.length)} className={cn("press-effect rounded-xl border py-2 text-[11px] font-bold transition", customMode ? "border-orange-500 bg-orange-50 text-orange-700" : "border-neutral-200")}>Kustom</button>
          </div>
          {customMode && (
            <div className="mb-2">
              <input
                type="range" min={200} max={7680} value={custom || 1080}
                onChange={(e) => setCustom(Number(e.target.value))}
                className="h-1.5 w-full accent-orange-600"
              />
              <p className="text-[10px] font-bold text-neutral-500">Sisi terpanjang: {custom || 1080} px {custom > 1080 && !premium && "(HD Premium untuk >1080)"}</p>
            </div>
          )}

          <div className="mb-3 flex gap-3">
            <label className="flex items-center gap-1.5 text-[11px] font-bold">
              <input type="checkbox" checked={transparent} onChange={(e) => setTransparent(e.target.checked)} className="accent-orange-600" disabled={fmt === "jpg"} />
              Latar transparan
            </label>
            <label className="flex items-center gap-1.5 text-[11px] font-bold">
              <input type="checkbox" checked={onlySelected} onChange={(e) => setOnlySelected(e.target.checked)} className="accent-orange-600" disabled={!api.sel.length} />
              Hanya elemen terpilih
            </label>
          </div>

          {fmt === "pdf" && (
            <div className="mb-3">
              <p className="mb-1.5 text-[9px] font-black uppercase tracking-widest text-neutral-400">DPI Cetak</p>
              <div className="grid grid-cols-3 gap-1.5">
                {[72, 150, 300].map((d) => (
                  <button key={d} onClick={() => setDpi(d)} className={cn("press-effect rounded-xl border py-2 text-[11px] font-black", dpi === d ? "border-orange-500 bg-orange-600 text-white" : "border-neutral-200")}>{d} DPI</button>
                ))}
              </div>
            </div>
          )}
          {fmt !== "pdf" && fmt !== "png" && (
            <div className="mb-3">
              <p className="mb-1 text-[9px] font-black uppercase tracking-widest text-neutral-400">Kualitas ({quality}%)</p>
              <input type="range" min={40} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="h-1.5 w-full accent-orange-600" />
            </div>
          )}

          {preview && (
            <div className="mb-3 rounded-2xl border border-neutral-200 p-2">
              <p className="mb-1.5 text-[10px] font-black uppercase tracking-widest text-neutral-400">Pratinjau — {label} • {previewKb} KB</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="Pratinjau ekspor" className="max-h-56 w-full rounded-xl object-contain ring-1 ring-black/5" />
            </div>
          )}

          <div className="flex gap-2">
            <button onClick={buat} disabled={busy} className="press-effect flex flex-1 items-center justify-center gap-2 rounded-2xl border border-orange-400 bg-orange-50 py-3 text-xs font-black text-orange-700 transition hover:bg-orange-100 disabled:opacity-50">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageDown className="h-4 w-4" />} Buat Pratinjau
            </button>
            <button onClick={unduh} disabled={!preview} className="press-effect flex flex-1 items-center justify-center gap-2 rounded-2xl bg-orange-600 py-3 text-xs font-black text-white shadow-lg shadow-orange-600/25 transition hover:bg-orange-700 disabled:opacity-50">
              <Download className="h-4 w-4" /> Unduh
            </button>
          </div>
          <p className="mt-2 flex items-center gap-1 text-[10px] font-bold text-neutral-400">
            <Save className="h-3 w-3" /> {nativeSaveSupported() ? "Di aplikasi Android: tersimpan ke Unduhan/AGSI" : "Browser: berkas langsung diunduh"} • teks & bentuk di-render ulang tajam pada resolusi mana pun
          </p>
        </div>
      </div>
    </div>
  );
}
