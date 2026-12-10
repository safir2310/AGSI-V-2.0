/**
 * GENERATOR PDF LAPORAN TANPA DEPENDENSI (v1.3.48) — permintaan pemilik:
 * "laporan yang sudah tercetak tidak dapat dibuka untuk aplikasi".
 * Sebelumnya laporan tersimpan sebagai file HTML — Android tidak punya
 * penampil HTML bawaan sehingga file di Unduhan/AGSI tak bisa dibuka, dan
 * dialog cetak HALAMAN (PrintManager atas halaman web) sering gagal karena
 * layanan Print Spooler dimatikan ROM (OPPO/realme/MIUI).
 *
 * Kini laporan menjadi PDF A4 SUNGGUHAN — pola sama dengan struk-pdf.ts:
 * PDF 1.4, font base-14 Courier & Courier-Bold (bawaan semua pembaca PDF,
 * TANPA embed font), semua teks dipaksa ASCII sehingga panjang string =
 * panjang byte (tabel xref dihitung langsung). Multi-halaman: rentang 90
 * hari dengan tabel harian bisa melewati satu halaman A4.
 *
 * PDF ini bisa:
 *  - dibuka langsung dari File Manager / kartu unduhan status bar,
 *  - dicetak ulang dari penampil PDF mana pun,
 *  - dicetak via dialog cetak sistem atas FILE PDF (AgsiNative.printPdf,
 *    jalur struk 1.3.28 — thermal 58/80 mm, Bluetooth, jaringan).
 */

import { STORE_ADDRESS, STORE_PHONE } from "@/lib/store-info";

/* ===== Tipe input — sama bentuk dengan ReportData di ReportsView ===== */
export type LaporanPdfInput = {
  summary: {
    revenueTotal: number;
    ordersTotal: number;
    completedCount: number;
    cancelledCount: number;
    avgOrder: number;
    customerCount: number;
  };
  daily: Array<{ label: string; revenue: number; orders: number }>;
  topProducts: Array<{ name: string; emoji: string; qty: number; revenue: number }>;
  statusCount: Record<string, number>;
  categoryRevenue: Array<{ name: string; value: number }>;
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: "Menunggu",
  PREPARING: "Dimasak",
  READY: "Siap",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
};

/* ===== Geometri kertas A4 (poin PDF) ===== */
const PW = 595;
const PH = 842;
const M = 48;
const RIGHT = PW - M;
const USABLE = PW - M * 2;

/** Lebar karakter Courier = 0,6 × ukuran font (definisi standar PDF) */
const charW = (size: number) => size * 0.6;
const textW = (s: string, size: number) => s.length * charW(size);
const lineH = (size: number) => Math.round(size * 1.45) + 1;

/** Nominal gaya Indonesia: "1.234.567" */
function fmtRp(n: number): string {
  return n.toLocaleString("id-ID");
}

/** Emoji/karakter non-ASCII → padanan ASCII (hilangkan bila tak ada) */
const ASCII_MAP: Record<string, string> = {
  "—": "-",
  "–": "-",
  "’": "'",
  "‘": "'",
  "“": '"',
  "”": '"',
  "›": ">",
  "×": "x",
  "…": "...",
};
function ascii(s: string): string {
  return s.replace(/[^\x20-\x7E]/g, (c) => ASCII_MAP[c] ?? "");
}

/** Escape string untuk tanda kurung PDF: \ ( ) */
function pdfStr(s: string): string {
  return ascii(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/** Pecah teks agar muat dalam `budget` pt Courier ukuran `size` */
function wrap(s: string, budget: number, size: number): string[] {
  const max = Math.max(6, Math.floor(budget / charW(size)));
  const words = ascii(s).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= max) cur += ` ${w}`;
    else {
      lines.push(cur);
      cur = w;
    }
    while (cur.length > max) {
      lines.push(cur.slice(0, max));
      cur = cur.slice(max);
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}

type Seg = { x: number; text: string; font: "F1" | "F2"; size: number };

const left = (text: string, size = 9, font: "F1" | "F2" = "F1"): Seg => ({
  x: M,
  text,
  font,
  size,
});
const right = (text: string, size = 9, font: "F1" | "F2" = "F1"): Seg => ({
  x: RIGHT - textW(text, size),
  text,
  font,
  size,
});
const center = (text: string, size = 9, font: "F1" | "F2" = "F1"): Seg => ({
  x: (PW - textW(text, size)) / 2,
  text,
  font,
  size,
});

/**
 * Bangun PDF laporan A4 — kembalikan STRING PDF MENTAH (murni ASCII,
 * panjang string = panjang byte). Pemanggil menyerahkannya ke
 * nativeSaveFileAuto (dikirim berkeping ke native) / nativePrintPdf.
 */
export function buildLaporanPdf(data: LaporanPdfInput, days: number): string {
  /* ===== Mesin layout multi-halaman ===== */
  const pages: string[][] = [];
  let cur: string[] = [];
  let y = PH - M;
  const newPage = () => {
    cur = [];
    y = PH - M;
    pages.push(cur);
  };
  newPage(); // halaman pertama (referensi sama dengan cur)
  const ensure = (h: number) => {
    if (y - h < M) newPage();
  };
  const put = (segs: Seg[]) => {
    const h = lineH(Math.max(9, ...segs.map((s) => s.size)));
    ensure(h);
    y -= h;
    for (const s of segs) {
      if (!s.text) continue;
      cur.push(
        `BT /${s.font} ${s.size} Tf ${s.x.toFixed(2)} ${y.toFixed(2)} Td (${pdfStr(s.text)}) Tj ET`,
      );
    }
  };
  const sep = (size = 9) => put([left("-".repeat(Math.floor(USABLE / charW(size))), size)]);
  const blank = () => put([left("", 6)]);
  const judul = (t: string) => put([left(t, 11, "F2")]);
  /** Baris "label ......... nilai" dengan pelipatan nilai panjang */
  const kv = (label: string, value: string, bold = false) => {
    const budget = USABLE - textW(label, 9) - 6;
    const chunks = wrap(value, budget, 9);
    chunks.forEach((c, i) =>
      put([left(i === 0 ? label : "", 9), right(c, 9, bold ? "F2" : "F1")]),
    );
  };

  /* ===== Kepala laporan ===== */
  put([center("AYAM GEPREK SAMBAL IJO", 13, "F2")]);
  for (const c of wrap(STORE_ADDRESS, USABLE, 8)) put([center(c, 8)]);
  put([center(`HP ${STORE_PHONE}`, 8)]);
  sep();
  put([center(`LAPORAN PENJUALAN - ${days} HARI TERAKHIR`, 12, "F2")]);
  const dicetak = new Date().toLocaleString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  put([center(`Dicetak: ${dicetak}`, 8)]);
  blank();

  /* ===== Ringkasan ===== */
  const s = data.summary;
  judul("RINGKASAN");
  kv("Pendapatan Total", `Rp ${fmtRp(s.revenueTotal)}`, true);
  kv("Rata-rata per Pesanan", `Rp ${fmtRp(s.avgOrder)}`);
  kv("Total Pesanan", String(s.ordersTotal));
  kv("Pesanan Selesai", String(s.completedCount));
  kv("Pesanan Dibatalkan", String(s.cancelledCount));
  kv("Pelanggan Terdaftar", String(s.customerCount));
  blank();

  /* ===== Status pesanan ===== */
  judul("STATUS PESANAN");
  for (const [st, n] of Object.entries(data.statusCount)) {
    kv(STATUS_LABELS[st] ?? st, String(n));
  }
  blank();

  /* ===== Pendapatan per kategori ===== */
  judul("PENDAPATAN PER KATEGORI");
  for (const c of data.categoryRevenue) {
    kv(c.name, `Rp ${fmtRp(c.value)}`);
  }
  blank();

  /* ===== Menu terlaris (maks 15) — kolom: Menu | Qty | Pendapatan ===== */
  judul("MENU TERLARIS");
  const QTY_X = M + 320; // kolom qty rata kanan pada x ini
  put([
    left("Menu", 9, "F2"),
    { x: QTY_X - textW("Qty", 9), text: "Qty", font: "F2", size: 9 },
    right("Pendapatan", 9, "F2"),
  ]);
  sep(8);
  for (const p of data.topProducts.slice(0, 15)) {
    const price = `Rp ${fmtRp(p.revenue)}`;
    const chunks = wrap(p.name, QTY_X - M - textW("999", 9) - 10, 9);
    chunks.forEach((c, i) =>
      put([
        left(i === 0 ? c : `  ${c}`, 9),
        i === 0
          ? { x: QTY_X - textW(String(p.qty), 9), text: String(p.qty), font: "F1", size: 9 }
          : { x: QTY_X - 1, text: "", font: "F1", size: 9 },
        right(i === 0 ? price : "", 9),
      ]),
    );
  }
  blank();

  /* ===== Penjualan harian — kolom: Tanggal | Pesanan | Pendapatan ===== */
  judul("PENJUALAN HARIAN");
  const ORD_X = M + 260; // kolom pesanan rata kanan pada x ini
  put([
    left("Tanggal", 9, "F2"),
    { x: ORD_X - textW("Pesanan", 9), text: "Pesanan", font: "F2", size: 9 },
    right("Pendapatan", 9, "F2"),
  ]);
  sep(8);
  for (const d of data.daily) {
    put([
      left(d.label, 9),
      {
        x: ORD_X - textW(String(d.orders), 9),
        text: String(d.orders),
        font: "F1",
        size: 9,
      },
      right(`Rp ${fmtRp(d.revenue)}`, 9),
    ]);
  }
  blank();
  sep(8);
  put([center("Dibuat otomatis oleh aplikasi AGSI", 8)]);
  put([center("PDF laporan siap dibuka & dicetak dari File Manager", 8)]);

  /* Halaman kosong di ekor (tak mungkin terisi) dibuang */
  if (pages.length > 1 && pages[pages.length - 1].length === 0) pages.pop();

  /* ===== Rakit objek PDF + tabel xref ===== */
  const K = pages.length;
  const f1Ref = 3 + K * 2;
  const f2Ref = 4 + K * 2;
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + i * 2} 0 R`).join(" ")}] /Count ${K} >>`,
  ];
  pages.forEach((ops, i) => {
    const stream = ops.join("\n");
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F1 ${f1Ref} 0 R /F2 ${f2Ref} 0 R >> >> /Contents ${4 + i * 2} 0 R >>`,
    );
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>");

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xrefPos = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  // String PDF mentah — murni ASCII, BUKAN base64 (hindari encode ganda).
  return out;
}
