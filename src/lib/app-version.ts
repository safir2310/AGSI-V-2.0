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
 *  daftarkan ulang diam-diam.
 *  1.3.45 — NOTIFIKASI GAYA WHATSAPP: registrasi push diulang otomatis tiap
 *  60 dtk (maks 10x) + pemantau mengulang token kosong tiap ±4 menit dan
 *  langsung berhenti begitu token muncul — perangkat yang dulu gagal daftar
 *  pulih sendiri; notifikasi tetap masuk via push FCM walau app ditutup.
 *  1.3.46 — TOTAL SENYAP: pemantau FGS dipensiunkan (tidak pernah start, app
 *  dibuka maupun boot) → kartu apa pun tak pernah ada; notifikasi latar
 *  belakang murni push FCM. Dialog izin notifikasi hanya di buka PERTAMA;
 *  popup pengingat/lompatan setelan saat izin ditolak dihapus.
 *  1.3.47 — PERBAIKAN CETAK LAPORAN ("Dialog Cetak Gagal / Koneksi aplikasi
 *  terputus"): file besar kini dikirim BERKEPING ke aplikasi (batas WebView
 *  ±1 MB tak pernah tersentuh) dan tetap AUTO-SAVE ke Unduhan/AGSI tanpa
 *  dialog; poster PNG dulu ter-encode ganda (rusak) — kini benar.
 *  1.3.48 — BERKAS TERSIMPAN di aplikasi ("buat cetak struk laporan juga
 *  dapat di download dari aplikasi"): sheet daftar berkas Unduhan/AGSI —
 *  struk & laporan yang pernah disimpan bisa dibuka, dibagikan, dihapus
 *  LAGI dari dalam aplikasi (bridge fileList/openSavedFile/shareSavedFile/
 *  deleteSavedFile). Laporan kini PDF A4 ASLI (laporan-pdf.ts) + cetak via
 *  FILE PDF (dialog sistem) + feedback jelas saat dialog cetak gagal.
 *  1.3.49 — MASUK GOOGLE OTOMATIS KEMBALI KE APLIKASI: setelah disetujui di
 *  Chrome, WebView menunggu lewat /auth/google/menunggu (polling serah-
 *  terima sesi) dan aplikasi langsung masuk sendiri — tanpa ketukan di
 *  Chrome. Sekaligus perbaikan redirect_uri (selalu domain terdaftar).
 *  1.3.50 — SETUJU DI CHROME → LANGSUNG PULANG KE APLIKASI: halaman selesai
 *  menembak deep link agsi://google-selesai membawa token sesi (dipasang
 *  sebagai cookie + token Bearer di WebView); Chrome tak lagi menjadi tempat
 *  sesi berjalan.
 *  1.3.51 — DOMAIN PRODUKSI BARU: URL internal (QR unduh, webhook DOKU,
 *  fallback origin OAuth, WEB_APP_URL APK) pindah ke https://agsi-v-3-0.vercel.app
 *  karena alias lama agsi-v-2-0.vercel.app mati (HTTP 402 Payment required).
 *  APK dibangun ulang agar perangkat terpasang kembali bisa dipakai. */
export const LATEST_APP_VERSION = "1.3.51";

/** Lokasi APK di situs — diunduh lewat DownloadManager aplikasi (v1.1.0+) */
export const APK_URL = "/agsi-app.apk";

/** Halaman panduan unduh (fallback bila unduhan in-app tidak jalan) */
export const UNDUH_PAGE_URL = "/unduh";
