"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, Loader2, Phone, Save, X } from "lucide-react";
import { ChickenBadge } from "@/components/logo/ChickenLogo";
import { apiFetch } from "@/lib/api";
import { useNoticeStore } from "@/lib/store";
import type { AppUser } from "@/lib/types";

type PhoneUpdatePopupProps = {
  user: AppUser;
  /** "welcome" = sambutan pasca kebijakan disetujui; "checkout" = dibuka gerbang transaksi */
  alasan: "welcome" | "checkout";
  /** dipanggil setelah nomor tersimpan (sinkron user di AppShell) */
  onSaved: (u: AppUser) => void;
  /** dipanggil saat pengguna memilih "Nanti" */
  onClose: () => void;
};

/** Normalisasi nomor HP Indonesia → 08xxxxxxxxx (9–13 digit) utk penyimpanan.
 *  Menerima 62…, +62…, 8…, dan pemisah umum (spasi, strip, titik). */
export function normalisasiNoHp(raw: string): string | null {
  let d = raw.replace(/[^0-9]/g, "");
  if (d.startsWith("62")) d = "0" + d.slice(2);
  else if (d.startsWith("8")) d = "0" + d;
  if (!/^08\d{7,11}$/.test(d)) return null;
  return d;
}

/**
 * POPUP WAJIB NOMOR HP (v1.3.51 — permintaan pemilik).
 *
 * Muncul OTOMATIS setelah login Google berhasil DAN persetujuan Syarat &
 * Kebijakan selesai (AppShell), untuk akun yang belum punya nomor HP.
 * Bertransaksi (checkout di POS) terkunci sampai nomor diisi — gerbang di
 * PosView membuka popup ini lagi dengan strip peringatan.
 *
 * - "Simpan & Lanjutkan" → PUT /api/auth/me (name tetap, phone dinormalisasi
 *   ke format 08…).
 * - "Nanti" → popup ditutup; aplikasi bisa dijelajahi, tapi transaksi tetap
 *   terkunci dan popup muncul lagi di kali berikutnya.
 */
export function PhoneUpdatePopup({ user, alasan, onSaved, onClose }: PhoneUpdatePopupProps) {
  const prefersReduced = useReducedMotion();
  const showNotice = useNoticeStore((s) => s.show);

  const [hp, setHp] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dinormalisasi = normalisasiNoHp(hp);
  const firstName = (user.name || "Pengguna").split(" ")[0];

  const simpan = async () => {
    if (saving) return;
    if (!dinormalisasi) {
      setError("Nomor HP tidak valid. Gunakan format 08xxxxxxxxxx (9–13 digit).");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch("/api/auth/me", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: user.name, phone: dinormalisasi }),
      });
      const data = await res.json();
      if (!res.ok || !data.user) {
        setError(data.error ?? "Gagal menyimpan nomor HP. Coba lagi.");
        return;
      }
      showNotice({
        type: "success",
        autoCloseMs: 3600,
        title: "Nomor HP Tersimpan ✓",
        message: "Terima kasih! Sekarang kamu bisa bertransaksi di AGSI.",
      });
      onSaved(data.user as AppUser);
    } catch {
      setError("Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      key="phone-popup-overlay"
      initial={prefersReduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-neutral-900/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Lengkapi nomor HP"
    >
      <motion.div
        initial={prefersReduced ? false : { scale: 0.9, y: 30, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 26 }}
        className="w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-orange-200"
      >
        {/* ===== KEPALA ===== */}
        <header className="relative overflow-hidden bg-gradient-to-r from-orange-700 via-orange-600 to-orange-500 px-5 py-4 text-white">
          <div className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-white/10 blur-2xl" />
          <div className="relative z-10 flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/95 shadow-md">
              <ChickenBadge size={34} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-black leading-tight">Lengkapi Nomor HP</p>
              <p className="truncate text-[11px] font-semibold text-orange-100">
                Hai {firstName} — satu langkah sebelum bertransaksi
              </p>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/30">
              <Phone className="h-4.5 w-4.5" />
            </span>
          </div>
        </header>

        {/* ===== ISI ===== */}
        <div className="px-5 py-4">
          {alasan === "checkout" && (
            <div className="mb-3 flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 ring-1 ring-red-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
              <p className="text-[11px] font-semibold leading-relaxed text-red-600">
                Nomor HP wajib diisi sebelum bertransaksi — transaksi terkunci sampai nomormu tersimpan.
              </p>
            </div>
          )}
          <p className="text-[11px] font-medium leading-relaxed text-neutral-500">
            Nomor HP dipakai untuk konfirmasi pesanan, kurir menghubungi saat antar, dan notifikasi
            penting akunmu. Data hanya dipakai untuk layanan AGSI.
          </p>

          <div className="mt-3">
            <label htmlFor="hp-popup" className="text-[11px] font-black uppercase tracking-widest text-neutral-400">
              Nomor HP
            </label>
            <div className="mt-1.5 flex items-center gap-2 rounded-2xl border border-neutral-200 px-3.5 py-3 transition focus-within:border-orange-400 focus-within:ring-2 focus-within:ring-orange-100">
              <Phone className="h-4.5 w-4.5 shrink-0 text-neutral-300" />
              <input
                id="hp-popup"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="08xxxxxxxxxx"
                value={hp}
                onChange={(e) => {
                  setHp(e.target.value);
                  setError(null);
                }}
                disabled={saving}
                className="min-w-0 flex-1 bg-transparent text-[15px] font-bold tracking-wide text-neutral-900 outline-none placeholder:font-medium placeholder:text-neutral-300"
              />
            </div>
            <p className="mt-1.5 text-[10px] font-semibold text-neutral-400">
              {hp.trim() === ""
                ? "Format 08… / 628… / +62… — otomatis dirapikan."
                : dinormalisasi
                  ? `Tersimpan sebagai: ${dinormalisasi}`
                  : "Nomor belum valid — gunakan 9–13 digit setelah 08."}
            </p>
          </div>

          {error && (
            <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-600 ring-1 ring-red-100">
              {error}
            </p>
          )}
        </div>

        {/* ===== KAKI: AKSI ===== */}
        <footer className="border-t border-orange-100 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <div className="flex gap-2">
            <button
              onClick={onClose}
              disabled={saving}
              className="press-effect flex items-center justify-center gap-1.5 rounded-2xl border border-neutral-200 px-4 py-3 text-xs font-bold text-neutral-500 transition hover:bg-neutral-50 disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" />
              Nanti
            </button>
            <button
              onClick={() => void simpan()}
              disabled={saving || !dinormalisasi}
              className="press-effect flex flex-1 items-center justify-center gap-2 rounded-2xl bg-orange-600 py-3 text-sm font-black text-white shadow-lg shadow-orange-600/30 transition hover:bg-orange-700 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? "Menyimpan…" : "Simpan & Lanjutkan"}
            </button>
          </div>
        </footer>
      </motion.div>
    </motion.div>
  );
}
