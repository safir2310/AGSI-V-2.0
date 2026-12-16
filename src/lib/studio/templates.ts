/**
 * templates.ts — 13 TEMPLATE PREMIUM siap edit AGSI POSTER & BANNER STUDIO.
 * Setiap build() menghasilkan desain JSON BARU (elemen terpisah, semua bisa
 * diedit: teks, bentuk, badge) — memakai Brand Kit AGSI.
 */
import { BRAND, THEMES } from "./brand";
import { uid, type Design, type ImageEl, type ShapeEl, type StudioTemplate, type TextEl } from "./types";

const theme = (key: string) => THEMES.find((t) => t.key === key)!.colors;

function teks(p: Partial<TextEl> & { text: string; x: number; y: number }): TextEl {
  return {
    id: uid(),
    type: "text",
    rot: 0,
    opacity: 1,
    fontSize: 48,
    fontFamily: "Poppins",
    bold: true,
    italic: false,
    fill: BRAND.dark,
    fillGradient: null,
    stroke: "",
    strokeWidth: 0,
    letterSpacing: 0,
    lineHeight: 1.15,
    align: "center",
    width: 800,
    curve: null,
    bg: null,
    shadow: null,
    glow: null,
    ...p,
  } as TextEl;
}

function bentuk(p: Partial<ShapeEl> & { x: number; y: number; w: number; h: number }): ShapeEl {
  return {
    id: uid(),
    type: "shape",
    shape: "rect",
    rot: 0,
    opacity: 1,
    fill: BRAND.orange,
    fillGradient: null,
    stroke: "",
    strokeWidth: 0,
    cornerRadius: 24,
    sides: 5,
    innerRatio: 0.4,
    shadow: null,
    glow: null,
    ...p,
  } as ShapeEl;
}

/** Placeholder foto produk (bingkai + petunjuk) — bisa diganti unggahan. */
function kotakFoto(x: number, y: number, w: number, h: number): ShapeEl {
  return bentuk({
    x,
    y,
    w,
    h,
    fill: BRAND.orangeSoft,
    stroke: BRAND.orange,
    strokeWidth: 3,
    cornerRadius: 32,
  });
}

function labelTengah(x: number, y: number, w: number, h: number, text: string, color: string = BRAND.orange): TextEl {
  return teks({ text, x, y: y + h / 2 - 16, width: w, fontSize: Math.max(18, Math.round(h / 6)), fill: color });
}

function bgGrad(w: number, h: number, from: string, to: string): Design {
  return {
    w,
    h,
    bg: { kind: "gradient", color: from, gradient: { from, to, angle: 160 }, src: null, opacity: 1 },
    elements: [],
  };
}

export const TEMPLATES: StudioTemplate[] = [
  {
    id: "ig-post",
    name: "Poster Promo Instagram 1:1",
    category: "Instagram",
    premium: false,
    w: 1080,
    h: 1080,
    build: () => {
      const d = bgGrad(1080, 1080, "#FFF7ED", "#FFEDD5");
      d.elements = [
        bentuk({ x: -40, y: -60, w: 420, h: 420, shape: "ellipse", fill: BRAND.orange, opacity: 0.16 }),
        bentuk({ x: 760, y: 760, w: 380, h: 380, shape: "ellipse", fill: BRAND.sambalIjo, opacity: 0.14 }),
        teks({ text: "PROMO SPESIAL", x: 90, y: 110, width: 900, fontSize: 44, letterSpacing: 6, fill: BRAND.sambalIjo }),
        teks({ text: "AYAM GEPREK\nSAMBAI IJO", x: 40, y: 190, width: 1000, fontSize: 108, fontFamily: "Bebas Neue", fill: BRAND.orangeDeep, lineHeight: 1.02 }),
        kotakFoto(190, 480, 700, 360),
        labelTengah(190, 480, 700, 360, "📷 Foto Produk"),
        bentuk({ x: 320, y: 880, w: 440, h: 110, fill: BRAND.orange, cornerRadius: 55 }),
        teks({ text: "MULAI Rp 15.000", x: 320, y: 915, width: 440, fontSize: 40, fill: "#FFFFFF" }),
        teks({ text: BRAND.name, x: 90, y: 1010, width: 900, fontSize: 26, fill: "#9A3412" }),
      ];
      return d;
    },
  },
  {
    id: "ig-story",
    name: "Instagram Story 9:16",
    category: "Instagram",
    premium: false,
    w: 1080,
    h: 1920,
    build: () => {
      const d = bgGrad(1080, 1920, "#14532D", "#16A34A");
      d.elements = [
        bentuk({ x: 90, y: 160, w: 900, h: 520, fill: "#FFFFFF", cornerRadius: 48, opacity: 0.94 }),
        teks({ text: "HIIT! GEPEK KEJU", x: 120, y: 230, width: 840, fontSize: 76, fontFamily: "Oswald", fill: BRAND.sambalIjoDeep }),
        teks({ text: "Level pedas bisa dipilih\nsambal ijo asli buatan dapur", x: 120, y: 360, width: 840, fontSize: 40, bold: false, fill: "#374151", lineHeight: 1.4 }),
        kotakFoto(240, 480, 600, 160),
        labelTengah(240, 480, 600, 160, "📷 Foto Menu"),
        bentuk({ x: 240, y: 1320, w: 600, h: 130, fill: BRAND.orange, cornerRadius: 65 }),
        teks({ text: "PESAN SEKARANG", x: 240, y: 1365, width: 600, fontSize: 44, letterSpacing: 2 }),
        teks({ text: "👉 geser ke atas untuk memesan", x: 190, y: 1520, width: 700, fontSize: 34, bold: false, fill: "#D1FAE5" }),
        teks({ text: BRAND.name, x: 190, y: 1800, width: 700, fontSize: 30, fill: "#ECFDF5" }),
      ];
      return d;
    },
  },
  {
    id: "reels-cover",
    name: "Reels Cover 9:16",
    category: "Instagram",
    premium: false,
    w: 1080,
    h: 1920,
    build: () => {
      const d = bgGrad(1080, 1920, "#7C2D12", "#EA580C");
      d.elements = [
        teks({ text: "PEDASNYA\nNAMPOL!", x: 90, y: 560, width: 900, fontSize: 150, fontFamily: "Anton", fill: "#FFFFFF", lineHeight: 1.0, stroke: "#7C2D12", strokeWidth: 2 }),
        teks({ text: "ayam geprek sambal ijo", x: 90, y: 950, width: 900, fontSize: 48, fontFamily: "Pacifico", bold: false, fill: "#FDE68A" }),
        kotakFoto(290, 1180, 500, 300),
        labelTengah(290, 1180, 500, 300, "📷 Foto Ayam", BRAND.orangeDeep),
        teks({ text: BRAND.short + " • REELS", x: 90, y: 1760, width: 900, fontSize: 34, letterSpacing: 8, fill: "#FFEDD5" }),
      ];
      return d;
    },
  },
  {
    id: "banner-landscape",
    name: "Banner Landscape 16:9",
    category: "Banner",
    premium: false,
    w: 1920,
    h: 1080,
    build: () => {
      const d = bgGrad(1920, 1080, "#FFFBEB", "#FDE68A");
      d.elements = [
        bentuk({ x: 0, y: 0, w: 700, h: 1080, fill: BRAND.orange }),
        teks({ text: BRAND.short, x: 60, y: 120, width: 560, fontSize: 96, fontFamily: "Righteous", fill: "#FFFFFF" }),
        teks({ text: "AYAM GEPREK\nSAMBAI IJO", x: 60, y: 280, width: 600, fontSize: 88, fontFamily: "Bebas Neue", fill: "#FFF7ED", lineHeight: 1.05 }),
        teks({ text: BRAND.tagline, x: 60, y: 520, width: 580, fontSize: 36, bold: false, fill: "#FFEDD5" }),
        bentuk({ x: 60, y: 640, w: 420, h: 110, fill: BRAND.sambalIjo, cornerRadius: 55 }),
        teks({ text: "GRATIS ANTAR", x: 60, y: 675, width: 420, fontSize: 42 }),
        kotakFoto(820, 120, 980, 560),
        labelTengah(820, 120, 980, 560, "📷 Foto Produk", BRAND.orangeDeep),
        teks({ text: "PROMO HARI INI — BELI 2 GRATIS 1", x: 820, y: 740, width: 980, fontSize: 56, fill: BRAND.orangeDeep }),
        teks({ text: "Berlaku terbatas • Cabut di kasir • Jl. Contoh No. 123, Jakarta", x: 820, y: 850, width: 980, fontSize: 30, bold: false, fill: "#57534E" }),
      ];
      return d;
    },
  },
  {
    id: "spanduk",
    name: "Spanduk Digital 2:1",
    category: "Banner",
    premium: false,
    w: 2000,
    h: 1000,
    build: () => {
      const d = bgGrad(2000, 1000, "#1C1917", "#292524");
      d.elements = [
        bentuk({ x: 60, y: 60, w: 1880, h: 880, fill: "rgba(0,0,0,0)", stroke: BRAND.gold, strokeWidth: 6, cornerRadius: 36 }),
        teks({ text: "GRAND OPENING", x: 100, y: 170, width: 1800, fontSize: 60, letterSpacing: 14, fill: BRAND.gold }),
        teks({ text: BRAND.name, x: 100, y: 280, width: 1800, fontSize: 110, fontFamily: "Bebas Neue", fill: "#FFFFFF" }),
        teks({ text: "Diskon 25% untuk semua menu • 1–7 setiap bulan", x: 100, y: 480, width: 1800, fontSize: 44, bold: false, fill: "#E7E5E4" }),
        bentuk({ x: 700, y: 620, w: 600, h: 120, fill: BRAND.orange, cornerRadius: 60 }),
        teks({ text: "PESAN: 0812-XXXX-XXXX", x: 700, y: 660, width: 600, fontSize: 40 }),
        teks({ text: BRAND.tagline, x: 100, y: 820, width: 1800, fontSize: 36, fontFamily: "Pacifico", bold: false, fill: BRAND.sambalIjo }),
      ];
      return d;
    },
  },
  {
    id: "flyer",
    name: "Flyer A4",
    category: "Cetak",
    premium: true,
    w: 1240,
    h: 1754,
    build: () => {
      const d = bgGrad(1240, 1754, "#FFFFFF", "#FFF7ED");
      d.elements = [
        bentuk({ x: 70, y: 70, w: 1100, h: 380, fill: BRAND.orange, cornerRadius: 40 }),
        teks({ text: "MENU FAVORIT\nHARGA TETAP", x: 120, y: 150, width: 1000, fontSize: 84, fontFamily: "Oswald", fill: "#FFFFFF", lineHeight: 1.1 }),
        teks({ text: "Ayam geprek sambal ijo asli — level pedas 1–10", x: 120, y: 380, width: 1000, fontSize: 34, bold: false, fill: "#FFEDD5" }),
        kotakFoto(320, 520, 600, 400),
        labelTengah(320, 520, 600, 400, "📷 Foto Ayam"),
        teks({ text: "PAKET HEMAT Rp 20.000", x: 120, y: 1010, width: 1000, fontSize: 60, fill: BRAND.sambalIjoDeep }),
        teks({ text: "Nasi + ayam geprek + es teh manis\nGratis antar min. Rp 30.000", x: 120, y: 1110, width: 1000, fontSize: 36, bold: false, fill: "#44403C", lineHeight: 1.5 }),
        bentuk({ x: 320, y: 1330, w: 600, h: 120, fill: BRAND.sambalIjo, cornerRadius: 60 }),
        teks({ text: "PESAN SEKARANG", x: 320, y: 1372, width: 600, fontSize: 44 }),
        teks({ text: "📞 0812-XXXX-XXXX   📍 Jl. Contoh No. 123, Jakarta", x: 120, y: 1540, width: 1000, fontSize: 30, bold: false, fill: "#78716C" }),
      ];
      return d;
    },
  },
  {
    id: "brosur",
    name: "Brosur Bifold",
    category: "Cetak",
    premium: true,
    w: 1400,
    h: 1000,
    build: () => {
      const d = bgGrad(1400, 1000, "#ECFDF5", "#D1FAE5");
      d.elements = [
        bentuk({ x: 690, y: 60, w: 650, h: 880, fill: "#FFFFFF", cornerRadius: 40, opacity: 0.9 }),
        teks({ text: "KENAPA GEPEK KAMI?", x: 740, y: 120, width: 550, fontSize: 44, fill: BRAND.sambalIjoDeep }),
        teks({ text: "🌶️  Sambal ijo diulek dadakan\n🍗  Ayam segar tiap pagi\n🛵  Antar cepat & hangat\n💯  Level pedas 1–10", x: 740, y: 220, width: 560, fontSize: 36, bold: false, align: "left", lineHeight: 1.8, fill: "#1F2937" }),
        kotakFoto(90, 160, 520, 380),
        labelTengah(90, 160, 520, 380, "📷 Foto Dapur"),
        teks({ text: "DAPUR SAMBAL IJO", x: 90, y: 600, width: 520, fontSize: 54, fill: BRAND.orangeDeep }),
        teks({ text: "Setiap porsi dibuat saat dipesan", x: 90, y: 690, width: 520, fontSize: 30, bold: false, fill: "#57534E" }),
        bentuk({ x: 740, y: 640, w: 550, h: 110, fill: BRAND.orange, cornerRadius: 55 }),
        teks({ text: "KUNJUNGI OUTLET KAMI", x: 740, y: 677, width: 550, fontSize: 38 }),
      ];
      return d;
    },
  },
  {
    id: "menu",
    name: "Menu Restoran",
    category: "Cetak",
    premium: true,
    w: 1240,
    h: 1754,
    build: () => {
      const d = bgGrad(1240, 1754, "#FFF8F1", "#FFEDD5");
      d.elements = [
        teks({ text: "MENU KAMI", x: 120, y: 100, width: 1000, fontSize: 72, fontFamily: "Playfair Display", fill: BRAND.orangeDeep }),
        bentuk({ x: 470, y: 200, w: 300, h: 8, fill: BRAND.sambalIjo, cornerRadius: 4 }),
        teks({ text: "GEPEK PAKET      Rp 15.000\nGEPEK KEJU        Rp 20.000\nGEPEK MOZZARELLA  Rp 25.000\nES TEH JUMBO     Rp 5.000", x: 120, y: 280, width: 1000, fontSize: 40, bold: false, align: "left", lineHeight: 2.0, fill: "#292524" }),
        kotakFoto(370, 700, 500, 340),
        labelTengah(370, 700, 500, 340, "📷 Foto Paket"),
        teks({ text: "COMBO KELUARGA", x: 120, y: 1130, width: 1000, fontSize: 48, fill: BRAND.sambalIjoDeep }),
        teks({ text: "4 paket geprek + 4 es teh\nHANYA Rp 55.000", x: 120, y: 1210, width: 1000, fontSize: 36, bold: false, fill: "#57534E", lineHeight: 1.6 }),
        teks({ text: BRAND.name + " — buka 09.00–22.00", x: 120, y: 1600, width: 1000, fontSize: 28, bold: false, fill: "#A8A29E" }),
      ];
      return d;
    },
  },
  {
    id: "banner-promo",
    name: "Banner Promo Web 1200×628",
    category: "Banner",
    premium: false,
    w: 1200,
    h: 628,
    build: () => {
      const d = bgGrad(1200, 628, BRAND.orange, BRAND.orangeDeep);
      d.elements = [
        teks({ text: "BELI 2 GRATIS 1", x: 60, y: 120, width: 640, fontSize: 78, fontFamily: "Anton", fill: "#FFFFFF" }),
        teks({ text: "setiap Jumat hanya di AGSI", x: 60, y: 260, width: 640, fontSize: 36, bold: false, fill: "#FFEDD5" }),
        bentuk({ x: 60, y: 380, w: 420, h: 100, fill: BRAND.sambalIjo, cornerRadius: 50 }),
        teks({ text: "KLAIM PROMO", x: 60, y: 412, width: 420, fontSize: 40 }),
        kotakFoto(760, 90, 380, 448),
        labelTengah(760, 90, 380, 448, "📷 Foto", BRAND.orangeDeep),
      ];
      return d;
    },
  },
  {
    id: "poster-diskon",
    name: "Poster Diskon 4:5",
    category: "Promo",
    premium: false,
    w: 1080,
    h: 1350,
    build: () => {
      const d = bgGrad(1080, 1350, "#FEF2F2", "#FECACA");
      d.elements = [
        bentuk({ x: 340, y: 140, w: 400, h: 400, shape: "star", fill: BRAND.redHot, sides: 8, innerRatio: 0.62, rot: 8 }),
        teks({ text: "DISKON\n40%", x: 340, y: 250, width: 400, fontSize: 92, fontFamily: "Anton", fill: "#FFFFFF", lineHeight: 1.0 }),
        teks({ text: "HARI INI SAJA!", x: 90, y: 620, width: 900, fontSize: 64, fontFamily: "Oswald", fill: "#991B1B" }),
        teks({ text: "Semua paket geprek & minuman\n(jual cepat — stok terbatas)", x: 90, y: 730, width: 900, fontSize: 36, bold: false, fill: "#7F1D1D", lineHeight: 1.5 }),
        kotakFoto(240, 880, 600, 320),
        labelTengah(240, 880, 600, 320, "📷 Foto Promo"),
        bentuk({ x: 290, y: 1240, w: 500, h: 100, fill: BRAND.redHot, cornerRadius: 50 }),
        teks({ text: "COPON: PEDAS40", x: 290, y: 1272, width: 500, fontSize: 40 }),
      ];
      return d;
    },
  },
  {
    id: "poster-event",
    name: "Poster Event",
    category: "Promo",
    premium: true,
    w: 1080,
    h: 1350,
    build: () => {
      const d = bgGrad(1080, 1350, "#1C1917", "#7C2D12");
      d.elements = [
        teks({ text: "PESTA SAMBAL", x: 90, y: 220, width: 900, fontSize: 96, fontFamily: "Righteous", fill: BRAND.gold }),
        teks({ text: "Makan gratis buat 12 pemenang\nlomba pedas level 10!", x: 90, y: 380, width: 900, fontSize: 38, bold: false, fill: "#E7E5E4", lineHeight: 1.5 }),
        teks({ text: "SABTU • 19.00 WIB", x: 90, y: 560, width: 900, fontSize: 52, letterSpacing: 4, fill: "#FFFFFF" }),
        kotakFoto(240, 700, 600, 380),
        labelTengah(240, 700, 600, 380, "📷 Foto Event", BRAND.gold),
        bentuk({ x: 290, y: 1160, w: 500, h: 110, fill: BRAND.orange, cornerRadius: 55 }),
        teks({ text: "DAFTAR GRATIS", x: 290, y: 1198, width: 500, fontSize: 44 }),
      ];
      return d;
    },
  },
  {
    id: "kartu-member",
    name: "Kartu Member",
    category: "Brand",
    premium: false,
    w: 1000,
    h: 600,
    build: () => {
      const d = bgGrad(1000, 600, "#292524", "#1C1917");
      d.elements = [
        bentuk({ x: 30, y: 30, w: 940, h: 540, fill: "rgba(0,0,0,0)", stroke: BRAND.gold, strokeWidth: 4, cornerRadius: 32 }),
        teks({ text: "KARTU MEMBER", x: 70, y: 90, width: 640, fontSize: 34, letterSpacing: 8, fill: BRAND.gold }),
        teks({ text: BRAND.name, x: 70, y: 160, width: 700, fontSize: 52, fontFamily: "Bebas Neue", fill: "#FFFFFF" }),
        teks({ text: "No. Anggota: AGSI-000123", x: 70, y: 300, width: 640, fontSize: 34, bold: false, align: "left", fill: "#D6D3D1" }),
        teks({ text: "Poin: 240 • Level: Emas", x: 70, y: 360, width: 640, fontSize: 30, bold: false, align: "left", fill: BRAND.gold }),
        {
          id: uid(),
          type: "qr",
          x: 730,
          y: 300,
          rot: 0,
          opacity: 1,
          data: "https://agsi.id/member/000123",
          size: 190,
          fg: "#1C1917",
          bg: "#FFFFFF",
          shadow: null,
          glow: null,
        } as import("./types").QrEl,
        teks({ text: "Tunjukkan kartu ini di kasir", x: 70, y: 460, width: 640, fontSize: 24, bold: false, align: "left", fill: "#A8A29E" }),
      ];
      return d;
    },
  },
  {
    id: "logo-branding",
    name: "Logo & Branding",
    category: "Brand",
    premium: true,
    w: 800,
    h: 800,
    build: () => {
      const d = bgGrad(800, 800, "#FFFFFF", "#FFF7ED");
      d.elements = [
        bentuk({ x: 200, y: 130, w: 400, h: 400, shape: "ellipse", fill: BRAND.orange, fillGradient: { from: BRAND.orange, to: BRAND.orangeDeep, angle: 135 } }),
        teks({ text: "AGSI", x: 200, y: 280, width: 400, fontSize: 120, fontFamily: "Archivo Black", fill: "#FFFFFF" }),
        teks({ text: BRAND.name, x: 40, y: 590, width: 720, fontSize: 34, fill: BRAND.orangeDeep }),
        teks({ text: BRAND.tagline, x: 40, y: 660, width: 720, fontSize: 26, fontFamily: "Pacifico", bold: false, fill: BRAND.sambalIjo }),
      ];
      return d;
    },
  },
];

/** Ukuran ekspor siap pakai (permintaan owner) + custom. */
export const EXPORT_SIZES: { label: string; w: number; h: number; premium: boolean }[] = [
  { label: "1080 × 1080", w: 1080, h: 1080, premium: false },
  { label: "1080 × 1920", w: 1080, h: 1920, premium: false },
  { label: "1920 × 1080", w: 1920, h: 1080, premium: false },
  { label: "2000 × 1000", w: 2000, h: 1000, premium: true },
  { label: "3000 × 1500", w: 3000, h: 1500, premium: true },
  { label: "2K (2048 panjang)", w: 2048, h: 0, premium: true },
  { label: "4K (4096 panjang)", w: 4096, h: 0, premium: true },
  { label: "8K (7680 panjang)", w: 7680, h: 0, premium: true },
];

export { theme as temaWarna };
