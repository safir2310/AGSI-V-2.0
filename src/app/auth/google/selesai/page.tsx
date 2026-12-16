"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { setAuthToken } from "@/lib/api";

/**
 * HALAMAN JEMBATAN GOOGLE SIGN-IN (v1.3.49) — /auth/google/selesai
 *
 * Callback Google menetapkan cookie sesi lalu mengarahkan ke sini. Halaman
 * ini menukar cookie menjadi token sesi (pola identik login biasa), menyimpan
 * token untuk apiFetch, dan mengantar pengguna:
 *  - Pelanggan BARU → lengkapi profil (nomor HP) lewat penanda sesi.
 *  - Pelanggan LAMA → langsung ke Beranda AGSI.
 * Galat (dibatalkan, email tak terverifikasi, petugas, dsb.) ditampilkan
 * dengan bahasa ramah + jalan keluar jelas.
 */

const ALASAN: Record<string, { title: string; message: string }> = {
  dibatalkan: {
    title: "Masuk Dibatalkan",
    message: "Kamu membatalkan pilihan akun Google. Tidak ada yang berubah — coba lagi kapan saja.",
  },
  petugas: {
    title: "Khusus Pelanggan",
    message:
      "Masuk dengan Google hanya untuk PELANGGAN. Owner, admin, dan kasir tetap masuk dengan email & kata sandi AGSI.",
  },
  "terikat-akun-lain": {
    title: "Email Sudah Terikat Akun Google Lain",
    message:
      "Email ini sudah terhubung dengan akun Google yang berbeda. Masuk lewat akun Google itu, atau gunakan email & kata sandi AGSI.",
  },
  "state-kadaluarsa": {
    title: "Sesi Masuk Kedaluwarsa",
    message: "Proses masuk Google terlalu lama (lebih dari 15 menit) atau sudah dipakai. Coba lagi ya.",
  },
  "callback-tak-lengkap": {
    title: "Kembali dari Google Tidak Lengkap",
    message: "Data balasan dari Google tidak lengkap. Coba ketuk Lanjutkan dengan Google lagi.",
  },
  nonaktif: {
    title: "Google Sign-In Belum Aktif",
    message: "Fitur ini belum dikonfigurasi di server. Masuk dengan email & kata sandi dulu ya.",
  },
  server: {
    title: "Terjadi Kendala",
    message: "Masuk dengan Google gagal di tengah jalan. Coba sekali lagi — bila tetap gagal, hubungi kami.",
  },
};

export default function GoogleSelesaiPage() {
  const [state, setState] = useState<"proses" | "sukses" | "gagal">("proses");
  const [gagal, setGagal] = useState({ title: "", message: "" });
  // v1.3.50 — mode "antar balik ke aplikasi": alur yang mulai dari aplikasi
  // (?dari=aplikasi) otomatis menembak deep link agsi:// membawa token sesi.
  const [dariAplikasi, setDariAplikasi] = useState(false);
  const [intentUrl, setIntentUrl] = useState("");
  const [perluTombol, setPerluTombol] = useState(false);

  useEffect(() => {
    let batal = false;
    (async () => {
      const qp = new URLSearchParams(window.location.search);
      const dari = qp.get("dari") === "aplikasi";
      setDariAplikasi(dari);
      if (qp.get("status") === "gagal") {
        const a = ALASAN[qp.get("alasan") ?? ""] ?? {
          title: "Masuk Google Gagal",
          message: qp.get("alasan") ?? "Coba sekali lagi.",
        };
        setGagal(a);
        setState("gagal");
        return;
      }
      try {
        const res = await fetch("/api/auth/google/exchange", { cache: "no-store" });
        const data = (await res.json()) as {
          ok?: boolean;
          token?: string;
          isNew?: boolean;
          error?: string;
        };
        if (batal) return;
        if (!res.ok || !data.ok || !data.token) {
          setGagal({
            title: "Sesi Tidak Terbaca",
            message: data.error ?? "Coba ketuk Lanjutkan dengan Google lagi.",
          });
          setState("gagal");
          return;
        }
        // Simpan token sesi — mekanisme sama persis dengan login email/sandi.
        setAuthToken(data.token);
        // Pengantar otomatis: pelanggan baru → lengkapi profil; lama → Beranda.
        try {
          sessionStorage.setItem("agsi:google-redirect", data.isNew ? "profil" : "beranda");
        } catch {
          /* sessionStorage penuh/tak tersedia — alih normal tetap jalan */
        }
        setState("sukses");
        // v1.3.50 — alur dari APLIKASI: jangan berhenti berjalan di web.
        // Tukar token sudah selesai → tembak deep link agsi://google-selesai
        // (package eksplisit: hanya AGSI yang menerima, membawa token sesi
        // utk disuntikkan ke WebView). Chrome kadang memblokir peluncuran
        // otomatis tanpa ketukan — bila halaman masih tampil setelah ±3 dtk,
        // tombol manual muncul sebagai jalan keluar.
        if (dari) {
          const url =
            "intent://google-selesai#Intent;scheme=agsi;package=com.agsi.pos" +
            ";S.token=" +
            encodeURIComponent(data.token) +
            ";S.isNew=" +
            (data.isNew ? "1" : "0") +
            ";S.browser_fallback_url=" +
            encodeURIComponent(window.location.origin + "/") +
            ";end";
          setIntentUrl(url);
          setTimeout(() => {
            if (!batal) window.location.replace(url);
          }, 600);
          setTimeout(() => {
            if (!batal && document.visibilityState === "visible") setPerluTombol(true);
          }, 3200);
          return;
        }
        setTimeout(() => {
          if (!batal) window.location.replace("/");
        }, 1400);
      } catch {
        if (!batal) {
          setGagal({
            title: "Koneksi Bermasalah",
            message: "Tidak dapat menghubungi server setelah masuk Google. Coba lagi.",
          });
          setState("gagal");
        }
      }
    })();
    return () => {
      batal = true;
    };
  }, []);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-orange-50 via-white to-amber-50 p-5">
      <div className="w-full max-w-sm rounded-2xl border border-orange-100 bg-white p-6 text-center shadow-lg">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-orange-50 ring-1 ring-orange-200">
          {state === "proses" && <Loader2 className="h-6 w-6 animate-spin text-orange-600" />}
          {state === "sukses" && <CheckCircle2 className="h-6 w-6 text-green-600" />}
          {state === "gagal" && <XCircle className="h-6 w-6 text-red-500" />}
        </div>

        {state === "proses" && (
          <>
            <p className="text-sm font-black text-neutral-900">Memproses masuk Google…</p>
            <p className="mt-1 text-xs text-neutral-400">Sekejap saja ya 😊</p>
          </>
        )}

        {state === "sukses" && (
          <>
            <p className="text-sm font-black text-neutral-900">Masuk Google Berhasil ✓</p>
            <p className="mt-1 text-xs text-neutral-500">
              {dariAplikasi
                ? "Mengembalikan kamu ke aplikasi AGSI…"
                : "Mengantar kamu ke AGSI…"}
            </p>
            {dariAplikasi && perluTombol && intentUrl && (
              <a
                href={intentUrl}
                className="press-effect mt-4 flex h-10 w-full items-center justify-center rounded-xl bg-orange-600 text-sm font-bold text-white transition hover:bg-orange-700"
              >
                Buka Aplikasi AGSI
              </a>
            )}
            {dariAplikasi && perluTombol && (
              <button
                type="button"
                onClick={() => window.location.replace("/")}
                className="press-effect mt-2 h-10 w-full rounded-xl border border-neutral-200 bg-white text-sm font-bold text-neutral-600 transition hover:bg-neutral-50"
              >
                Lanjut di browser ini
              </button>
            )}
          </>
        )}

        {state === "gagal" && (
          <>
            <p className="text-sm font-black text-neutral-900">{gagal.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-neutral-500">{gagal.message}</p>
            <button
              type="button"
              onClick={() => window.location.replace("/")}
              className="press-effect mt-4 h-10 w-full rounded-xl bg-orange-600 text-sm font-bold text-white transition hover:bg-orange-700"
            >
              Kembali ke Halaman Masuk
            </button>
          </>
        )}
      </div>
    </div>
  );
}
