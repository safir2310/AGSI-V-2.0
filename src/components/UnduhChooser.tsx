"use client";

/**
 * UnduhChooser — badan halaman /unduh dengan DETEKSI PLATFORM (v1.3.43).
 *
 *  - iPhone / iPad  → panduan pemasangan iPhone (PWA "Tambahkan ke Layar
 *    Utama" via Safari) DI ATAS, lalu bagian unduhan APK Android juga tetap
 *    ditampilkan di bawah (permintaan pemilik: "di halaman unduh juga
 *    tampilkan download untuk android") — mis. untuk dibuka/dikirim ke HP
 *    Android. File .apk sendiri tidak dapat dipasang di iPhone (Apple
 *    melarang pemasangan di luar App Store) — dijelaskan di kartu catatan.
 *  - Android / lain → jalur unduh APK seperti biasa.
 *
 * Deteksi sinkron setelah mount (SSR default = Android, tanpa hydration
 * mismatch): iPhone/iPod dari user agent; iPad sejak iPadOS 13 menyamar
 * sebagai Mac di UA → dideteksi lewat Mac + layar sentuh.
 */

import { useEffect, useState } from "react";
import { Apple, Download, MonitorSmartphone, ShieldCheck, Smartphone, TriangleAlert } from "lucide-react";
import { LATEST_APP_VERSION } from "@/lib/app-version";

function detectApple(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/iPhone|iPod/i.test(ua)) return true;
  if (/iPad/i.test(ua)) return true;
  // iPad modern menyamar "Macintosh" — bedakan lewat layar sentuh
  return (
    /Macintosh/i.test(ua) &&
    typeof navigator.maxTouchPoints === "number" &&
    navigator.maxTouchPoints > 1
  );
}

export default function UnduhChooser() {
  const [apple, setApple] = useState<boolean | null>(null);
  useEffect(() => setApple(detectApple()), []);

  // SSR & Android: jalur APK (default). iPhone: panduan iPhone + APK Android.
  const isApple = apple === true;

  // ===== Bagian unduhan APK Android (tampil di Android DAN di iPhone) =====
  const androidSection = (
    <>
      {/* Tombol unduh utama (Android) */}
      <a
        href="/agsi-app.apk"
        className="press-effect mt-6 flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-orange-600 to-amber-500 text-base font-black text-white shadow-lg shadow-orange-500/30 transition hover:from-orange-700 hover:to-amber-600"
      >
        <Download className="h-5 w-5" />
        Unduh AGSI v{LATEST_APP_VERSION} (± 6 MB)
      </a>
      <p className="mt-2 text-center text-[11px] text-neutral-400">
        Jika tombol tidak merespons, tekan-lama tombol di atas →{" "}
        <b>Salin alamat tautan</b> → tempel di Chrome.
      </p>

      {/* Langkah pemasangan */}
      <div className="mt-6 rounded-2xl border border-orange-100 bg-white p-4 shadow-sm">
        <p className="flex items-center gap-2 text-sm font-black text-neutral-800">
          <Smartphone className="h-4 w-4 text-orange-600" /> Cara Memasang
        </p>
        <ol className="mt-2.5 list-decimal space-y-1.5 pl-5 text-[12px] leading-relaxed text-neutral-600">
          <li>
            Ketuk tombol <b>Unduh</b> di atas — file masuk folder{" "}
            <b>Unduhan</b>.
          </li>
          <li>
            Buka notifikasi unduhan selesai (atau aplikasi <b>File</b> →
            Unduhan).
          </li>
          <li>
            Ketuk file APK → bila diminta, izinkan{" "}
            <b>Instal dari sumber ini</b>.
          </li>
          <li>
            Selesai — aplikasi terpasang menimpa versi lama secara langsung.
          </li>
        </ol>
      </div>

      {/* Catatan aman */}
      <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3.5">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        <p className="text-[11.5px] leading-relaxed text-emerald-800">
          <b>Aman &amp; tanpa kehilangan data:</b> APK resmi ditandatangani kunci
          yang sama dengan versi lama — pasang langsung tanpa uninstall, akun,
          keranjang, dan sesi login tetap tersimpan.
        </p>
      </div>

      {/* Catatan versi lama */}
      <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p className="text-[11.5px] leading-relaxed text-amber-800">
          <b>Apa yang baru di v{LATEST_APP_VERSION}?</b> KARTU "AGSI AKTIF"
          DISEMBUNYIKAN — di perangkat dengan push FCM aktif, kartu layanan
          lenyap TOTAL: pemantau polling tidak jalan lagi (dicek langsung saat
          aplikasi dibuka) karena notifikasi tetap masuk lewat push FCM walau
          aplikasi ditutup; hanya perangkat tanpa push internet yang menyimpan
          kartu senyap di dasar baki (tanpa suara) sebagai penyelamat
          notifikasi — dan token yang lama gagal daftar kini dicoba ulang
          otomatis. Sebelumnya (1.3.43): notifikasi tetap hidup saat aplikasi
          ditutup via foreground service; (1.3.42): satu file = satu kartu
          unduhan struk/laporan; (1.3.41): notifikasi langsung di status bar
          saat aplikasi terbuka, tanpa popup dobel; Face ID / sidik jari;
          cetak struk otomatis.
        </p>
      </div>
    </>
  );

  if (isApple) {
    return (
      <>
        {/* Jalur iPhone: PWA "Tambahkan ke Layar Utama" */}
        <div className="mt-6 rounded-2xl border border-orange-200 bg-white p-4 shadow-sm">
          <p className="flex items-center gap-2 text-sm font-black text-neutral-800">
            <Apple className="h-4 w-4 text-orange-600" /> Pasang AGSI di iPhone
          </p>
          <ol className="mt-2.5 list-decimal space-y-1.5 pl-5 text-[12px] leading-relaxed text-neutral-600">
            <li>
              Buka <b>agsi.web.id</b> di <b>Safari</b> — wajib Safari, aplikasi
              web hanya bisa dipasang lewat Safari.
            </li>
            <li>
              Ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas ▲) di bar
              bawah Safari.
            </li>
            <li>
              Gulir ke bawah, pilih <b>"Tambahkan ke Layar Utama"</b>.
            </li>
            <li>
              Ketuk <b>Tambah</b> — ikon AGSI muncul di layar utama, terbuka
              layar penuh tanpa bar Safari: <b>terpasang seperti aplikasi</b>.
            </li>
          </ol>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <p className="text-[11.5px] leading-relaxed text-emerald-800">
            <b>Notifikasi di iPhone:</b> setelah terpasang, buka AGSI → Profil →
            Pengaturan Notifikasi → <b>izinkan notifikasi</b> (iOS 16.4+).
            Pesanan baru, status &amp; chat CS tetap masuk walau layar mati.
          </p>
        </div>

        <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="text-[11.5px] leading-relaxed text-amber-800">
            <b>Kenapa bukan unduhan langsung?</b> Apple melarang pemasangan
            otomatis aplikasi dari web di luar App Store — cara resmi
            satu-satunya adalah "Tambahkan ke Layar Utama" di atas (4 ketukan,
            sekali saja). File <b>.apk</b> di bagian bawah hanya untuk{" "}
            <b>HP Android</b> — tidak dapat dipasang di iPhone.
          </p>
        </div>

        {/* Pembatas: bagian unduhan APK Android (v1.3.43 — juga tampil di
            iPhone, mis. untuk dikirim/diunduh lewat HP Android) */}
        <div className="mt-7 flex items-center gap-3" aria-hidden="true">
          <span className="h-px flex-1 bg-orange-200" />
          <span className="text-[11px] font-black tracking-wide text-neutral-500">
            UNDUH UNTUK ANDROID
          </span>
          <span className="h-px flex-1 bg-orange-200" />
        </div>
        <div className="mt-1">{androidSection}</div>
      </>
    );
  }

  return (
    <>
      {androidSection}

      {/* Punya iPhone juga? */}
      <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-[11px] text-neutral-400">
        <MonitorSmartphone className="h-3.5 w-3.5" />
        Buka halaman ini di iPhone untuk panduan pemasangan versi iPhone.
      </p>
    </>
  );
}
