import type { Metadata } from "next";
import { ChickenBadge } from "@/components/logo/ChickenLogo";
import UnduhChooser from "@/components/UnduhChooser";

export const metadata: Metadata = {
  title: "Unduh Aplikasi AGSI — Android & iPhone",
  description:
    "Unduh aplikasi AGSI (Ayam Geprek Sambal Ijo) versi terbaru untuk Android (APK) dan iPhone (Tambahkan ke Layar Utama) — cetak struk, simpan & cetak laporan, Face ID, notifikasi pesanan.",
};

/**
 * HALAMAN UNDUH — pintu pemasangan aplikasi yang SELALU tersedia:
 *  - Android : unduh APK v{LATEST_APP_VERSION} → terpasang menimpa lama.
 *  - iPhone  : badan halaman (UnduhChooser) mendeteksi perangkat Apple dan
 *    mengganti seluruh jalur menjadi panduan "Tambahkan ke Layar Utama"
 *    (Safari) — .apk mustahil dipasang di iOS.
 *  - di dalam aplikasi (banner "Perbarui" mengarah ke /agsi-app.apk; bila
 *    unduhan in-app tak jalan, pengguna diarahkan ke halaman ini lewat Chrome)
 */
export default function UnduhPage() {
  return (
    <div className="min-h-dvh bg-gradient-to-b from-orange-50 via-white to-amber-50 px-4 py-8">
      <div className="mx-auto w-full max-w-md">
        {/* Kepala */}
        <div className="flex flex-col items-center text-center">
          <ChickenBadge size={64} />
          <h1 className="mt-3 text-xl font-black text-neutral-900">
            Unduh Aplikasi AGSI 🧾
          </h1>
          <p className="mt-1 text-[12.5px] leading-relaxed text-neutral-500">
            Ayam Geprek Sambal Ijo — Android &amp; iPhone, versi terbaru
          </p>
        </div>

        {/* Badan: jalur Android atau iPhone (deteksi di UnduhChooser) */}
        <UnduhChooser />

        <p className="mt-6 text-center text-[10px] text-neutral-400">
          AGSI — Ayam Geprek Sambal Ijo
        </p>
      </div>
    </div>
  );
}
