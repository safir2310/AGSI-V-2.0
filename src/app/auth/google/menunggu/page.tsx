"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { setAuthToken } from "@/lib/api";

/**
 * HALAMAN MENUNGGU GOOGLE SIGN-IN (v1.3.49) — /auth/google/menunggu
 *
 * Hanya dipakai DI DALAM APLIKASI ANDROID: WebView memuat halaman ini
 * (dengan ?state=…) tepat setelah mengantar pengguna ke Chrome utk
 * menyetujui Google. Selama menunggu, halaman ini POLLING
 * /api/auth/google/poll?state=… — begitu callback Google selesai di Chrome,
 * baris GoogleHandoff muncul → halaman menukar token via
 * /api/auth/google/tukar (sesi BARU milik WebView: cookie + token Bearer),
 * lalu otomatis mengantar pengguna — pelanggan baru → lengkapi profil,
 * lama → Beranda. Pengguna balik ke aplikasi SUDAH masuk, tanpa satu pun
 * ketukan di Chrome. Time-out ±5 menit → pesan ramah + jalan keluar manual.
 */

const JEDA_POLL_MS = 3000;
const MAKS_POLL = 100; // ±5 menit

export default function GoogleMenungguPage() {
  const [state, setState] = useState<"menunggu" | "proses" | "sukses" | "gagal" | "lewat">(
    "menunggu",
  );
  const [pesanGagal, setPesanGagal] = useState("");
  const mulaiLagiRef = useRef<() => void>(() => {});

  useEffect(() => {
    let batal = false;
    let siklus = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = () => {
      if (batal) return;
      siklus += 1;
      if (siklus > MAKS_POLL) {
        setState("lewat");
        return;
      }
      const qp = new URLSearchParams(window.location.search);
      const st = (qp.get("state") ?? "").trim();
      if (!st) {
        setPesanGagal("Tautan tidak membawa penanda sesi. Mulai lagi dari halaman Masuk.");
        setState("gagal");
        return;
      }
      fetch(`/api/auth/google/poll?state=${encodeURIComponent(st)}`, { cache: "no-store" })
        .then((r) => r.json() as Promise<{ ok?: boolean; siap?: boolean }>)
        .then(async (d) => {
          if (batal) return;
          if (!d.ok || !d.siap) {
            timer = setTimeout(poll, JEDA_POLL_MS);
            return;
          }
          setState("proses");
          const res = await fetch("/api/auth/google/tukar", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ state: st }),
            cache: "no-store",
          });
          const data = (await res.json()) as {
            ok?: boolean;
            token?: string;
            isNew?: boolean;
            error?: string;
          };
          if (batal) return;
          if (!res.ok || !data.ok || !data.token) {
            setPesanGagal(data.error ?? "Penukaran sesi gagal — coba masuk lagi.");
            setState("gagal");
            return;
          }
          // Simpan token sesi — mekanisme sama persis dengan login email/sandi
          // dan halaman jembatan /auth/google/selesai.
          setAuthToken(data.token);
          try {
            sessionStorage.setItem(
              "agsi:google-redirect",
              data.isNew ? "profil" : "beranda",
            );
          } catch {
            /* sessionStorage penuh/tak tersedia — alih normal tetap jalan */
          }
          setState("sukses");
          setTimeout(() => {
            if (!batal) window.location.replace("/");
          }, 1200);
        })
        .catch(() => {
          if (batal) return;
          timer = setTimeout(poll, JEDA_POLL_MS);
        });
    };

    mulaiLagiRef.current = () => {
      siklus = 0;
      setState("menunggu");
      poll();
    };
    poll();

    return () => {
      batal = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-orange-50 via-white to-amber-50 p-5">
      <div className="w-full max-w-sm rounded-2xl border border-orange-100 bg-white p-6 text-center shadow-lg">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-orange-50 ring-1 ring-orange-200">
          {(state === "menunggu" || state === "proses") && (
            <Loader2 className="h-6 w-6 animate-spin text-orange-600" />
          )}
          {state === "sukses" && <CheckCircle2 className="h-6 w-6 text-green-600" />}
          {(state === "gagal" || state === "lewat") && (
            <XCircle className="h-6 w-6 text-red-500" />
          )}
        </div>

        {state === "menunggu" && (
          <>
            <p className="text-sm font-black text-neutral-900">Menunggu Persetujuan Google…</p>
            <p className="mt-1 text-xs leading-relaxed text-neutral-500">
              Selesaikan pilihan akun di <b>Chrome</b> — begitu selesai, aplikasi
              langsung masuk sendiri. Halaman ini boleh dibiarkan.
            </p>
          </>
        )}

        {state === "proses" && (
          <>
            <p className="text-sm font-black text-neutral-900">Menyiapkan Sesi AGSI…</p>
            <p className="mt-1 text-xs text-neutral-400">Sekejap saja ya 😊</p>
          </>
        )}

        {state === "sukses" && (
          <>
            <p className="text-sm font-black text-neutral-900">Masuk Google Berhasil ✓</p>
            <p className="mt-1 text-xs text-neutral-500">Mengantar kamu ke AGSI…</p>
          </>
        )}

        {(state === "gagal" || state === "lewat") && (
          <>
            <p className="text-sm font-black text-neutral-900">
              {state === "lewat" ? "Waktu Tunggu Habis" : "Masuk Google Gagal"}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-neutral-500">
              {state === "lewat"
                ? "Persetujuan Google tidak selesai dalam ±5 menit. Kembali ke Chrome bila masih terbuka, atau mulai lagi."
                : pesanGagal}
            </p>
            <button
              type="button"
              onClick={() => mulaiLagiRef.current()}
              className="press-effect mt-4 h-10 w-full rounded-xl bg-orange-600 text-sm font-bold text-white transition hover:bg-orange-700"
            >
              Periksa Lagi
            </button>
            <button
              type="button"
              onClick={() => window.location.replace("/")}
              className="press-effect mt-2 h-10 w-full rounded-xl border border-neutral-200 bg-white text-sm font-bold text-neutral-600 transition hover:bg-neutral-50"
            >
              Kembali ke Halaman Masuk
            </button>
          </>
        )}
      </div>
    </div>
  );
}
