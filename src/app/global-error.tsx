"use client";

/**
 * LAYAR ERROR AKAR (pemulihan otomatis — revisi web, pola APK 1.3.40): menggantikan layar
 * mentah Next.js "Application error: a client-side exception has occurred
 * while loading". Pemulihan chunk/cache tua otomatis ditangani
 * CHUNK_GUARD_SCRIPT di layout (muat-ulang sekali); layar ini adalah cadangan
 * yang selalu ramah: kartu berbahasa Indonesia + tombol satu-ketukan
 * "Coba Muat Ulang" (membersihkan penghitung pemulihan dulu, lalu
 * memuat ulang — HTML direvalidasi sehingga chunk baru diambil).
 * Catatan: global-error menggantikan <html>/<body>, jadi tag itu dirender di
 * sini; CSS global tidak otomatis ikut — gaya pakai inline style saja.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const cobaLagi = () => {
    try {
      window.sessionStorage.removeItem("agsi_chunk_reload");
    } catch (_) {
      // penyimpanan bisa ditolak — muat ulang tetap berjalan
    }
    window.location.reload();
    // cadangan bila reload diblokir lingkungan (iframe sandbox): reset React
    reset();
  };

  return (
    <html lang="id">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#fff7ed",
          fontFamily:
            "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
          padding: "16px",
        }}
      >
        <div
          style={{
            maxWidth: "26rem",
            width: "100%",
            background: "#ffffff",
            borderRadius: "20px",
            padding: "28px 24px",
            boxShadow: "0 10px 40px rgba(249,115,22,0.15)",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: "44px", lineHeight: 1 }}>🌶️</div>
          <h1
            style={{
              margin: "14px 0 8px",
              fontSize: "20px",
              fontWeight: 700,
              color: "#431407",
            }}
          >
            Aplikasi sempat tersendat
          </h1>
          <p
            style={{
              margin: "0 0 20px",
              fontSize: "14px",
              color: "#9a3412",
              lineHeight: 1.6,
            }}
          >
            Koneksi atau data sementara di perangkatmu sedang tidak sinkron.
            Muat ulang sekali biasanya langsung pulih — pesanan dan sesi
            loginmu tetap aman.
          </p>
          <button
            onClick={cobaLagi}
            style={{
              display: "inline-block",
              border: "none",
              cursor: "pointer",
              background: "#ea580c",
              color: "#ffffff",
              fontWeight: 700,
              fontSize: "15px",
              padding: "12px 28px",
              borderRadius: "999px",
              boxShadow: "0 4px 14px rgba(234,88,12,0.35)",
            }}
          >
            Coba Muat Ulang
          </button>
          <p
            style={{
              margin: "16px 0 0",
              fontSize: "11px",
              color: "#c2410c",
              opacity: 0.8,
            }}
          >
            {error?.digest ? `Kode galat: ${error.digest}` : "Ayam Geprek Sambal Ijo"}
          </p>
        </div>
      </body>
    </html>
  );
}
