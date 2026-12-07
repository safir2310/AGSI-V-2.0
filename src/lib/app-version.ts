/**
 * Konstanta rilis aplikasi Android AGSI — modul POLOS (tanpa "use client")
 * agar bisa diimpor dari server component (mis. halaman /unduh) maupun client.
 * Versi terpasang & deteksi pembaruan: src/lib/app-release.ts.
 */

/** Versi APK terbaru yang tersaji di /agsi-app.apk (sinkron dgn download/)
 *  1.3.42 — unduhan struk & laporan: kartu unduhan tidak lagi dobel di
 *  Android 8–9 (satu file = satu kartu "Unduhan selesai ✓" AGSI).
 *  1.3.43 — notifikasi TETAP MASUK saat aplikasi ditutup: pemantau kembali
 *  FOREGROUND SERVICE (kartu senyap) — service biasa dibekukan Android 12+.
 *  Halaman /unduh kini punya jalur iPhone (Tambahkan ke Layar Utama).
 *  1.3.44 — kartu "AGSI aktif" DISEMBUNYIKAN di perangkat sehat FCM:
 *  pemantau tak jalan saat push FCM aktif + token ada (cek langsung saat
 *  start — kartu lenyap dalam hitungan detik); token kosong dicoba
 *  daftarkan ulang diam-diam. */
export const LATEST_APP_VERSION = "1.3.44";

/** Lokasi APK di situs — diunduh lewat DownloadManager aplikasi (v1.1.0+) */
export const APK_URL = "/agsi-app.apk";

/** Halaman panduan unduh (fallback bila unduhan in-app tidak jalan) */
export const UNDUH_PAGE_URL = "/unduh";
