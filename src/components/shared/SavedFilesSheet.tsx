"use client";

/**
 * SHEET "BERKAS TERSIMPAN" (v1.3.48) — permintaan pemilik: "buat cetak struk
 * laporan juga dapat di download dari aplikasi". Struk & laporan yang pernah
 * disimpan (Unduhan/AGSI) kini dapat dibuka / dibagikan / dihapus LAGI
 * langsung dari dalam aplikasi — tanpa File Manager. Di Android 10+ daftar
 * dibaca dari MediaStore; Android 8–9 dari folder publik (izin penyimpanan).
 * Di browser biasa sheet ini tidak dipasang (unduhan browser berjalan
 * seperti biasa di folder unduhan browser).
 */

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { useNoticeStore } from "@/lib/store";
import {
  nativeDeleteSavedFile,
  nativeListSavedFiles,
  nativeOpenSavedFile,
  nativeSavedFilesSupported,
  nativeShareSavedFile,
  type SavedFileInfo,
} from "@/lib/native-file";
import { isAgsiApp, pesanPerluPembaruan } from "@/lib/app-release";

/** Ukuran berkas gaya Indonesia: "45,2 KB" / "1,3 MB" */
function fmtSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
  if (bytes >= 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${bytes} B`;
}

/** Tanggal berkas: "09 Des 2026 21.45" */
function fmtDate(ms: number): string {
  return new Date(ms).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function BerkasIcon({ mime }: { mime: string }) {
  if (mime.startsWith("image/")) {
    return <ImageIcon className="h-4 w-4 shrink-0 text-neutral-500" />;
  }
  if (mime === "text/csv") {
    return <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600" />;
  }
  return <FileText className="h-4 w-4 shrink-0 text-orange-600" />;
}

export function SavedFilesSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const show = useNoticeStore((s) => s.show);
  const [files, setFiles] = useState<SavedFileInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Nama berkas yang menunggu konfirmasi hapus (ketuk Hapus dua kali) */
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await nativeListSavedFiles();
    if (res.ok) setFiles(res.files);
    else setError(res.message || "Daftar berkas tidak dapat dimuat.");
    setLoading(false);
  }, []);

  useEffect(() => {
    if (open && isAgsiApp() && nativeSavedFilesSupported()) void load();
    if (!open) setConfirmDelete(null);
  }, [open, load]);

  const buka = async (f: SavedFileInfo) => {
    const res = await nativeOpenSavedFile(f.name);
    if (!res.ok) {
      show({
        type: "info",
        autoCloseMs: 7000,
        title: "Tidak Bisa Dibuka",
        message:
          res.message ||
          "Tidak ada aplikasi penampil untuk berkas ini. Pasang penampil PDF (mis. Google Drive / Adobe Reader) lalu coba lagi.",
      });
    }
  };

  const bagikan = async (f: SavedFileInfo) => {
    const res = await nativeShareSavedFile(f.name);
    if (!res.ok && res.message !== "dibatalkan") {
      show({ type: "error", title: "Gagal Membagikan", message: res.message });
    }
  };

  const hapus = async (f: SavedFileInfo) => {
    if (confirmDelete !== f.name) {
      setConfirmDelete(f.name);
      return;
    }
    setConfirmDelete(null);
    const res = await nativeDeleteSavedFile(f.name);
    if (res.ok) {
      setFiles((prev) => prev.filter((p) => p.name !== f.name));
      show({
        type: "success",
        autoCloseMs: 3500,
        title: "Berkas Dihapus ✓",
        message: `${f.name} dihapus dari Unduhan/AGSI.`,
      });
    } else {
      show({ type: "error", title: "Gagal Menghapus", message: res.message });
    }
  };

  if (!open || !isAgsiApp()) return null;

  return createPortal(
    <AnimatePresence>
      <motion.div
        key="berkas-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[97] flex items-end justify-center bg-neutral-900/70 backdrop-blur-sm sm:items-center sm:p-4"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label="Berkas tersimpan"
      >
        <motion.div
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ type: "spring", damping: 28, stiffness: 320 }}
          className="flex max-h-[85vh] w-full flex-col rounded-t-3xl border border-orange-100 bg-white sm:max-w-md sm:rounded-3xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* ===== KEPALA ===== */}
          <div className="flex items-center justify-between border-b border-orange-100 px-4 py-3">
            <div className="flex items-center gap-2">
              <FolderOpen className="h-5 w-5 text-orange-600" />
              <div>
                <p className="text-sm font-black tracking-wide text-neutral-800">Berkas Tersimpan</p>
                <p className="text-[10px] leading-tight text-neutral-500">
                  Unduhan/AGSI — struk &amp; laporan yang pernah disimpan
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => void load()}
                disabled={loading}
                className="press-effect rounded-lg p-2 text-neutral-400 hover:bg-orange-50 hover:text-orange-600 disabled:opacity-40"
                aria-label="Muat ulang daftar berkas"
              >
                <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
              </button>
              <button
                onClick={onClose}
                className="press-effect rounded-lg p-2 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                aria-label="Tutup daftar berkas"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* ===== ISI ===== */}
          <div className="scrollbar-slim flex-1 overflow-y-auto px-4 py-3">
            {!isAgsiApp() || !nativeSavedFilesSupported() ? (
              <div className="rounded-xl bg-amber-50 px-3 py-4 text-[11px] font-semibold leading-relaxed text-amber-700">
                {pesanPerluPembaruan("Berkas Tersimpan", "1.3.48")}
              </div>
            ) : loading && files.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-neutral-400">
                <Loader2 className="h-6 w-6 animate-spin" />
                <p className="text-xs font-semibold">Memuat daftar berkas…</p>
              </div>
            ) : error ? (
              <div className="rounded-xl bg-red-50 px-3 py-4 text-[11px] font-semibold leading-relaxed text-red-700">
                {error}
                <button
                  onClick={() => void load()}
                  className="press-effect mt-2 block w-full rounded-lg bg-red-600 py-1.5 text-[11px] font-bold text-white"
                >
                  Coba Lagi
                </button>
              </div>
            ) : files.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-neutral-400">
                <FolderOpen className="h-8 w-8" />
                <p className="text-xs font-bold text-neutral-500">Belum ada berkas</p>
                <p className="max-w-[240px] text-center text-[10px] leading-relaxed">
                  Struk PDF &amp; laporan yang disimpan dari aplikasi otomatis muncul di sini —
                  bisa dibuka, dibagikan, atau dihapus kapan saja.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-neutral-100">
                {files.map((f) => (
                  <li key={f.name} className="flex items-center gap-2 py-2.5">
                    <BerkasIcon mime={f.mime} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-bold text-neutral-800">{f.name}</p>
                      <p className="text-[10px] text-neutral-400">
                        {fmtDate(f.modified)} · {fmtSize(f.size)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        onClick={() => void buka(f)}
                        title="Buka berkas"
                        className="press-effect rounded-lg p-2 text-neutral-500 hover:bg-orange-50 hover:text-orange-600"
                      >
                        <FolderOpen className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => void bagikan(f)}
                        title="Bagikan berkas (WhatsApp/email)"
                        className="press-effect rounded-lg p-2 text-neutral-500 hover:bg-orange-50 hover:text-orange-600"
                      >
                        <Share2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => void hapus(f)}
                        title={confirmDelete === f.name ? "Ketuk lagi untuk hapus!" : "Hapus berkas"}
                        className={
                          confirmDelete === f.name
                            ? "press-effect rounded-lg bg-red-600 p-2 text-white"
                            : "press-effect rounded-lg p-2 text-neutral-400 hover:bg-red-50 hover:text-red-600"
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* ===== KAKI ===== */}
          <div className="border-t border-orange-100 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
            <p className="text-center text-[10px] leading-relaxed text-neutral-400">
              Berkas juga ada di File Manager ▸ Unduhan/AGSI. Hapus di sini menghapus file
              sungguhan dari penyimpanan.
            </p>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}
