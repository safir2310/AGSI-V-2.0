"use client";

/**
 * BATAS ERROR PER-RUTE (pemulihan otomatis — revisi web, pola APK 1.3.40): jika segmen halaman gagal dirender atau
 * chunk rute gagal diunduh (mis. jaringan berkedip), tampilkan kartu ramah
 * berbahasa Indonesia dengan tombol "Coba Lagi" — bukan layar putih mentah.
 * reset() mencoba merender ulang segmen; jika chunk-nya memang hilang,
 * CHUNK_GUARD_SCRIPT di layout menangkap kegagalannya dan memuat ulang
 * halaman penuh secara otomatis.
 */
export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      style={{
        minHeight: "60dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        style={{
          maxWidth: "24rem",
          width: "100%",
          background: "#ffffff",
          border: "1px solid #fed7aa",
          borderRadius: "18px",
          padding: "24px 20px",
          textAlign: "center",
        }}
      >
        <div style={{ fontSize: "38px", lineHeight: 1 }}>🍽️</div>
        <h2 style={{ margin: "12px 0 6px", fontSize: "18px", color: "#431407" }}>
          Bagian ini belum berhasil dimuat
        </h2>
        <p style={{ margin: "0 0 18px", fontSize: "14px", color: "#9a3412" }}>
          Coba lagi — kalau masih tersendat, muat ulang halaman dari tombol di
          bawah. Sesi dan data pesananmu tetap aman.
        </p>
        <button
          onClick={reset}
          style={{
            border: "none",
            cursor: "pointer",
            background: "#ea580c",
            color: "#ffffff",
            fontWeight: 700,
            fontSize: "14px",
            padding: "10px 24px",
            borderRadius: "999px",
          }}
        >
          Coba Lagi
        </button>
        {error?.digest ? (
          <p style={{ margin: "14px 0 0", fontSize: "11px", color: "#c2410c" }}>
            Kode galat: {error.digest}
          </p>
        ) : null}
      </div>
    </div>
  );
}
