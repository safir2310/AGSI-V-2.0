"use client";

/**
 * Helper client untuk SIMPAN FILE & CETAK di dalam aplikasi Android AGSI.
 *
 * Latar belakang: WebView Android TIDAK mendukung dua hal yang dipakai
 * halaman admin untuk struk & laporan:
 *  1. Unduhan `blob:` (`<a download href="blob:…">`) — DownloadManager gagal,
 *     lalu fallback membuka tautan memunculkan toast "Tidak ada aplikasi yang
 *     bisa membuka tautan ini".
 *  2. `window.print()` — diabaikan begitu saja (tidak ada dialog cetak).
 *
 * Solusinya: jembatan native `window.AgsiNative` menyediakan
 *  - saveFile(cbId, base64, fileName, mimeType) → file ditulis ke folder
 *    Unduhan (MediaStore / dialog "Simpan ke") dan Android menampilkan toast.
 *  - printPage(cbId, title) → dialog cetak sistem (PrintManager) di atas
 *    halaman web yang sedang tampil (aturan @media print tetap berlaku,
 *    jadi hanya struk yang tercetak).
 *
 * Kontrak dengan app/src/main/java/com/agsi/app/AgsiNativeBridge.kt (v1.2.5+).
 * Di browser biasa semua fungsi ini tidak aktif — komponen jatuh ke jalur
 * unduhan/print browser seperti biasa.
 */

type NativeFileBridge = {
  saveFile?: (cbId: string, base64: string, fileName: string, mimeType: string) => boolean;
  shareFile?: (cbId: string, base64: string, fileName: string, mimeType: string) => boolean;
  printPage?: (cbId: string, title: string) => boolean;
  /** v1.3.28 — cetak FILE PDF via printer sistem (PdfPrintAdapter) */
  printPdf?: (cbId: string, base64: string, fileName: string) => boolean;
  /** v1.3.47 — simpan dokumen besar BERKEPING (anti TransactionTooLarge) */
  saveDocStart?: (cbId: string, fileName: string, mimeType: string) => boolean;
  saveDocChunk?: (cbId: string, chunkB64: string) => boolean;
  saveDocCommit?: (cbId: string) => boolean;
  saveDocAbort?: (cbId: string) => boolean;
  /** v1.3.48 — BERKAS TERSIMPAN: daftar/buka/bagikan/hapus Unduhan/AGSI */
  fileList?: (cbId: string) => boolean;
  openSavedFile?: (cbId: string, fileName: string) => boolean;
  shareSavedFile?: (cbId: string, fileName: string) => boolean;
  deleteSavedFile?: (cbId: string, fileName: string) => boolean;
};

type NativeResult = { ok: boolean; message: string };

/** Ambil jembatan file native — hanya ada di aplikasi Android v1.2.5+ */
function appFileBridge(): NativeFileBridge | null {
  if (typeof window === "undefined") return null;
  const b = (window as unknown as { AgsiNative?: unknown }).AgsiNative;
  if (!b || typeof b !== "object") return null;
  const bridge = b as NativeFileBridge;
  // Guard versi: aplikasi lama tidak punya metode saveFile → pakai jalur browser
  if (typeof bridge.saveFile !== "function") return null;
  return bridge;
}

/** Apakah "Simpan file" native tersedia (di dalam aplikasi Android v1.2.5+)? */
export function nativeSaveSupported(): boolean {
  return appFileBridge() != null;
}

/** Apakah dialog cetak native tersedia (di dalam aplikasi Android v1.2.5+)? */
export function nativePrintSupported(): boolean {
  return appFileBridge()?.printPage != null;
}

/** Apakah cetak FILE PDF via printer sistem tersedia (APK 1.3.28+)? */
export function nativePrintPdfSupported(): boolean {
  return appFileBridge()?.printPdf != null;
}

/** Apakah lembar bagikan native tersedia (APK 1.3.27+)? */
export function nativeShareSupported(): boolean {
  return appFileBridge()?.shareFile != null;
}

/** Encode string UTF-8 → base64 (aman untuk teks berisi emoji/aksara non-ASCII) */
export function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  const CHUNK = 0x8000; // 32 KiB per potongan — batas aman String.fromCharCode
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

/** Panggil satu metode bridge dan tunggu balasan window.__agsiNativeResult.
 *  Pola sama dengan enableAppBiometric di biometric-client.ts: handler
 *  satu-slot dengan rantai prev untuk callback milik pemanggil lain.
 *  failFastMessage = pesan bila PEMANGGILAN bridge langsung melempar
 *  (jembatan mati — WebView dibuat ulang); dibedakan dari pesan timeout
 *  agar pengguna tahu harus memulai ulang aplikasi, bukan sekadar mencoba. */
function callBridgeWithCallback(
  cbId: string,
  invoke: (cbId: string) => void,
  timeoutMs: number,
  timeoutMessage: string,
  failFastMessage: string = timeoutMessage,
): Promise<NativeResult> {
  return new Promise((resolve) => {
    const w = window as unknown as {
      __agsiNativeResult?: (payload: { id: string; ok: boolean; message: string }) => void;
    };
    const prev = w.__agsiNativeResult;
    const timeout = setTimeout(() => {
      w.__agsiNativeResult = prev;
      resolve({ ok: false, message: timeoutMessage });
    }, timeoutMs);
    w.__agsiNativeResult = (payload) => {
      if (!payload || payload.id !== cbId) {
        prev?.(payload);
        return;
      }
      clearTimeout(timeout);
      w.__agsiNativeResult = prev;
      resolve({ ok: !!payload.ok, message: payload.message ?? "" });
    };
    try {
      invoke(cbId);
    } catch {
      // v1.3.21 — bridge mati (interface tak terpasang ulang pasca WebView
      // dibuat ulang) → selesaikan sebagai gagal; exception jembatan tidak
      // boleh lolos keluar konstruktor Promise dan meruntuhkan React.
      // v1.3.24 — pesan berbeda dari timeout: panduan mulai ulang aplikasi.
      clearTimeout(timeout);
      w.__agsiNativeResult = prev;
      resolve({ ok: false, message: failFastMessage });
    }
  });
}

/** v1.3.25 — pesan jembatan mati (pemanggilan bridge melempar sinkron).
 *  Aplikasi kini otomatis memeriksa & menyembuhkan jembatan begitu kembali
 *  ke depan (probe getAppVersion → muat ulang halaman bila mati), jadi
 *  panduannya: pindah aplikasi lalu kembali — tanpa restart penuh. */
const BRIDGE_DEAD_MESSAGE =
  "Koneksi aplikasi terputus. Pindah ke aplikasi lain lalu kembali ke AGSI — halaman pulih otomatis. Bila masih gagal: tutup penuh aplikasi AGSI (swipe keluar), buka lagi, coba sekali lagi.";

/**
 * CETAK FILE PDF via printer sistem Android (v1.3.28 — permintaan pemilik:
 * "gunakan printer sistem android untuk cetak struk dan laporan"). Dialog
 * cetak sistem terbuka atas FILE PDF sungguhan — semua printer terpasang
 * (thermal 58/80 mm, Bluetooth, jaringan) plus "Simpan sebagai PDF".
 */
export function nativePrintPdf(pdf: string, fileName: string): Promise<NativeResult> {
  const bridge = appFileBridge();
  const printPdf = bridge?.printPdf;
  if (!printPdf) {
    return Promise.resolve({
      ok: false,
      message: "Perbarui aplikasi AGSI ke versi terbaru (1.3.28+) untuk cetak printer sistem.",
    });
  }
  const cbId = `printpdf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return callBridgeWithCallback(
    cbId,
    (id) => printPdf(id, utf8ToBase64(pdf), fileName),
    15_000,
    // Pengawas native (12 dtk) menjelaskan sebabnya lebih dulu; pesan ini
    // hanya muncul bila jembatan mati sebelum pengawas sempat menjawab.
    "Jembatan cetak tidak merespons. Tutup dan buka ulang aplikasi AGSI, lalu coba lagi.",
    BRIDGE_DEAD_MESSAGE,
  );
}

/**
 * Simpan file (teks HTML/CSV, atau string PDF mentah dari buildStrukPdf —
 * murni ASCII) via aplikasi Android — masuk folder Unduhan (subfolder "AGSI"
 * di Android 10+). Toast konfirmasi ditampilkan aplikasi. message
 * "dibatalkan" = pengguna menutup dialog simpan (SAF).
 */
export function nativeSaveFile(
  text: string,
  fileName: string,
  mimeType: string,
): Promise<NativeResult> {
  const bridge = appFileBridge();
  const saveFile = bridge?.saveFile;
  if (!saveFile) {
    return Promise.resolve({
      ok: false,
      message: "Perbarui aplikasi AGSI ke versi terbaru (1.2.5+) untuk menyimpan file.",
    });
  }
  // Dialog "Simpan ke" bisa dipakai pengguna cukup lama → timeout besar.
  const cbId = `file_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return callBridgeWithCallback(
    cbId,
    (id) => saveFile(id, utf8ToBase64(text), fileName, mimeType),
    180_000,
    "Waktu tunggu penyimpanan habis. Coba lagi.",
    BRIDGE_DEAD_MESSAGE,
  );
}

/** Ukuran keping base64 per panggilan jembatan. v1.3.47 memakai 180 ribu
 *  karakter (≈135 KB byte) — di perangkat pemilik panggilan sebesar itu
 *  DITOLAK WebView untuk file besar (melempar seketika → failFast "penyim-
 *  panan dokumen terputus di tengah jalan"; laporan pemilik 10 Des 2026),
 *  sementara struk kecil (1 keping <60 ribu karakter) selalu berhasil.
 *  Kini 60 ribu karakter ≈ 45 KB per panggilan — 20× di bawah batas Binder
 *  ±1 MB, tetap cepat: laporan 90 hari (beberapa ratus KB) = belasan
 *  panggilan, selesai dalam hitungan milidetik. */
const SAVE_DOC_CHUNK = 60_000;

/**
 * SIMPAN FILE OTOMATIS (v1.3.47 — perbaikan "Dialog Cetak Gagal / Koneksi
 * aplikasi terputus" saat mencetak laporan): file besar (laporan HTML/PDF,
 * poster PNG) dikirim ke native dalam KEPINGAN base64 via saveDocStart →
 * saveDocChunk → saveDocCommit, lalu aplikasi menyimpannya OTOMATIS ke
 * Unduhan/AGSI (MediaStore, Android 10+ tanpa dialog). Tidak ada lagi satu
 * argumen jembatan >1 MB yang mematikan renderer WebView.
 *
 * rawBase64 = input sudah berbentuk base64 biner (mis. PNG dari
 * canvas.toDataURL) → dikirim apa adanya. Dulu jalur lama meng-encode ganda
 * base64 mentah → file PNG tersimpan rusak; kini benar.
 *
 * APK lama (<1.3.47, tanpa saveDocStart) jatuh ke jalur lama single-shot —
 * hanya aman untuk file kecil, jadi tetap sarankan perbarui aplikasi.
 */
export function nativeSaveFileAuto(
  text: string,
  fileName: string,
  mimeType: string,
  rawBase64 = false,
): Promise<NativeResult> {
  const bridge = appFileBridge();
  const start = bridge?.saveDocStart;
  const chunk = bridge?.saveDocChunk;
  const commit = bridge?.saveDocCommit;
  const b64 = rawBase64 ? text : utf8ToBase64(text);
  if (start && chunk && commit) {
    // Satu sesi = SATU cbId baru (pengawas idempoten native, resolvedBridgeIds,
    // membuang balasan kedua untuk cbId yang sama — ulangan harus cbId baru).
    const kirim = (): Promise<NativeResult> => {
      const cbId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      return callBridgeWithCallback(
        cbId,
        (id) => {
          try {
            if (!start(id, fileName, mimeType)) throw new Error("start ditolak");
            for (let i = 0, n = 1; i < b64.length; i += SAVE_DOC_CHUNK, n++) {
              if (!chunk(id, b64.slice(i, i + SAVE_DOC_CHUNK)))
                throw new Error(`keping ${n}/${Math.ceil(b64.length / SAVE_DOC_CHUNK)} ditolak`);
            }
            if (!commit(id)) throw new Error("commit ditolak");
          } catch (e) {
            // Buffer native dibuang supaya sesi mandek tidak menumpuk
            // (saveDocAbort ada sejak 1.3.47; jembatan sudah mati → diam).
            try {
              bridge?.saveDocAbort?.(id);
            } catch {
              /* biarkan */
            }
            throw e;
          }
        },
        180_000,
        "Waktu tunggu penyimpanan habis. Coba lagi.",
        // Lemparan di tengah kepingan (start/chunk/commit false atau bridge
        // mati) → hasil untuk pemanggil sama: pesan gagal yang menjelaskan,
        // bukan popup "koneksi terputus".
        "Penyimpanan dokumen terputus di tengah jalan. Coba sekali lagi.",
      );
    };
    // Gagal tengah jalan diulang SEKALI dgn sesi baru (jeda 600 ms) — galat
    // jembatan bisa sementara; pola sama dgn saveStrukPdfWithFallback.
    // "dibatalkan" dan timeout tidak diulang.
    return kirim().then((r1) =>
      r1.ok || r1.message === "dibatalkan" || r1.message.includes("Waktu tunggu")
        ? r1
        : new Promise<NativeResult>((resolve) =>
            setTimeout(() => void resolve(kirim()), 600),
          ),
    );
  }
  return nativeSaveFile(text, fileName, mimeType);
}

/**
 * SHARE SHEET untuk PWA/iOS (permintaan pemilik: "iOS: gunakan Files /
 * Share Sheet dengan opsi Save to Files") — Web Share API Level 2: FILE
 * ikut dibagikan → di iOS Safari/PWA lembar bagikan memuat opsi
 * "Save to Files" (aplikasi Files), AirPrint, WhatsApp, email, dsb.
 *
 * fallbackDownload=true → bila berbagi file tak didukung (browser desktop
 * tanpa share target, iOS < 15) jatuh ke unduhan blob biasa — di iOS file
 * pun tetap masuk Files ▸ Unduhan. rawBase64=true untuk base64 biner
 * (mis. PNG poster) — sama seperti nativeSaveFileAuto.
 *
 * Hanya untuk jalur BROWSER/PWA — di dalam aplikasi Android tetap pakai
 * nativeSaveFileAuto (MediaStore Unduhan/AGSI) / nativeShareFile.
 */
export async function webShareFile(
  content: string,
  fileName: string,
  mimeType: string,
  rawBase64 = false,
  fallbackDownload = true,
): Promise<"shared" | "cancelled" | "downloaded" | "unsupported" | "failed"> {
  let blob: Blob;
  if (rawBase64) {
    const bin = atob(content);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    blob = new Blob([bytes], { type: mimeType });
  } else {
    blob = new Blob([content], { type: mimeType });
  }
  const file = new File([blob], fileName, { type: mimeType });
  try {
    if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: fileName });
      return "shared";
    }
  } catch (e) {
    // Pengguna menutup lembar bagikan → AbortError, bukan kegagalan.
    if ((e as DOMException)?.name === "AbortError") return "cancelled";
    // share gagal (target tak valid dsb.) → jatuh ke jalur unduhan di bawah
  }
  if (!fallbackDownload) return "unsupported";
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15_000);
    return "downloaded";
  } catch {
    return "failed";
  }
}

/* ===== BERKAS TERSIMPAN (v1.3.48 — permintaan pemilik: "buat cetak struk
 * laporan juga dapat di download dari aplikasi") — struk & laporan yang
 * pernah disimpan dapat dibuka/bagikan/dihapus LAGI dari dalam aplikasi,
 * tanpa File Manager. Daftar = Unduhan/AGSI (MediaStore Android 10+ /
 * folder publik Android 8–9); buka/bagikan lewat URI konten resmi
 * (MediaStore / FileProvider — pola kartu unduhan). APK 1.3.48+. ===== */

export type SavedFileInfo = {
  name: string;
  size: number;
  modified: number;
  mime: string;
};

export type SavedFilesResult = { ok: boolean; message: string; files: SavedFileInfo[] };

/** Apakah daftar BERKAS TERSIMPAN tersedia (di dalam aplikasi Android 1.3.48+)? */
export function nativeSavedFilesSupported(): boolean {
  return appFileBridge()?.fileList != null;
}

/** Daftar berkas Unduhan/AGSI terbaru dulu — payload JSON dari native. */
export async function nativeListSavedFiles(): Promise<SavedFilesResult> {
  const res = await callBridgeWithCallback(
    `fls_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    (id) => {
      // fileList native mengembalikan void — JANGAN cek nilai baliknya!
      // Rilis 1.3.48 perdana memeriksanya (void → undefined → dianggap
      // gagal) sehingga "Waktu tunggu daftar berkas habis" muncul SEKETIKA
      // padahal native berhasil menjawab (laporan pemilik, 10 Des 2026).
      const b = appFileBridge();
      if (!b?.fileList) throw new Error("fileList tidak tersedia");
      b.fileList(id);
    },
    20_000,
    "Waktu tunggu daftar berkas habis. Coba lagi.",
    BRIDGE_DEAD_MESSAGE,
  );
  if (!res.ok) return { ok: false, message: res.message, files: [] };
  try {
    const parsed = JSON.parse(res.message) as SavedFileInfo[];
    return { ok: true, message: "", files: Array.isArray(parsed) ? parsed : [] };
  } catch {
    return { ok: false, message: "daftar berkas tidak dapat dibaca", files: [] };
  }
}

/** Buka berkas tersimpan di penampil bawaan (PDF viewer, Excel, dsb.). */
export function nativeOpenSavedFile(fileName: string): Promise<NativeResult> {
  return callBridgeWithCallback(
    `fop_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    (id) => {
      // openSavedFile native void — cukup panggil (lihat catatan fileList).
      const b = appFileBridge();
      if (!b?.openSavedFile) throw new Error("openSavedFile tidak tersedia");
      b.openSavedFile(id, fileName);
    },
    30_000,
    "Buka berkas gagal — aplikasi penampil tidak merespons.",
    BRIDGE_DEAD_MESSAGE,
  );
}

/** Bagikan berkas tersimpan via lembar bagikan Android (WhatsApp/email). */
export function nativeShareSavedFile(fileName: string): Promise<NativeResult> {
  return callBridgeWithCallback(
    `fsh_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    (id) => {
      // shareSavedFile native void — cukup panggil (lihat catatan fileList).
      const b = appFileBridge();
      if (!b?.shareSavedFile) throw new Error("shareSavedFile tidak tersedia");
      b.shareSavedFile(id, fileName);
    },
    30_000,
    "Bagikan berkas gagal — lembar bagikan tidak merespons.",
    BRIDGE_DEAD_MESSAGE,
  );
}

/** Hapus berkas tersimpan dari Unduhan/AGSI. */
export function nativeDeleteSavedFile(fileName: string): Promise<NativeResult> {
  return callBridgeWithCallback(
    `fdl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    (id) => {
      // deleteSavedFile native void — cukup panggil (lihat catatan fileList).
      const b = appFileBridge();
      if (!b?.deleteSavedFile) throw new Error("deleteSavedFile tidak tersedia");
      b.deleteSavedFile(id, fileName);
    },
    30_000,
    "Hapus berkas gagal — coba lagi.",
    BRIDGE_DEAD_MESSAGE,
  );
}

/**
 * BAGIKAN file (teks, atau string PDF mentah dari buildStrukPdf) lewat lembar
 * bagikan Android (ACTION_SEND via FileProvider, cache aplikasi) — jalur
 * fallback ANTI-GAGAL untuk nativeSaveFile (v1.3.27): bebas galat izin/
 * MediaStore/SAF karena tak menyentuh penyimpanan Unduhan.
 */
export function nativeShareFile(
  text: string,
  fileName: string,
  mimeType: string,
): Promise<NativeResult> {
  const bridge = appFileBridge();
  const shareFile = bridge?.shareFile;
  if (!shareFile) {
    return Promise.resolve({
      ok: false,
      message: "Perbarui aplikasi AGSI ke versi terbaru (1.3.27+) untuk berbagi file.",
    });
  }
  const cbId = `share_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return callBridgeWithCallback(
    cbId,
    (id) => shareFile(id, utf8ToBase64(text), fileName, mimeType),
    60_000,
    "Lembar bagikan tidak merespons. Coba lagi.",
    BRIDGE_DEAD_MESSAGE,
  );
}

/** Buka dialog cetak Android (PrintManager) untuk halaman ini — gunakan saat
 *  sheet struk terbuka; @media print memastikan hanya struk yang tercetak. */
export function nativePrintPage(title: string): Promise<NativeResult> {
  const bridge = appFileBridge();
  const printPage = bridge?.printPage;
  if (!printPage) {
    return Promise.resolve({
      ok: false,
      message: "Perbarui aplikasi AGSI ke versi terbaru (1.2.5+) untuk mencetak.",
    });
  }
  const cbId = `print_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return callBridgeWithCallback(
    cbId,
    (id) => printPage(id, title),
    15_000,
    // v1.3.22 — pengawas native (12 dtk) kini menjelaskan sebabnya sebelum
    // batas waktu ini tercapai; teks ini hanya muncul bila jembatan mati.
    "Jembatan cetak tidak merespons. Tutup dan buka ulang aplikasi AGSI, lalu coba lagi.",
    BRIDGE_DEAD_MESSAGE,
  );
}
