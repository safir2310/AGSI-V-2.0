/**
 * brand.ts — BRAND KIT AGSI: warna identitas, 5 tema preset, pustaka font,
 * logo, dan aset identitas restoran. Dipakai template, panel Brand Kit, dan
 * mesin AI studio.
 */

export const BRAND = {
  name: "AYAM GEPREK SAMBAL IJO",
  short: "AGSI",
  tagline: "Pedasnya Nampol, Sambalnya Segar!",
  /** Warna utama orange (identitas aplikasi) */
  orange: "#EA580C",
  orangeDeep: "#C2410C",
  orangeSoft: "#FFF7ED",
  /** Aksen putih */
  white: "#FFFFFF",
  cream: "#FFF8F1",
  /** Sambal ijo — aksen hijau */
  sambalIjo: "#16A34A",
  sambalIjoDeep: "#15803D",
  /** Pedas */
  redHot: "#DC2626",
  dark: "#1C1917",
  gold: "#F59E0B",
} as const;

export type BrandTheme = {
  key: string;
  name: string;
  /** [latar, teks utama, aksen, aksen-2, kartu] */
  colors: [string, string, string, string, string];
};

/** 5 tema preset Brand Kit (permintaan: Sambal Ijo, Pedas Merah, Ijo Segar,
 *  Premium Gelap, Orange Premium). */
export const THEMES: BrandTheme[] = [
  {
    key: "sambal-ijo",
    name: "Sambal Ijo",
    colors: ["#F0FDF4", "#14532D", "#16A34A", "#EA580C", "#FFFFFF"],
  },
  {
    key: "pedas-merah",
    name: "Pedas Merah",
    colors: ["#FEF2F2", "#7F1D1D", "#DC2626", "#F59E0B", "#FFFFFF"],
  },
  {
    key: "ijo-segar",
    name: "Ijo Segar",
    colors: ["#ECFDF5", "#064E3B", "#10B981", "#FDE047", "#FFFFFF"],
  },
  {
    key: "premium-gelap",
    name: "Premium Gelap",
    colors: ["#1C1917", "#FAFAF9", "#F59E0B", "#EA580C", "#292524"],
  },
  {
    key: "orange-premium",
    name: "Orange Premium",
    colors: ["#FFF7ED", "#7C2D12", "#EA580C", "#FBBF24", "#FFFFFF"],
  },
];

/** Pustaka font — dimuat lewat Google Fonts (link di layout) + fallback
 *  sistem. setiap anggota: [namaCSS, kategori, premium?] */
export const FONTS: { name: string; category: string; premium: boolean }[] = [
  { name: "Poppins", category: "Modern", premium: false },
  { name: "Bebas Neue", category: "Judul Tebal", premium: false },
  { name: "Oswald", category: "Judul Tebal", premium: false },
  { name: "Anton", category: "Judul Tebal", premium: true },
  { name: "Playfair Display", category: "Elegan", premium: true },
  { name: "Lobster", category: "Klasik", premium: false },
  { name: "Pacifico", category: "Klasik", premium: true },
  { name: "Righteous", category: "Modern", premium: true },
  { name: "Archivo Black", category: "Judul Tebal", premium: true },
  { name: "Merriweather", category: "Serif", premium: false },
  { name: "Roboto", category: "Bodi", premium: false },
  { name: "Inter", category: "Bodi", premium: false },
];

/** Daftar lengkap utk <link> Google Fonts di layout — satu kali muat. */
export const FONT_LINK_HREF =
  "https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700;800&family=Bebas+Neue&family=Oswald:wght@400;600;700&family=Anton&family=Playfair+Display:ital,wght@0,700;0,900;1,700&family=Lobster&family=Pacifico&family=Righteous&family=Archivo+Black&family=Merriweather:wght@700&family=Roboto:wght@400;700&family=Inter:wght@400;700&display=swap";

/** Pastikan font siap digambar ke canvas (sebelum render/ekspor). */
export async function ensureFontsLoaded(names: string[]): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  const jobs: Promise<unknown>[] = [];
  for (const n of names) {
    for (const w of [400, 700]) {
      try {
        jobs.push(document.fonts.load(`${w} 32px "${n}"`));
      } catch {
        /* font tidak terdaftar — fallback sistem */
      }
    }
  }
  await Promise.allSettled(jobs);
  try {
    await document.fonts.ready;
  } catch {
    /* ignore */
  }
}

/** URL logo AGSI (SVG publik, same-origin — aman untuk canvas & ekspor). */
export const LOGO_URL = "/logo.svg";

/** Sticker emoji — selalu ter-render di semua perangkat, vektor-sharp saat
 *  ekspor (digambar sbg teks). Kategori food/promo/dasar. */
export const STICKERS: { emoji: string; label: string }[] = [
  { emoji: "🍗", label: "Ayam" },
  { emoji: "🌶️", label: "Cabai" },
  { emoji: "🔥", label: "Api" },
  { emoji: "🍚", label: "Nasi" },
  { emoji: "🥤", label: "Minuman" },
  { emoji: "🍔", label: "Burger" },
  { emoji: "🧅", label: "Bawang" },
  { emoji: "🥬", label: "Sayur" },
  { emoji: "💰", label: "Hemat" },
  { emoji: "🏷️", label: "Tag" },
  { emoji: "🎁", label: "Hadiah" },
  { emoji: "⭐", label: "Bintang" },
  { emoji: "❤️", label: "Suka" },
  { emoji: "✅", label: "Cek" },
  { emoji: "📞", label: "Telepon" },
  { emoji: "📍", label: "Lokasi" },
  { emoji: "⏰", label: "Jam" },
  { emoji: "🛵", label: "Antar" },
  { emoji: "🎉", label: "Pesta" },
  { emoji: "📣", label: "Teriak" },
  { emoji: "👨‍🍳", label: "Koki" },
  { emoji: "🛒", label: "Keranjang" },
  { emoji: "💯", label: "Seratus" },
  { emoji: "🥳", label: "Pesta 2" },
];

/** Badge diskon & label promo & CTA — preset siap pakai (bentuk + teks). */
export const PROMO_PRESETS: {
  key: string;
  label: string;
  premium: boolean;
  /** teks default, bentuk latar, warna */
  make: (t: { text: string }) => { bg: string; fg: string; shape: string; text: string };
}[] = [
  {
    key: "diskon",
    label: "Badge Diskon",
    premium: false,
    make: (t) => ({ bg: BRAND.redHot, fg: "#FFFFFF", shape: "star", text: t.text || "DISKON 30%" }),
  },
  {
    key: "gratis-antar",
    label: "Label Gratis Antar",
    premium: false,
    make: (t) => ({ bg: BRAND.sambalIjo, fg: "#FFFFFF", shape: "rect", text: t.text || "GRATIS ANTAR" }),
  },
  {
    key: "best-seller",
    label: "Best Seller",
    premium: false,
    make: (t) => ({ bg: BRAND.gold, fg: "#7C2D12", shape: "ellipse", text: t.text || "BEST SELLER" }),
  },
  {
    key: "promo",
    label: "Label Promo",
    premium: true,
    make: (t) => ({ bg: BRAND.orange, fg: "#FFFFFF", shape: "rect", text: t.text || "PROMO SPESIAL" }),
  },
  {
    key: "baru",
    label: "Baru!",
    premium: false,
    make: (t) => ({ bg: BRAND.orange, fg: "#FFFFFF", shape: "ellipse", text: t.text || "BARU!" }),
  },
  {
    key: "cta",
    label: "Tombol CTA",
    premium: false,
    make: (t) => ({ bg: BRAND.orangeDeep, fg: "#FFFFFF", shape: "rect", text: t.text || "PESAN SEKARANG" }),
  },
  {
    key: "harga",
    label: "Harga Spesial",
    premium: true,
    make: (t) => ({ bg: BRAND.dark, fg: BRAND.gold, shape: "rect", text: t.text || "Rp 15.000" }),
  },
];

/** Filter foto profesional — preset nama → ImageFilters (parsial). */
export const PHOTO_FILTERS: { key: string; name: string; premium: boolean; f: Record<string, number> }[] = [
  { key: "none", name: "Asli", premium: false, f: {} },
  { key: "hangat", name: "Hangat", premium: false, f: { sepia: 22, brightness: 104, saturation: 116 } },
  { key: "segar", name: "Segar", premium: false, f: { hue: 8, saturation: 130, brightness: 102 } },
  { key: "vintage", name: "Vintage", premium: true, f: { sepia: 45, contrast: 92, brightness: 98 } },
  { key: "mono", name: "Mono", premium: false, f: { grayscale: 100, contrast: 108 } },
  { key: "kontras", name: "Kontras", premium: false, f: { contrast: 130, saturation: 108 } },
  { key: "drama", name: "Drama", premium: true, f: { contrast: 124, brightness: 94, saturation: 118 } },
  { key: "dingin", name: "Dingin", premium: true, f: { hue: 190, saturation: 110 } },
];
