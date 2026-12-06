"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  BellOff,
  BellRing,
  Check,
  Loader2,
  Play,
  Volume2,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useNoticeStore } from "@/lib/store";
import {
  batteryUnrestricted,
  currentNotificationSound,
  disableWebPush,
  enableWebPush,
  fetchPushConfig,
  notificationSoundCatalog,
  openAutostartSettings,
  previewNotificationSound,
  readPushStatus,
  registerNativeTokenIfPresent,
  requestBatteryUnrestriction,
  setNotificationSound,
  type NotificationSound,
  type PushConfig,
  type PushStatus,
} from "@/lib/push-client";
import type { AppUser } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Sheet "Notifikasi Push" — halaman Profil, SEMUA role.
 *
 * Mengelola push FCM per perangkat:
 *  - WEB  : tombol Aktifkan (izin → token FCM → daftar server) / Nonaktifkan.
 *  - NATIVE (aplikasi Android android/…) : status otomatis dari jembatan
 *    AgsiNative — token didaftarkan aplikasi, tidak butuh aksi di sini.
 *  - Notifikasi uji DIHAPUS dari UI (v1.3.8 — kontrol notifikasi senyap:
 *    endpoint /api/push/send juga 403 di production).
 *
 * Bila server belum dikonfigurasi (.env FIREBASE_* kosong) tampil kartu
 * kuning berisi petunjuk singkat — bukan error yang bikin bingung.
 */

type SheetState = {
  config: PushConfig | null;
  status: PushStatus | null;
  loading: boolean;
  busy: "enable" | "disable" | null;
  error: string | null;
};

export function PushSettingsSheet({ open, onClose }: { open: boolean; onClose: () => void; user: AppUser }) {
  const prefersReduced = useReducedMotion();
  const showNotice = useNoticeStore((s) => s.show);
  const [st, setSt] = useState<SheetState>({
    config: null,
    status: null,
    loading: false,
    busy: null,
    error: null,
  });

  const refresh = useCallback(async () => {
    setSt((s) => ({ ...s, loading: true, error: null }));
    try {
      const [config, status] = await Promise.all([
        fetchPushConfig().catch(() => null),
        readPushStatus(),
      ]);
      setSt((s) => ({ ...s, config, status, loading: false }));
    } catch {
      setSt((s) => ({ ...s, loading: false, error: "Tidak dapat menghubungi server." }));
    }
  }, []);

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  /** v1.3.12 — izin berjalan di latar belakang (hanya aplikasi native):
   *  true = diizinkan, false = belum, null = tak terdeteksi / bukan native. */
  const [bgOk, setBgOk] = useState<boolean | null>(null);
  useEffect(() => {
    if (open && st.status?.native) setBgOk(batteryUnrestricted());
    else setBgOk(null);
  }, [open, st.status?.native]);

  /** v1.3.21 — ikatan token perangkat NATIVE ke akun/role server (ditulis
   *  PushBridge; di sini bisa diperiksa & diikat ulang sendiri bila lepas —
   *  ikatan anonim = push pesanan staf tidak pernah sampai ke perangkat ini). */
  const [binding, setBinding] = useState<{ ok: boolean; role: string | null } | null>(null);
  const [rebinding, setRebinding] = useState(false);
  const readBinding = useCallback(() => {
    try {
      const raw = localStorage.getItem("agsi_push_binding");
      setBinding(raw ? (JSON.parse(raw) as { ok: boolean; role: string | null }) : null);
    } catch {
      setBinding(null);
    }
  }, []);
  useEffect(() => {
    if (open && st.status?.native) {
      readBinding();
      window.addEventListener("agsi-push-binding", readBinding);
      return () => window.removeEventListener("agsi-push-binding", readBinding);
    }
    setBinding(null);
  }, [open, st.status?.native, readBinding]);

  const rebind = useCallback(async () => {
    setRebinding(true);
    try {
      const r = await registerNativeTokenIfPresent();
      if (r.ok) {
        try {
          localStorage.setItem(
            "agsi_push_binding",
            JSON.stringify({ ok: r.ok, role: r.role, at: Date.now() }),
          );
        } catch {
          /* penyimpanan diblokir — abaikan */
        }
        showNotice({
          type: r.role ? "success" : "info",
          autoCloseMs: 5200,
          title: r.role ? `Perangkat terikat role ${r.role} ✓` : "Perangkat terdaftar (anonim)",
          message: r.role
            ? "Push pesanan & chat sesuai role kini diarahkan ke perangkat ini."
            : "Masuk sebagai staf (admin/owner/kasir) agar push pesanan diarahkan ke perangkat ini.",
        });
      } else {
        const pesan: Record<string, { title: string; message: string }> = {
          "no-bridge": {
            title: "Bukan di aplikasi Android",
            message: "Buka dari aplikasi AGSI Android (bukan browser), lalu coba lagi.",
          },
          "dead-bridge": {
            title: "Jembatan native tidak merespons",
            message: "Tutup dan buka ulang aplikasi AGSI, lalu coba lagi.",
          },
          "no-firebase": {
            title: "Aplikasi belum berisi Firebase",
            message:
              "APK ini dibangun tanpa kredensial Firebase — perbarui aplikasi ke versi 1.3.38+ dari menu Unduh, lalu coba lagi.",
          },
          "no-token": {
            title: "Token FCM belum siap",
            message:
              "Biasanya siap ±30 detik setelah aplikasi dibuka. Tunggu sebentar lalu coba lagi.",
          },
        };
        const p = pesan[r.reason] ?? { title: "Gagal mengikat", message: "Coba lagi beberapa saat." };
        showNotice({ type: "error", autoCloseMs: 6000, title: p.title, message: p.message });
      }
      readBinding();
    } finally {
      setRebinding(false);
    }
  }, [readBinding, showNotice]);

  // v1.3.39 — AKTIF OTOMATIS: bila sheet dibuka di aplikasi Android dan
  // ikatan belum ada/lepas, ikat ulang SEKALI otomatis (idempoten — server
  // upsert token) supaya pengguna tak pernah perlu menekan tombol ikat.
  // Sekali per sesi buka-sheet (autoBoundRef) agar tidak berputar saat
  // perangkat memang anonim / token belum siap.
  // PENTING: efek ini HARUS di bawah deklarasi `rebind` — dependency array
  // membaca `rebind` pada setiap render; bila efek ditulis di atas
  // `const rebind = useCallback(...)`, membaca const sebelum inisialisasi
  // melempar "ReferenceError: Cannot access 'rebind' before initialization"
  // saat sheet ter-mount → seluruh halaman Profil gagal dirender
  // (bug nyata era 1.3.39–1.3.40, ditangkap error boundary 1.3.41).
  const autoBoundRef = useRef(false);
  useEffect(() => {
    if (!open) {
      autoBoundRef.current = false;
      return;
    }
    if (!st.status?.native || rebinding || autoBoundRef.current) return;
    autoBoundRef.current = true;
    if (binding?.ok) return; // sudah terikat — tidak ada yang perlu dilakukan
    void rebind();
  }, [open, st.status?.native, binding?.ok, rebinding, rebind]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // ===== v1.3.30 — SUARA NOTIFIKASI (permintaan pemilik): pilihan suara
  // per perangkat dari Profil. Hanya aplikasi Android 1.3.30+ (bridge punya
  // katalog); APK lama → kartu petunjuk pembaruan. Pilihan tersimpan di
  // perangkat (SharedPreferences) dan langsung berlaku untuk notifikasi
  // berikutnya — walau aplikasi ditutup / layar terkunci.
  const [soundCatalog, setSoundCatalog] = useState<NotificationSound[] | null>(null);
  const [sound, setSound] = useState<string | null>(null);
  const soundAvailable = soundCatalog !== null;
  useEffect(() => {
    if (open && st.status?.native) {
      const cat = notificationSoundCatalog();
      setSoundCatalog(cat);
      setSound(currentNotificationSound());
    } else {
      setSoundCatalog(null);
      setSound(null);
    }
  }, [open, st.status?.native]);

  const pickSound = useCallback(
    (key: string) => {
      if (setNotificationSound(key)) {
        setSound(key);
        showNotice({
          type: "success",
          autoCloseMs: 2600,
          title: "Suara notifikasi diperbarui ✓",
          message: "Pesanan & chat berikutnya akan berbunyi dengan suara yang baru dipilih.",
        });
      }
    },
    [showNotice],
  );

  const previewSound = useCallback((key: string) => {
    previewNotificationSound(key);
  }, []);

  const enable = useCallback(async () => {
    if (!st.config) return;
    setSt((s) => ({ ...s, busy: "enable", error: null }));
    try {
      await enableWebPush(st.config);
      showNotice({
        type: "success",
        autoCloseMs: 4200,
        title: "Notifikasi Aktif ✓",
        message: "Perangkat ini sudah terdaftar. Update pesanan & chat akan muncul sebagai banner heads-up.",
      });
      await refresh();
    } catch (err) {
      setSt((s) => ({
        ...s,
        error: err instanceof Error ? err.message : "Gagal mengaktifkan notifikasi.",
      }));
    } finally {
      setSt((s) => ({ ...s, busy: null }));
    }
  }, [st.config, refresh, showNotice]);

  /** v1.3.12 — tombol "Izinkan Baterai": buka dialog sistem "izinkan AGSI
   *  mengabaikan optimasi baterai" TANPA jeda (permintaan otomatis aplikasi
   *  berjeda 3 hari), lalu periksa ulang statusnya. */
  const allowBatteryExemption = useCallback(() => {
    requestBatteryUnrestriction();
    setTimeout(() => setBgOk(batteryUnrestricted()), 2_000);
    setTimeout(() => setBgOk(batteryUnrestricted()), 5_000);
  }, []);

  /** Tombol "Autostart": layar pabrikan (Xiaomi MIUI, OPPO/realme, vivo,
   *  Huawei/Honor) — tanpa izin autostart, sistem mematikan layanan
   *  notifikasi AGSI saat aplikasi ditutup. */
  const openAutostartScreen = useCallback(() => {
    openAutostartSettings();
  }, []);

  const disable = useCallback(async () => {
    if (!st.config) return;
    setSt((s) => ({ ...s, busy: "disable", error: null }));
    try {
      await disableWebPush(st.config);
      await refresh();
    } catch {
      setSt((s) => ({ ...s, error: "Gagal menonaktifkan notifikasi." }));
    } finally {
      setSt((s) => ({ ...s, busy: null }));
    }
  }, [st.config, refresh]);

  // ===== Turunan status tampilan =====
  const status = st.status;
  const webActive = !!status?.webToken && status.permission === "granted";
  const blocked = status?.permission === "denied" && !status?.webToken;
  const serverOk = st.config?.configured ?? false;
  const canEnableWeb = serverOk && !status?.native && status?.supported && !webActive;

  // Portal ke <body> agar modal tidak terjebak stacking context `main` (z-10)
  // — selalu tampil DI ATAS navigasi bawah liquid glass (z-50) & header (z-40).
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="push-sheet-overlay"
          initial={prefersReduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0 }}
          className="fixed inset-0 z-[95] flex items-end justify-center bg-neutral-900/70 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pengaturan Notifikasi Push"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={prefersReduced ? false : { y: 48, scale: 0.97 }}
            animate={{ y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { y: 48, opacity: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            className="flex max-h-[94dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
          >
            {/* ===== KEPALA ===== */}
            <header className="relative shrink-0 bg-gradient-to-r from-orange-700 via-orange-600 to-orange-500 px-5 py-4 text-white">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/30">
                  <BellRing className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-black tracking-wide">Notifikasi Push</p>
                  <p className="truncate text-[11px] font-semibold text-orange-100">
                    Heads-up FCM • pesanan & chat langsung ke HP
                  </p>
                </div>
                <button
                  onClick={onClose}
                  aria-label="Tutup"
                  className="press-effect flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/30"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
            </header>

            {/* ===== ISI ===== */}
            <div className="scrollbar-slim min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-4">
              {st.loading && !status ? (
                <div className="flex items-center justify-center gap-2 py-10 text-sm font-bold text-neutral-400">
                  <Loader2 className="h-4 w-4 animate-spin" /> Memuat status…
                </div>
              ) : (
                <>
                  {/* Kartu "Status Perangkat" DIHAPUS (permintaan pemilik):
                      daftar teknis token/izin/server tidak lagi ditampilkan.
                      Tombol pemulihan (baterai/autostart/ikat-ulang) pindah ke
                      kartu petunjuk di bawah — hanya muncul saat dibutuhkan. */}

                  {/* Petunjuk aplikasi native */}
                  {status?.native && (
                    <div className="mb-4 rounded-2xl border border-green-200 bg-green-50/70 p-4 text-[11px] leading-relaxed text-green-800">
                      Kamu memakai <b>aplikasi Android native AGSI</b>. Notifikasi pesanan &amp; chat dikirim
                      langsung oleh Firebase Cloud Messaging — muncul di layar <b>walau aplikasi ditutup</b>.
                      Pastikan izin notifikasi Android diizinkan &amp; hemat baterai dimatikan agar banner
                      muncul segera.
                      {/* Pemulihan (pindahan dari kartu status yang dihapus):
                          tombol hanya tampil bila ada yang perlu dibereskan —
                          baterai belum dikecualikan atau ikatan akun belum ada */}
                      {(bgOk !== true || !binding?.ok || !binding?.role) && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {bgOk !== true && (
                            <>
                              <button
                                onClick={allowBatteryExemption}
                                className="press-effect rounded-xl bg-orange-600 px-3 py-1.5 text-[10.5px] font-black text-white hover:bg-orange-700"
                              >
                                Izinkan Baterai
                              </button>
                              <button
                                onClick={openAutostartScreen}
                                className="press-effect rounded-xl border border-green-300 bg-white px-3 py-1.5 text-[10.5px] font-black text-green-800 hover:bg-green-50"
                              >
                                Autostart (Xiaomi dll.)
                              </button>
                            </>
                          )}
                          {(!binding?.ok || !binding?.role) && (
                            <button
                              onClick={() => void rebind()}
                              disabled={rebinding}
                              className="press-effect flex items-center gap-1.5 rounded-xl border border-green-300 bg-white px-3 py-1.5 text-[10.5px] font-black text-green-800 hover:bg-green-50 disabled:opacity-60"
                            >
                              {rebinding && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                              Ikat Ulang Perangkat
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* v1.3.30 — Suara Notifikasi (permintaan pemilik): pilihan
                      suara + pratinjau, tersimpan per perangkat (APK 1.3.30+) */}
                  {status?.native &&
                    (soundAvailable ? (
                      <div className="mb-4 rounded-2xl border border-neutral-200 bg-white p-4">
                        <div className="mb-1 flex items-center gap-2">
                          <Volume2 className="h-4 w-4 text-orange-600" />
                          <p className="text-[12px] font-black text-neutral-800">Suara Notifikasi</p>
                        </div>
                        <p className="mb-3 text-[10px] leading-relaxed text-neutral-500">
                          Berlaku untuk pesanan, pembayaran &amp; chat — walau aplikasi tertutup dan layar
                          terkunci. Tekan ▶ untuk mendengar pratinjaunya.
                        </p>
                        <div className="space-y-1.5">
                          {(soundCatalog ?? []).map((s) => {
                            const active = sound === s.key;
                            return (
                              <div
                                key={s.key}
                                className={cn(
                                  "flex items-center gap-2 rounded-xl px-2.5 py-2 transition",
                                  active ? "bg-orange-50 ring-1 ring-orange-200" : "bg-neutral-50"
                                )}
                              >
                                <button
                                  onClick={() => pickSound(s.key)}
                                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                                  aria-pressed={active}
                                >
                                  <span
                                    className={cn(
                                      "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border",
                                      active ? "border-orange-600 bg-orange-600" : "border-neutral-300 bg-white"
                                    )}
                                  >
                                    {active && <Check className="h-2.5 w-2.5 text-white" />}
                                  </span>
                                  <span
                                    className={cn(
                                      "truncate text-[11px] font-bold",
                                      active ? "text-orange-700" : "text-neutral-700"
                                    )}
                                  >
                                    {s.label}
                                  </span>
                                </button>
                                <button
                                  onClick={() => previewSound(s.key)}
                                  aria-label={`Pratinjau ${s.label}`}
                                  className="press-effect flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-orange-600/10 text-orange-600 hover:bg-orange-600/20"
                                >
                                  <Play className="h-3 w-3" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-3 text-[10.5px] leading-relaxed text-amber-800">
                        Pemilih <b>Suara Notifikasi</b> tersedia di aplikasi AGSI 1.3.30+ — perbarui aplikasi
                        dari menu Unduh untuk mengganti suara pesanan masuk.
                      </div>
                    ))}

                  {/* Peringatan server belum siap */}
                  {!serverOk && !status?.native && (
                    <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-[11px] leading-relaxed text-amber-800">
                      <b>Push belum aktif di server.</b> Minta admin mengisi kredensial Firebase di berkas{" "}
                      <code className="rounded bg-amber-100 px-1">.env</code> (panduan lengkap:{" "}
                      <code className="rounded bg-amber-100 px-1">PUSH_SETUP.md</code>), lalu restart server. Semua
                      perangkat otomatis berfungsi setelah itu.
                    </div>
                  )}

                  {st.error && (
                    <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-[11px] font-semibold leading-relaxed text-red-600 ring-1 ring-red-100">
                      {st.error}
                    </p>
                  )}
                </>
              )}
            </div>

            {/* ===== KAKI: AKSI ===== */}
            <footer className="shrink-0 space-y-2 border-t border-orange-100 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
              {!status?.native && (
                canEnableWeb ? (
                  <button
                    onClick={() => void enable()}
                    disabled={st.busy !== null}
                    className="press-effect flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 py-3.5 text-sm font-black text-white shadow-lg shadow-orange-600/30 transition hover:bg-orange-700 disabled:opacity-60"
                  >
                    {st.busy === "enable" ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
                    {st.busy === "enable" ? "Mengaktifkan…" : "Aktifkan Notifikasi"}
                  </button>
                ) : webActive ? (
                  <button
                    onClick={() => void disable()}
                    disabled={st.busy !== null}
                    className="press-effect flex w-full items-center justify-center gap-2 rounded-2xl border border-red-100 bg-red-50 py-3.5 text-sm font-black text-red-600 transition hover:bg-red-100 disabled:opacity-60"
                  >
                    {st.busy === "disable" ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellOff className="h-4 w-4" />}
                    Nonaktifkan Notifikasi di Perangkat Ini
                  </button>
                ) : (
                  <button
                    disabled
                    className="flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-2xl bg-neutral-200 py-3.5 text-sm font-black text-neutral-500"
                  >
                    <BellOff className="h-4 w-4" />
                    {blocked ? "Izin Diblokir — Ubah dari Pengaturan Browser" : "Aktifkan Tidak Tersedia"}
                  </button>
                )
              )}
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
