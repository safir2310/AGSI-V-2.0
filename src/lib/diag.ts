/**
 * DIAGNOSTIK KETUKAN DI APLIKASI (perbaikan "klik tab Cetak Struk/Laporan
 * tidak ada reaksi", laporan pemilik Des 2026): ketukan & pergantian
 * tampilan dilaporkan ke /api/client-error HANYA di dalam aplikasi Android
 * (UA AGSIAndroidApp) — web biasa tidak melaporkan apa pun supaya log
 * tetap bersih. Maksimal 1 laporan per 2 detik per jenis agar log tidak
 * banjir. Bila pemilik masih merasa tab mati, log ini menjelaskan apakah
 * ketukan sampai ke React (state berganti) atau tidak sama sekali.
 */
const last: Record<string, number> = {};

export function reportTap(detail: string) {
  try {
    if (!navigator.userAgent.includes("AGSIAndroidApp")) return;
    const now = Date.now();
    if (now - (last[detail] ?? 0) < 2000) return;
    last[detail] = now;
    void fetch("/api/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ detail, url: location.href }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* diagnostik tidak boleh pernah melempar */
  }
}
