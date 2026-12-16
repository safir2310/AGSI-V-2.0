"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChickenBadge, ChickenLogoDefs } from "@/components/logo/ChickenLogo";
import { BottomNav } from "@/components/nav/BottomNav";
import { SplashScreen } from "@/components/shared/SplashScreen";
import { AppUpdateBanner } from "@/components/shared/AppUpdateBanner";
import { CenterNotice } from "@/components/shared/CenterNotice";
import { ConsentPopup } from "@/components/shared/ConsentPopup";
import { PhoneUpdatePopup } from "@/components/shared/PhoneUpdatePopup";
import { StudioView } from "@/components/studio/StudioView";
import { MemberCardSheet } from "@/components/shared/MemberCardSheet";
import { ChatSheet } from "@/components/shared/ChatSheet";
import { AdminNewOrderWatcher, ChatNotifWatcher, CustomerNotifWatcher } from "@/components/shared/NotifWatchers";
import { NotifSuite } from "@/components/shared/NotifSuite";
import { PushBridge } from "@/components/shared/PushBridge";
import { ErrorReporter } from "@/components/shared/ErrorReporter";
import { reportTap } from "@/lib/diag";
import { SyncBridge } from "@/components/shared/SyncBridge";
import { MotionText } from "@/components/motion/MotionRuntime";
import { pageTransitionAnim, useMotionTarget, boxLoopAnim, useBindSpeed } from "@/components/motion/MotionRuntime";
import { initAudioUnlock } from "@/lib/sound";
import { AuthView } from "@/components/auth/AuthView";
import { HomeView } from "@/components/customer/HomeView";
import { MenuView } from "@/components/customer/MenuView";
import { CartView } from "@/components/customer/CartView";
import { OrdersView } from "@/components/customer/OrdersView";
import { ProfileView } from "@/components/customer/ProfileView";
import { DashboardView } from "@/components/admin/DashboardView";
import { ProductsView } from "@/components/admin/ProductsView";
import { VouchersView } from "@/components/admin/VouchersView";
import { AdminOrdersView } from "@/components/admin/AdminOrdersView";
import { ReportsView } from "@/components/admin/ReportsView";
import { PosView } from "@/components/pos/PosView";
import { CourierHomeView } from "@/components/courier/CourierHomeView";
import { countPending, loadVouchersFor, refreshSettings, useOrdersStore, useProductsStore } from "@/lib/hooks";
import { useAppStore, useCartStore, useNoticeStore, useUiStore, type AppView } from "@/lib/store";
import { apiFetch, clearAuthToken, SESSION_EXPIRED_EVENT } from "@/lib/api";
import { hasValidConsent } from "@/lib/data-policy";
import { hasValidTerms } from "@/lib/app-terms";
import { useSettingsStore } from "@/lib/hooks";
import type { AppUser } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Coins } from "lucide-react";

function isAdminRole(role?: string | null) {
  return role === "ADMIN" || role === "OWNER";
}

export function AppShell() {
  const prefersReduced = useReducedMotion();
  const [booted, setBooted] = useState(false);
  const [user, setUser] = useState<AppUser | null>(null);
  const [showSplash, setShowSplash] = useState(true);
  // v-perbaikan: splash terlepas PASTI lewat pengawas keras di bawah —
  // lapisan ini (z-100, layar penuh, penangkap ketukan) tidak boleh pernah
  // tinggal terpasang tak terlihat di WebView.
  const [splashMounted, setSplashMounted] = useState(true);
  const [memberOpen, setMemberOpen] = useState(false);
  // v1.3.51 — popup wajib nomor HP: "welcome" = sambutan pasca kebijakan
  // disetujui; "checkout" = dibuka gerbang transaksi di PosView.
  const [phonePopup, setPhonePopup] = useState<"welcome" | "checkout" | null>(null);
  // v1.3.38 (permintaan pemilik): LONCENG notifikasi & gelembung melayang
  // DIHAPUS dari semua halaman (sebelumnya sudah tanpa lonceng utk admin).
  // Kabar tetap berjalan lewat heads-up, banner & toast; pusat notifikasi
  // (NotifCenterSheet) ikut dinonaktifkan karena pintunya hilang.
  const view = useAppStore((s) => s.view);
  const go = useAppStore((s) => s.go);
  const clearCart = useCartStore((s) => s.clear);
  const loadProducts = useProductsStore((s) => s.load);
  const { orders, load: loadOrders } = useOrdersStore();
  const showNotice = useNoticeStore((s) => s.show);
  const chatOpen = useUiStore((s) => s.chatOpen);
  const chatTargetUserId = useUiStore((s) => s.chatTargetUserId);
  const closeChat = useUiStore((s) => s.closeChat);
  const splashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // ===== AGSI MOTION STUDIO ===== transisi halaman + splash + logo header
  // dikendalikan konfigurasi aktif (Profil Admin → "AGSI Motion Studio").
  // Tanpa konfigurasi target (none/disabled) → perilaku lama dipertahankan.
  const motionDoc = useSettingsStore((s) => s.motion);
  const pageTransition = useMotionTarget("pageTransition");
  const headerLogo = useMotionTarget("headerLogo");
  const headerLogoEffect = headerLogo ? boxLoopAnim(headerLogo) : null;
  useBindSpeed();
  const splashTarget = motionDoc.targets.splash;
  const splashMs = Math.min(
    3400,
    Math.max(1800, 1400 + (splashTarget?.duration ?? 0.6) * 1000)
  );

  // 🔗 DEEP LINK NOTIFIKASI (v1.3.10): aplikasi Android menyuntikkan event
  // "agsi-nav" setelah tap notifikasi (MainActivity.onPageFinished) → buka
  // halaman tujuan. Path "/orders" & "/chat" kini benar-benar berfungsi.
  useEffect(() => {
    const onNav = (e: Event) => {
      const path = (e as CustomEvent<string>).detail ?? "";
      if (path.startsWith("/chat")) {
        useUiStore.getState().openChat();
        return;
      }
      if (path.startsWith("/orders")) {
        // Kurir tidak punya view "orders" — arahkan ke beranda tugas kurir
        if (user?.role === "COURIER") {
          go("kurir");
          return;
        }
        go("orders");
        return;
      }
      if (path.startsWith("/reports")) go("reports");
      // v1.4.0 — AGSI POSTER & BANNER STUDIO (notifikasi/tautan dalam app)
      if (path.startsWith("/studio") && user && isAdminRole(user.role)) {
        go("studio");
        return;
      }
    };
    window.addEventListener("agsi-nav", onNav);
    return () => window.removeEventListener("agsi-nav", onNav);
  }, [user, go]);

  // ===== Buka "kunci" audio browser pada interaksi pertama (suara notifikasi) =====
  useEffect(() => {
    initAudioUnlock();
  }, []);

  // ===== Cek sesi saat aplikasi dibuka =====
  useEffect(() => {
    (async () => {
      try {
        const res = await apiFetch("/api/auth/me", { cache: "no-store" });
        const data = await res.json();
        if (data.user) {
          const u = data.user as AppUser;
          setUser(u);
          go(
            u.role === "CASHIER"
              ? "pos"
              : u.role === "COURIER"
                ? "kurir"
                : isAdminRole(u.role)
                  ? "dashboard"
                  : "home"
          );
          loadProducts();
          loadOrders(isAdminRole(u.role) || ["CASHIER", "COURIER"].includes(u.role) ? "all" : "mine");
          loadVouchersFor(u);
          // Saklar layanan toko (antar & QRIS) — dipakai keranjang & POS
          void refreshSettings();
        }
      } catch {
        // offline: biarkan ke halaman auth
      } finally {
        setBooted(true);
      }
    })();
  }, [go, loadProducts, loadOrders]);

  // ===== ALIH OTOMATIS SETELAH MASUK GOOGLE (v1.3.49): pelanggan BARU
  // diminta melengkapi profil (nomor HP) dulu; pelanggan lama langsung ke
  // Beranda (sudah diarahkan boot di atas). Penanda ditulis halaman
  // jembatan /auth/google/selesai lalu langsung dibuang di sini. =====
  useEffect(() => {
    if (!user) return;
    let flag: string | null = null;
    try {
      flag = sessionStorage.getItem("agsi:google-redirect");
      if (flag) sessionStorage.removeItem("agsi:google-redirect");
    } catch {
      return;
    }
    if (flag === "profil" && user.role === "CUSTOMER" && !user.phone) {
      go("profile");
      showNotice({
        type: "info",
        autoCloseMs: 7000,
        title: "Lengkapi Profil Kamu",
        message:
          "Satu langkah lagi: isi nomor HP di profil supaya pesanan & layanan antar bisa diproses.",
      });
    }
  }, [user, go, showNotice]);

  // ===== Sesi kedaluwarsa di tengah pakai (401 dari API) → kembali ke login =====
  useEffect(() => {
    const onExpired = () => {
      clearAuthToken();
      setUser(null);
      go("auth");
      showNotice({
        type: "info",
        title: "Sesi Berakhir",
        message: "Sesi loginmu sudah tidak valid. Silakan masuk kembali ya 😊",
      });
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [go, showNotice]);

  // ===== Splash pembuka (sekali per muat aplikasi) — durasi mengikuti
  // konfigurasi Motion Studio target "splash" (±1,8–3,4 dtk) =====
  useEffect(() => {
    splashTimer.current = setTimeout(() => setShowSplash(false), splashMs);
    return () => {
      if (splashTimer.current) clearTimeout(splashTimer.current);
    };
  }, [splashMs]);

  // ===== PENGAWAS KERAS SPLASH (perbaikan "klik tab Cetak Struk/Laporan
  // tidak ada reaksi", laporan pemilik Des 2026) ===== splash ditutup dgn
  // animasi keluar 0,45 dtk; AnimatePresence melepasnya HANYA bila animasi
  // selesai. Bila animasi macet di WebView (rAF ditahan saat aplikasi
  // kembali ke depan dsb.), lapisan tak terlihat itu tetap terpasang DI
  // ATAS semua UI dan MENELAN SEMUA KETUKAN — tab terasa mati. Kini splash
  // PASTI terlepas 0,9 dtk setelah ditutup (animasi normal selesai 0,45
  // dtk, jadi pelepasan ini tak terasa bila semua sehat).
  useEffect(() => {
    if (showSplash) return;
    const t = setTimeout(() => setSplashMounted(false), 900);
    return () => clearTimeout(t);
  }, [showSplash]);

  const handleLoginSuccess = useCallback(
    (u: AppUser) => {
      setUser(u);
      clearCart();
      go(
        u.role === "CASHIER"
          ? "pos"
          : u.role === "COURIER"
            ? "kurir"
            : isAdminRole(u.role)
              ? "dashboard"
              : "home"
      );
      loadProducts();
      loadOrders(isAdminRole(u.role) || ["CASHIER", "COURIER"].includes(u.role) ? "all" : "mine", true);
      loadVouchersFor(u);
      // Saklar layanan toko (antar & QRIS) — dipakai keranjang & POS
      void refreshSettings();
    },
    [go, clearCart, loadProducts, loadOrders]
  );

  const handleLogout = useCallback(async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch {
      // abaikan
    }
    clearAuthToken();
    setUser(null);
    clearCart();
    go("auth");
  }, [go, clearCart]);

  /** Pengguna MENOLAK persetujuan legal di popup → keluar dari sesi dengan pesan */
  const handleConsentDeclined = useCallback(async () => {
    await handleLogout();
    showNotice({
      type: "info",
      title: "Persetujuan Diperlukan",
      message:
        "Untuk memakai aplikasi AGSI, kamu perlu menyetujui Syarat & Ketentuan serta Kebijakan Penggunaan Data. Kamu bisa masuk lagi kapan saja bila berubah pikiran ya 😊",
    });
  }, [handleLogout, showNotice]);

  /** Sinkron saldo poin di badge header tanpa me-reset kartu member */
  const handlePointsChange = useCallback((p: number) => {
    setUser((u) => (u && u.points !== p ? { ...u, points: p } : u));
  }, []);

  /** Ganti seluruh data user setelah edit profil tersimpan */
  const handleUserUpdate = useCallback((u: AppUser) => {
    setUser(u);
  }, []);

  // v1.3.51 (permintaan pemilik) — POPUP WAJIB NOMOR HP: setelah login Google
  // berhasil DAN kebijakan disetujui, akun tanpa nomor HP disambut popup
  // pelengkapan. Efek tunggal menangkap KEDUA jalur: sesuai boot (user termuat,
  // kebijakan sudah valid, nomor kosong) maupun tepat setelah ConsentPopup
  // diterima (user berubah → kebijakan jadi valid). Muncul lagi tiap kali
  // aplikasi dibuka selama nomor masih kosong; transaksi tetap terkunci
  // (gerbang di PosView) sampai nomor tersimpan.
  useEffect(() => {
    if (!user || user.phone) return;
    if (!hasValidConsent(user) || !hasValidTerms(user)) return; // popup kebijakan dulu
    setPhonePopup((p) => p ?? "welcome");
  }, [user]);

  // Peran kasir selalu di POS; kurir selalu di beranda kurir (tanpa nav —
  // tampilan penuh seperti POS); role lain bebas berpindah.
  const effectiveView: AppView = !user
    ? "auth"
    : user.role === "CASHIER"
      ? "pos"
      : user.role === "COURIER"
        ? "kurir"
        : view;

  // Diagnostik pergantian tampilan (hanya terkirim di aplikasi) — melengkapi
  // reportTap ketukan tab & tombol struk.
  useEffect(() => {
    if (user) reportTap(`view:${effectiveView}`);
  }, [effectiveView, user]);

  // Navigasi bawah hanya untuk pelanggan & admin (bukan POS/kurir/auth)
  const navVariant =
    !!user && booted && effectiveView !== "pos" && effectiveView !== "kurir" && isAdminRole(user.role)
      ? "admin"
      : !!user && booted && effectiveView !== "pos" && effectiveView !== "kurir" && user.role === "CUSTOMER"
        ? "customer"
        : null;

  const renderView = () => {
    if (!user) return <AuthView onSuccess={handleLoginSuccess} />;
    switch (effectiveView) {
      case "pos":
        return (
          <PosView
            user={user}
            go={go}
            onLogout={handleLogout}
            phoneMissing={!user.phone}
            onRequestPhone={() => setPhonePopup("checkout")}
          />
        );
      // v1.4.0 — AGSI POSTER & BANNER STUDIO (admin/owner saja)
      case "studio":
        return isAdminRole(user.role) ? (
          <StudioView user={user} onBack={() => go("dashboard")} />
        ) : (
          <AdminOrdersView />
        );
      // Kurir — beranda tugas antaran (alamat akurat + pin GPS pelanggan)
      case "kurir":
        return <CourierHomeView user={user} go={go} onLogout={handleLogout} />;
      // Pelanggan
      case "home":
        return <HomeView go={go} />;
      case "menu":
        return <MenuView />;
      case "cart":
        return <CartView user={user} go={go} />;
      case "orders":
        return isAdminRole(user.role) ? <AdminOrdersView /> : <OrdersView />;
      case "profile":
        return <ProfileView user={user} go={go} onLogout={handleLogout} onUserUpdate={handleUserUpdate} />;
      // Admin
      case "dashboard":
        return <DashboardView go={go} user={user} />;
      case "products":
        return <ProductsView />;
      case "vouchers":
        return <VouchersView />;
      case "reports":
        return <ReportsView />;
      default:
        return <HomeView go={go} />;
    }
  };

  const isFullS = effectiveView === "pos" || effectiveView === "kurir" || !user;

  return (
    <div className="min-h-dvh bg-white">
      {/* ===== DEFINISI GRADIEN MASKOT (sekali, global, ID statis — aman SSR/hydration) ===== */}
      <ChickenLogoDefs />

      {/* ===== LATAR AMBIEN HANGAT (menghidupkan efek liquid glass nav & header) ===== */}
      {!isFullS && (
        <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-b from-orange-50/80 via-white/40 to-amber-50/90" />
          <div className="absolute -left-24 top-24 h-72 w-72 rounded-full bg-orange-200/35 blur-3xl" />
          <div className="absolute -right-28 top-1/2 h-80 w-80 rounded-full bg-amber-200/30 blur-3xl" />
          <div className="absolute bottom-8 left-1/4 h-64 w-64 rounded-full bg-rose-200/25 blur-3xl" />
        </div>
      )}

      {/* ===== SPLASH PEMBUKA (varian animasi logo dari Motion Studio) ===== */}
      <AnimatePresence>
        {splashMounted && (
          <SplashScreen
            key="splash"
            onDone={() => setShowSplash(false)}
            effect={splashTarget?.effect ?? "pop"}
          />
        )}
      </AnimatePresence>

      {/* ===== BANNER PEMBARUAN APLIKASI (hanya di aplikasi Android versi lama) =====
          Tombol Perbarui mengunduh /agsi-app.apk lewat DownloadManager — setelah
          selesai, ketuk notifikasinya untuk memasang (data & login tetap aman). */}
      <AppUpdateBanner />

      {!isFullS && (
        <header className="sticky top-0 z-40 border-b border-orange-100 bg-white/85 backdrop-blur-xl pt-safe">
          {/* Bar atas aplikasi dengan logo maskot ayam koki */}
          <div className="mx-auto flex h-14 max-w-xl items-center justify-between px-4">
            <div className="flex items-center gap-2.5">
              <motion.div
                className="flex items-center"
                animate={headerLogo?.loop && headerLogoEffect ? headerLogoEffect.animate : undefined}
                transition={headerLogo?.loop && headerLogoEffect ? headerLogoEffect.transition : undefined}
              >
                <ChickenBadge size={36} />
              </motion.div>
              <div className="leading-tight">
                <p className="text-sm font-black uppercase tracking-wide text-neutral-900">
                  Ayam Geprek
                </p>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-orange-600">
                  Sambal Ijo
                </p>
              </div>
            </div>
            {user && (
              <div className="flex items-center gap-2">
                {/* v1.3.38: lonceng notifikasi DIHAPUS (permintaan pemilik) —
                    kabar tetap lewat heads-up/banner/toast & push Android */}
                {user.role === "CUSTOMER" ? (
                  /* Klik teks "Member" di kanan atas → buka kartu member lengkap
                     (saldo poin sengaja TIDAK ditampilkan di header — lihat di kartu) */
                  <button
                    onClick={() => setMemberOpen(true)}
                    aria-label="Buka kartu member"
                    className="press-effect flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-[10px] font-black uppercase tracking-wide text-orange-700 ring-1 ring-orange-200 transition hover:bg-orange-100 hover:ring-orange-300"
                  >
                    <Coins className="h-3 w-3" />
                    Member
                  </button>
                ) : (
                  <span className="rounded-full bg-orange-50 px-3 py-1 text-[10px] font-black uppercase tracking-wide text-orange-700 ring-1 ring-orange-200">
                    {isAdminRole(user.role) ? "Admin" : user.role === "CASHIER" ? "Kasir" : user.role === "COURIER" ? "Kurir" : "Staff"}
                  </span>
                )}
              </div>
            )}
          </div>
        </header>
      )}

      {/* ===== KONTEN DENGAN TRANSISI HALAMAN (gaya dari Motion Studio;
              tanpa konfigurasi → fade+slide lama yang sudah teruji) ===== */}
      <main
        className={cn(
          isFullS ? "" : "relative z-10 pb-nav-offset mx-auto max-w-xl"
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          {(() => {
            const anim = pageTransition ? pageTransitionAnim(pageTransition) : null;
            return (
              <motion.div
                key={effectiveView + (user ? user.id : "guest")}
                initial={
                  prefersReduced
                    ? false
                    : anim
                      ? anim.initial
                      : { opacity: 0, y: 16 }
                }
                animate={anim ? anim.animate : { opacity: 1, y: 0 }}
                exit={
                  prefersReduced
                    ? undefined
                    : anim
                      ? anim.exit
                      : { opacity: 0, y: -12 }
                }
                transition={anim ? anim.transition : { duration: 0.26, ease: "easeOut" }}
              >
                {renderView()}
              </motion.div>
            );
          })()}
        </AnimatePresence>
      </main>

      {/* ===== NAVIGASI BAWAH (fixed, selalu terlihat, aman dari area sistem HP) ===== */}
      {navVariant && user && (
        <BottomNav
          variant={navVariant}
          active={effectiveView}
          onSelect={go}
          pendingCount={countPending(orders)}
        />
      )}

      {/* ===== POPUP NOTIFIKASI TENGAH LAYAR ===== */}
      <CenterNotice />

      {/* ===== SUITE NOTIFIKASI IN-APP (v1.3.13): HEADS-UP atas + BANNER strip
             + TOAST — gaya ke-5 (POPUP tengah) tetap di CenterNotice;
             v1.3.38: gelembung melayang (FLOATING) dihapus atas permintaan
             pemilik; event dari NotifWatchers & PushBridge ===== */}
      {user && <NotifSuite user={user} />}

      {/* ===== WATCHER NOTIFIKASI MASUK (popup + suara khas AGSI) ===== */}
      {user && <AdminNewOrderWatcher user={user} />}
      {user && <CustomerNotifWatcher user={user} />}
      {/* Chat masuk: pelanggan (balasan CS) & admin (pesan pelanggan baru) */}
      {user && <ChatNotifWatcher user={user} />}

      {/* ===== PUSH FCM (jembatan token Android native + popup push saat app terbuka) ===== */}
      {user && <PushBridge user={user} />}
      <ErrorReporter />

      {/* ===== SINKRONISASI REAL-TIME (SSE — pesanan & chat segar ±1–2 detik
           di semua perangkat: web admin, kasir, pelanggan, kurir, aplikasi) ===== */}
      {user && <SyncBridge user={user} />}

      {/* ===== CHAT CS GLOBAL (popup notifikasi / tombol 💬 kartu pesanan admin) ===== */}
      {user && (
        <ChatSheet open={chatOpen} onClose={closeChat} user={user} targetUserId={chatTargetUserId} />
      )}

      {/* ===== GATE PERSETUJUAN SYARAT & KEBIJAKAN =====
          BLOCKING untuk pengguna yang belum menyetujui SALAH SATU dokumen
          (S&K Aplikasi atau Kebijakan Data) maupun versinya sudah lama. Tidak
          bisa ditutup sebelum memilih Setuju (lanjut) atau Tolak (keluar). */}
      {user && (!hasValidConsent(user) || !hasValidTerms(user)) && (
        <ConsentPopup user={user} onAccepted={handleUserUpdate} onDeclined={handleConsentDeclined} />
      )}

      {/* ===== POPUP WAJIB NOMOR HP (v1.3.51) =====
          Setelah kebijakan disetujui, akun tanpa nomor HP disambut popup
          pelengkapan (alasan "welcome"); PosView yang menemui transaksi
          terkunci membukanya kembali dengan peringatan (alasan "checkout"). */}
      {phonePopup && user && !user.phone && (
        <PhoneUpdatePopup
          user={user}
          alasan={phonePopup}
          onSaved={handleUserUpdate}
          onClose={() => setPhonePopup(null)}
        />
      )}

      {/* ===== KARTU MEMBER LENGKAP (barcode, poin, tukar voucher) ===== */}
      <MemberCardSheet
        open={memberOpen}
        onClose={() => setMemberOpen(false)}
        onPointsChange={handlePointsChange}
      />
    </div>
  );
}
