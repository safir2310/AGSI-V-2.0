/**
 * ai.ts — MESIN AI STUDIO (sisi klien, deterministik & bebas kuota).
 *
 * Lapisan:
 * 1. PARSER PROMPT bahasa Indonesia → jenis desain, tema warna, judul, sub.
 * 2. REKOMENDASI: layout, kombinasi warna, pasangan font.
 * 3. GENERATOR LATAR prosedural HD (gradasi + bentuk + bokeh sesuai kata
 *    kunci prompt) — menghasilkan gambar nyata untuk kanvas.
 * 4. AI EDIT instruksi bahasa Indonesia (applyAiInstruction): "ubah
 *    background menjadi orange premium…", "besarkan judul", "tambah badge
 *    diskon 30%", dsb — hanya mengubah bagian yang diminta, elemen lain
 *    DIPERTAHANKAN.
 *
 * NOTE: pembangkit gambar AI generatif via server (/api/studio/ai/image)
 * dipanggil dulu — bila tak tersedia, generator prosedural ini yang jalan.
 */
import { BRAND, THEMES } from "./brand";
import { forEachElement, uid, type Design, type StudioElement, type TextEl } from "./types";

export type PromptParse = {
  jenis: "promo" | "diskon" | "event" | "menu" | "grand-opening" | "umum";
  tema: string; // key THEMES
  judul: string;
  sub: string;
  kataKunci: string[];
};

const WARNA_MAP: { kata: string[]; tema: string }[] = [
  { kata: ["orange", "oranye", "premium orange", "khas agsi"], tema: "orange-premium" },
  { kata: ["hijau", "ijo", "sambal ijo", "segar"], tema: "sambal-ijo" },
  { kata: ["merah", "pedas"], tema: "pedas-merah" },
  { kata: ["gelap", "premium gelap", "mewah", "elegan"], tema: "premium-gelap" },
  { kata: ["putih", "bersih", "minimalis"], tema: "ijo-segar" },
];

export function parsePrompt(prompt: string): PromptParse {
  const p = prompt.toLowerCase();
  const kataKunci = p.split(/[^a-z0-9%]+/i).filter((k) => k.length > 2).slice(0, 12);
  let jenis: PromptParse["jenis"] = "umum";
  if (p.includes("diskon") || p.includes("promo") || p.includes("%")) jenis = "diskon";
  else if (p.includes("event") || p.includes("pesta") || p.includes("lomba") || p.includes("opening")) jenis = "event";
  else if (p.includes("menu") || p.includes("makanan")) jenis = "menu";
  if (p.includes("grand opening")) jenis = "grand-opening";
  const tema = WARNA_MAP.find((w) => w.kata.some((k) => p.includes(k)))?.tema ?? "orange-premium";
  const judul =
    jenis === "diskon"
      ? "PROMO SPESIAL HARI INI"
      : jenis === "event"
        ? "ACAM SPESIAL SAMBAL IJO".replace("ACAM", "PESTA")
        : jenis === "menu"
          ? "MENU FAVORIT KAMI"
          : jenis === "grand-opening"
            ? "GRAND OPENING"
            : "AYAM GEPREK SAMBAL IJO";
  const sub =
    jenis === "diskon"
      ? "Diskon hingga 40% untuk semua paket geprek"
      : jenis === "event"
        ? "Ada banyak hadiah menarik menanti"
        : "Pedasnya nampol, sambalnya segar!";
  return { jenis, tema, judul, sub, kataKunci };
}

/** Rekomendasi pasangan font utk jenis desain. */
export function suggestTypography(jenis: PromptParse["jenis"]): { judul: string; isi: string; alasan: string } {
  if (jenis === "menu" || jenis === "umum")
    return { judul: "Playfair Display", isi: "Merriweather", alasan: "Serif elegan memberi kesan katalog premium." };
  if (jenis === "event" || jenis === "grand-opening")
    return { judul: "Righteous", isi: "Poppins", alasan: "Font tampilan yang ramai cocok untuk momen meriah." };
  return { judul: "Bebas Neue", isi: "Poppins", alasan: "Judul tebal tinggi = hierarki jelas untuk promo cepat dibaca." };
}

/** Rekomendasi warna (5 tema) — utk panel AI. */
export function suggestColors() {
  return THEMES.map((t) => ({ key: t.key, name: t.name, colors: t.colors }));
}

/** Rekomendasi layout: posisi judul/badge/foto utk rasio kanvas saat ini. */
export function suggestLayouts(w: number, h: number): { name: string; desc: string }[] {
  const portrait = h > w;
  return [
    { name: "Hero Tengah", desc: portrait ? "Judul besar tengah, foto di bawah, CTA paling bawah" : "Judul kiri, foto kanan, CTA di bawah judul" },
    { name: "Badge Sudut", desc: "Konten di tengah, badge diskon menancap di pojok atas-kanan" },
    { name: "Split Vertikal", desc: portrait ? "Latar dibagi dua: panel warna kiri 40%, konten kanan" : "Panel warna penuh di kiri, foto besar di kanan" },
  ];
}

/** AI CAPTION & HEADLINE (bahasa Indonesia, sesuai jenis & produk). */
export function generateCaption(jenis: PromptParse["jenis"], produk = "Ayam Geprek Sambal Ijo"): {
  headline: string;
  sub: string;
  caption: string;
} {
  const r = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];
  if (jenis === "diskon")
    return {
      headline: r(["DISKON GILA-GILAAN!", "PROMO NAMPOL!", "HEMAT SAMPAI 40%!"]),
      sub: `Semua ${produk} — berlaku terbatas`,
      caption: `🔥 ${produk} lagi DISKON! Buruan sebelum kehabisan — pesan sekarang di AGSI! 🌶️ #ayamgeprek #promohariini`,
    };
  if (jenis === "event")
    return {
      headline: r(["PESTA PEDAS!", "ACARA SPESIAL!", "SAMPAI JUMPA!"]),
      sub: "Ada hadiah menarik untuk kamu",
      caption: `🎉 Jangan lewatkan acara seru di ${produk}! Datang, ikut lomba, bawa pulang hadiah! 🌶️`,
    };
  if (jenis === "menu")
    return {
      headline: "MENU PALING DICARI",
      sub: "Dibuat dadakan, disajikan hangat",
      caption: `🍽️ Menu andalan ${produk} — sambal ijo diulek dadakan. Mau level berapa pedasnya? 😋`,
    };
  return {
    headline: BRAND.name,
    sub: BRAND.tagline,
    caption: `${produk} — ${BRAND.tagline} Pesan sekarang, antar cepat! 🛵 #gepreksambalijo`,
  };
}

/**
 * GENERATOR LATAR prosedural HD — menggambar langsung ke canvas sesuai kata
 * kunci (geprek→oranye hangat, pedas→merah, segar→hijau, malam/mewah→gelap).
 * Hasil: dataURL gambar siap dipasang sbg latar.
 */
export function proceduralBackground(prompt: string, w: number, h: number): string {
  const p = prompt.toLowerCase();
  const palet = (() => {
    if (p.includes("hijau") || p.includes("ijo") || p.includes("segar")) return ["#14532D", "#16A34A", "#A7F3D0"];
    if (p.includes("merah") || p.includes("pedas") || p.includes("panas")) return ["#7F1D1D", "#DC2626", "#FCA5A5"];
    if (p.includes("gelap") || p.includes("malam") || p.includes("mewah") || p.includes("premium"))
      return ["#1C1917", "#292524", "#F59E0B"];
    if (p.includes("putih") || p.includes("bersih")) return ["#FFFFFF", "#FFF7ED", "#FDBA74"];
    return ["#7C2D12", "#EA580C", "#FDBA74"]; // default orange premium
  })();
  const cv = document.createElement("canvas");
  cv.width = Math.min(w, 1600);
  cv.height = Math.round((cv.width / w) * h);
  const ctx = cv.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, cv.width, cv.height);
  g.addColorStop(0, palet[0]);
  g.addColorStop(0.55, palet[1]);
  g.addColorStop(1, palet[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cv.width, cv.height);
  // lingkaran bokeh transparan
  let seed = prompt.length + 7;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  for (let i = 0; i < 14; i++) {
    const r = (0.06 + rnd() * 0.16) * cv.width;
    ctx.fillStyle = `rgba(255,255,255,${0.05 + rnd() * 0.12})`;
    ctx.beginPath();
    ctx.arc(rnd() * cv.width, rnd() * cv.height, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // garis diagonal aksen
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.lineWidth = cv.width * 0.02;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-cv.width * 0.2 + i * cv.width * 0.3, cv.height);
    ctx.lineTo(cv.width * 0.25 + i * cv.width * 0.3, 0);
    ctx.stroke();
  }
  return cv.toDataURL("image/jpeg", 0.9);
}

/** Terjemahkan prompt → instruksi latar (utk tombol "AI Buat Latar"). */
export function promptToBackground(prompt: string, w: number, h: number): string {
  return proceduralBackground(prompt, w, h);
}

/**
 * AI EDIT: jalankan instruksi bahasa Indonesia ATAS desain yang ada.
 * Mengembalikan desain BARU (salinan) + daftar perubahan (utk notifikasi).
 * Prinsip: hanya bagian yang diminta yang berubah.
 */
export function applyAiInstruction(design: Design, instruction: string): { design: Design; perubahan: string[] } {
  const d = JSON.parse(JSON.stringify(design)) as Design;
  const p = instruction.toLowerCase();
  const perubahan: string[] = [];
  const tema = WARNA_MAP.find((w) => w.kata.some((k) => p.includes(k)));

  // 1) latar: "ubah/ganti background/latar jadi X"
  if (/(ganti|ubah|tukar|jadikan).*(background|latar|belakang)/.test(p)) {
    if (tema) {
      d.bg = {
        kind: "gradient",
        color: tema.kata[0],
        gradient: { from: THEMES.find((t) => t.key === tema.tema)!.colors[0], to: THEMES.find((t) => t.key === tema.tema)!.colors[2], angle: 160 },
        src: null,
        opacity: 1,
      };
      perubahan.push(`Latar diganti gradasi tema ${THEMES.find((t) => t.key === tema.tema)!.name}`);
    } else {
      const hex = p.match(/#[0-9a-f]{6}/);
      if (hex) {
        d.bg = { kind: "color", color: hex[0], gradient: null, src: null, opacity: 1 };
        perubahan.push(`Latar diganti warna ${hex[0]}`);
      } else {
        d.bg.src = proceduralBackground(instruction, d.w, d.h);
        d.bg.kind = "image";
        perubahan.push("Latar diganti hasil generator pintar sesuai deskripsi");
      }
    }
  }

  // 2) skala teks: "besarkan teks/judul" / "kecilkan teks"
  const teksEls: TextEl[] = [];
  forEachElement(d.elements as StudioElement[], (e) => {
    if (e.type === "text") teksEls.push(e);
  });
  if (/(besarkan|perbesar|bikin besar)/.test(p) && teksEls.length) {
    const target = p.includes("judul") ? teksEls.slice().sort((a, b) => b.fontSize - a.fontSize)[0] : null;
    for (const t of teksEls) {
      if (target && t.id !== target.id) continue;
      t.fontSize = Math.round(t.fontSize * 1.25);
      t.width = Math.round(t.width * 1.25);
    }
    perubahan.push(target ? "Judul diperbesar 25%" : "Semua teks diperbesar 25%");
  }
  if (/(kecilkan|perkecil)/.test(p) && teksEls.length) {
    for (const t of teksEls) {
      t.fontSize = Math.max(12, Math.round(t.fontSize * 0.8));
      t.width = Math.round(t.width * 0.8);
    }
    perubahan.push("Teks diperkecil 20%");
  }

  // 3) tebal / font
  if (/(tebalkan|buat tebal|bold)/.test(p)) {
    for (const t of teksEls) t.bold = true;
    perubahan.push("Semua teks dijadikan tebal");
  }
  const fontMatch = p.match(/font\s+(?:menjadi|ke|jadi)?\s*([a-z\s]+)$/);
  if (fontMatch) {
    const nama = fontMatch[1].trim().replace(/\b\w/g, (c) => c.toUpperCase());
    for (const t of teksEls) t.fontFamily = nama;
    perubahan.push(`Font diganti ke ${nama}`);
  }

  // 4) warna teks: "ubah warna teks jadi putih/hijau/#hex"
  const warnaTeks = p.match(/warna\s*(teks|judul)?\s*(jadi|menjadi|ke|ke:)?\s*(putih|hijau|ijo|merah|orange|oranye|emas|kuning|hitam|#\w{6})/);
  if (warnaTeks) {
    const m: Record<string, string> = {
      putih: "#FFFFFF",
      hijau: BRAND.sambalIjo,
      ijo: BRAND.sambalIjo,
      merah: BRAND.redHot,
      orange: BRAND.orange,
      oranye: BRAND.orange,
      emas: BRAND.gold,
      kuning: BRAND.gold,
      hitam: BRAND.dark,
    };
    const hex = warnaTeks[3].startsWith("#") ? warnaTeks[3] : m[warnaTeks[3]] ?? BRAND.orange;
    const onlyJudul = p.includes("judul");
    for (const t of teksEls) {
      if (onlyJudul && t.fontSize < Math.max(...teksEls.map((x) => x.fontSize)) - 1) continue;
      t.fill = hex;
    }
    perubahan.push(`Warna ${onlyJudul ? "judul" : "teks"} diganti ${warnaTeks[3]}`);
  }

  // 5) tambah badge diskon: "tambah badge diskon 30%"
  const diskon = p.match(/diskon\s*(\d{1,2})\s*%/);
  if (diskon && /(tambah|buat|masukkan)/.test(p)) {
    const n = diskon[1];
    const w = Math.round(d.w * 0.34);
    const shape: StudioElement = {
      id: uid(),
      type: "shape",
      shape: "star",
      x: d.w - w - 20,
      y: 20,
      w,
      h: w,
      rot: 10,
      opacity: 1,
      fill: BRAND.redHot,
      fillGradient: null,
      stroke: "",
      strokeWidth: 0,
      cornerRadius: 8,
      sides: 8,
      innerRatio: 0.62,
      shadow: { color: "#00000055", blur: 18, offsetX: 0, offsetY: 6 },
      glow: null,
    };
    const label: TextEl = {
      id: uid(),
      type: "text",
      x: d.w - w - 20,
      y: w / 2 - 10,
      rot: 10,
      opacity: 1,
      text: `DISKON\n${n}%`,
      fontSize: Math.round(w / 4.2),
      fontFamily: "Anton",
      bold: true,
      italic: false,
      fill: "#FFFFFF",
      fillGradient: null,
      stroke: "",
      strokeWidth: 0,
      letterSpacing: 0,
      lineHeight: 1.0,
      align: "center",
      width: w,
      curve: null,
      bg: null,
      shadow: null,
      glow: null,
    };
    d.elements.push(shape, label);
    perubahan.push(`Badge diskon ${n}% ditambahkan di pojok kanan-atas`);
  }

  // 6) teks berputar/miring: "miringkan judul"
  if (/(miringkan|putarkan|rotate)/.test(p)) {
    const target = teksEls.slice().sort((a, b) => b.fontSize - a.fontSize)[0];
    if (target) {
      target.rot = (target.rot + 6) % 360;
      perubahan.push("Judul dimiringkan 6°");
    }
  }

  // 7) ganti kata: "ubah teks X menjadi Y"
  const ganti = p.match(/ganti\s*(?:teks|judul)?\s*[\"'](.+?)[\"']\s*(?:menjadi|jadi)\s*[\"'](.+?)[\"']/);
  if (ganti) {
    forEachElement(d.elements as StudioElement[], (e) => {
      if (e.type === "text" && e.text.toLowerCase().includes(ganti[1].toLowerCase())) {
        e.text = e.text.replace(new RegExp(ganti[1], "i"), ganti[2]);
      }
    });
    perubahan.push(`Teks "${ganti[1]}" → "${ganti[2]}"`);
  }

  if (perubahan.length === 0) {
    // tidak ada instruksi dikenali → sarankan perbaikan umum yang aman
    perubahan.push("Instruksi belum dikenali — coba: 'ubah background jadi hijau', 'besarkan judul', 'tambah badge diskon 30%', 'ganti teks \"PROMO\" jadi \"HEMAT\"'.");
  }
  return { design: d, perubahan };
}
