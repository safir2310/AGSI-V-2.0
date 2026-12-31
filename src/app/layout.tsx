import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Ayam Geprek Sambal Ijo — Geprek Mantap, Sambal Nendang!",
  description:
    "Pesan ayam geprek sambal ijo favoritmu: menu, keranjang, pesanan, dan profil dalam satu aplikasi. Ada mode Admin & POS Kasir untuk kelola bisnis.",
  keywords: [
    "ayam geprek",
    "sambal ijo",
    "pesan makanan",
    "POS kasir",
    "restoran",
  ],
  authors: [{ name: "Ayam Geprek Sambal Ijo" }],
  // ===== iPhone / iPad: tampil seperti aplikasi saat "Add to Home Screen" =====
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "AGSI",
  },
  // ===== Manifest PWA — prasyarat install (Add to Home Screen) & paket toko
  // (Play Store/App Store) yang membaca metadata nama + ikon dari sini =====
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/push-icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/push-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
      { url: "/apple-touch-icon-167.png", sizes: "167x167", type: "image/png" },
      { url: "/apple-touch-icon-152.png", sizes: "152x152", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  // viewport-fit=cover WAJIB agar env(safe-area-inset-bottom) bernilai di HP
  viewportFit: "cover",
  themeColor: "#F97316",
  // Keyboard Android mengecilkan viewport (bukan menutupi) -> input chat/composer
  // selalu terlihat, bottom nav ikut naik alih-alih tertimpa keyboard
  interactiveWidget: "resizes-content",
};

/** Penjaga muat-chunk (pemulihan otomatis tanpa konfirmasi — revisi web,
 *  pola APK 1.3.40):
 *  setelah redeploy, WebView/browser perangkat bisa masih memegang HTML lama
 *  yang mereferensikan chunk build lama yang sudah terhapus (atau jaringan
 *  berkedip memutus unduhan chunk) → "Application error: a client-side
 *  exception has occurred while loading". Script ini terdaftar PALING AWAL
 *  di <head> (sebelum React) sehingga menangkap kegagalan chunk BAHKAN saat
 *  hydrasi sendiri gagal, lalu memuat ulang halaman SEKALI otomatis — HTML
 *  direvalidasi → chunk baru → pulih tanpa sentuhan pemilik. Pengaman anti-
 *  loop: maksimal 2 muat-ulang per sesi tab (sessionStorage), penghitung
 *  dibersihkan setelah 20 dtk halaman sehat. Pola error dibatasi tanda tangan
 *  kegagalan chunk saja (ChunkLoadError / "Loading chunk" / "dynamically
 *  imported") supaya kegagalan fetch lain tidak memicu muat-ulang. */
const CHUNK_GUARD_SCRIPT = `(function(){
  try {
    var KEY = "agsi_chunk_reload";
    var re = /ChunkLoadError|Loading chunk|dynamically imported|error loading dynamically/i;
    function hit(msg) {
      try {
        if (!msg || typeof msg !== "string" || !re.test(msg)) return;
        var n = parseInt(sessionStorage.getItem(KEY) || "0", 10) || 0;
        if (n >= 2) return;
        sessionStorage.setItem(KEY, String(n + 1));
        window.location.reload();
      } catch (_) {}
    }
    window.addEventListener("error", function (e) {
      try {
        hit((e && e.message) || (e && e.error && e.error.message) || "");
      } catch (_) {}
    }, true);
    window.addEventListener("unhandledrejection", function (e) {
      try {
        var r = e && e.reason;
        hit((r && r.message) || String(r || ""));
      } catch (_) {}
    });
    setTimeout(function () {
      try { sessionStorage.removeItem(KEY); } catch (_) {}
    }, 20000);
  } catch (_) {}
})();`;

/** Tameng error lingkungan preview: aplikasi sah dijalankan di dalam frame
 *  lintas-origin (panel preview). SecurityError "Blocked a frame with origin"
 *  bukan bug aplikasi (kode kita tidak pernah menyentuh frame lain) melainkan
 *  noise alat/pembungkus di sekitar aplikasi — jangan biarkan ia memunculkan
 *  overlay layar penuh Next.js. Script inline di <head> agar terdaftar SEBELUM
 *  listener overlay Next.js (error event menarget window: urutan registrasi
 *  menentukan). Error tetap tercatat di console, hanya overlaynya yang redam. */
const ENV_GUARD_SCRIPT = `(function(){
  try {
    var isCrossOriginFrameSecErr = function (msg) {
      return typeof msg === "string" &&
        msg.indexOf("Blocked a frame with origin") !== -1 &&
        msg.indexOf("cross-origin frame") !== -1;
    };
    window.addEventListener("error", function (e) {
      try {
        var msg = e && e.message ? e.message : (e && e.error && e.error.message) || "";
        if (isCrossOriginFrameSecErr(msg)) {
          e.stopImmediatePropagation();
          if (e.preventDefault) e.preventDefault();
        }
      } catch (_) {}
    });
    window.addEventListener("unhandledrejection", function (e) {
      try {
        var r = e && e.reason;
        var msg = r && r.message ? r.message : String(r || "");
        if (isCrossOriginFrameSecErr(msg)) {
          e.stopImmediatePropagation();
          if (e.preventDefault) e.preventDefault();
        }
      } catch (_) {}
    });
  } catch (_) {}
})();`;

/** Penanda mode aplikasi Android AGSI: UA mengandung "AGSIAndroidApp" (dari
 *  app/src/main/java/com/agsi/app/MainActivity.kt). Kelas dipasang SEBELUM
 *  render supaya CSS mode aplikasi (.agsi-app di globals.css — antara lain
 *  menurunkan tab navigasi bawah) tidak berkedip saat halaman dimuat. */
const APP_MODE_SCRIPT = `(function(){
  try {
    if (/AGSIAndroidApp/i.test(navigator.userAgent)) {
      document.documentElement.classList.add("agsi-app");
    }
  } catch (_) {}
})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        {/* Pustaka font Studio (Canva-like): dimuat sekali utk seluruh app —
             digambar ke canvas Konva tajam pada ekspor resolusi apa pun */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700;800&family=Bebas+Neue&family=Oswald:wght@400;600;700&family=Anton&family=Playfair+Display:ital,wght@0,700;0,900;1,700&family=Lobster&family=Pacifico&family=Righteous&family=Archivo+Black&family=Merriweather:wght@700&family=Roboto:wght@400;700&family=Inter:wght@400;700&display=swap" />
        <script dangerouslySetInnerHTML={{ __html: CHUNK_GUARD_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: ENV_GUARD_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: APP_MODE_SCRIPT }} />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
