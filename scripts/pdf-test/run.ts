/* Uji buildLaporanPdf: 7 hari (1 halaman) & 90 hari (multi-halaman).
 * Output: /tmp/laporan7.pdf, /tmp/laporan90.pdf — diperiksa pdftotext/pdfinfo. */
import { writeFileSync } from "node:fs";
import { buildLaporanPdf, type LaporanPdfInput } from "./laporan-pdf.ts";

const daily90 = Array.from({ length: 90 }, (_, i) => ({
  label: `${String((i % 30) + 1).padStart(2, "0")} Nov`,
  revenue: 150_000 + i * 7_500,
  orders: 8 + (i % 12),
}));

const data: LaporanPdfInput = {
  summary: {
    revenueTotal: 18_450_000,
    ordersTotal: 512,
    completedCount: 495,
    cancelledCount: 17,
    avgOrder: 36_035,
    customerCount: 138,
  },
  daily: daily90.slice(0, 7),
  topProducts: [
    { name: "Ayam Geprek Sambal Ijo Level 5", emoji: "🍗", qty: 214, revenue: 6_420_000 },
    { name: "Ayam Geprek Sambal Ijo Level 3 + Es Teh", emoji: "🍗", qty: 132, revenue: 3_960_000 },
    { name: "Nasi + Ayam Geprek Original", emoji: "🍚", qty: 98, revenue: 2_450_000 },
  ],
  statusCount: { COMPLETED: 495, CANCELLED: 17 },
  categoryRevenue: [
    { name: "Makanan", value: 15_300_000 },
    { name: "Minuman", value: 2_150_000 },
    { name: "Lainnya", value: 1_000_000 },
  ],
};

const data90: LaporanPdfInput = { ...data, daily: daily90 };

writeFileSync("/tmp/laporan7.pdf", buildLaporanPdf(data, 7), "latin1");
writeFileSync("/tmp/laporan90.pdf", buildLaporanPdf(data90, 90), "latin1");
console.log("ditulis: /tmp/laporan7.pdf & /tmp/laporan90.pdf");
