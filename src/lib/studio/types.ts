/**
 * types.ts — model data AGSI POSTER & BANNER STUDIO (v1.4.0).
 *
 * Desain = kanvas (w×h) + latar + daftar ELEMEN bertipe yang semuanya dapat
 * diedit (posisi, ukuran, rotasi, warna…). JSON ini disimpan ke DB
 * (DesignProject.data) sehingga desain selalu bisa dibuka ulang dan diedit
 * ulang — bukan gambar mati. Group = elemen rekursif berisi anak-anak.
 */

export type FillGradient = { from: string; to: string; angle: number };

type ElBase = {
  id: string;
  x: number;
  y: number;
  rot: number;
  opacity: number; // 0..1
  locked?: boolean;
  visible?: boolean; // true default
  shadow?: { color: string; blur: number; offsetX: number; offsetY: number } | null;
  glow?: { color: string; blur: number } | null;
};

export type TextEl = ElBase & {
  type: "text";
  text: string;
  fontSize: number;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  fill: string;
  fillGradient: FillGradient | null;
  stroke: string; // outline — "" = tanpa
  strokeWidth: number;
  letterSpacing: number;
  lineHeight: number;
  align: "left" | "center" | "right";
  width: number; // kotak bungkus teks
  curve: number | null; // teks melengkung — radius px (negatif = melengkung ke bawah)
  bg: { color: string; padding: number; radius: number } | null;
};

export type ImageFilters = {
  brightness: number; // 0..200 (%)
  contrast: number; // 0..200
  saturation: number; // 0..200
  hue: number; // 0..360 derajat
  blur: number; // 0..20 px
  sepia: number; // 0..100
  grayscale: number; // 0..100
  invert: number; // 0..100
  sharpen: number; // 0..100 (unsharp)
  vignette: number; // 0..100
};

export type ImageEl = ElBase & {
  type: "image";
  src: string; // dataURL / URL
  w: number;
  h: number;
  crop: { x: number; y: number; w: number; h: number } | null; // di area gambar asli
  mask: "none" | "circle" | "rounded" | "rect";
  radius: number; // utk mask rounded
  filters: ImageFilters;
  flipX: boolean;
  flipY: boolean;
};

export type ShapeEl = ElBase & {
  type: "shape";
  shape: "rect" | "ellipse" | "triangle" | "star" | "polygon" | "line" | "arrow" | "heart";
  w: number;
  h: number;
  fill: string;
  fillGradient: FillGradient | null;
  stroke: string;
  strokeWidth: number;
  cornerRadius: number; // rect
  sides: number; // polygon/star (5 default)
  innerRatio: number; // star 0.4
};

export type QrEl = ElBase & {
  type: "qr";
  data: string;
  size: number;
  fg: string;
  bg: string;
  src?: string; // dataURL hasil generator (dibuat saat ditambahkan)
};

export type BarcodeEl = ElBase & {
  type: "barcode";
  data: string;
  w: number;
  h: number;
  fg: string;
  src?: string; // dataURL hasil generator
};

export type GroupEl = ElBase & {
  type: "group";
  children: StudioElement[];
};

export type StudioElement = TextEl | ImageEl | ShapeEl | QrEl | BarcodeEl | GroupEl;

export type PageBg = {
  kind: "color" | "gradient" | "image";
  color: string;
  gradient: { from: string; to: string; angle: number } | null;
  src: string | null; // dataURL gambar latar
  opacity: number; // utk image 0..1
};

export type Design = {
  w: number;
  h: number;
  bg: PageBg;
  elements: StudioElement[];
};

export type VersionSnapshot = { at: string; data: Design; label?: string };

export type ExportEntry = { at: string; format: string; resolution: string; kb: number };

/** Proyek sebagaimana dikirim/diterima API (kolom DesignProject). */
export type StudioProject = {
  id: string;
  name: string;
  folder: string;
  favorite: boolean;
  width: number;
  height: number;
  data: Design;
  thumbnail: string | null;
  versions: VersionSnapshot[];
  exportLog: ExportEntry[];
  createdAt: string;
  updatedAt: string;
};

/** Template studio: siap edit — build() menghasilkan desain baru per klik. */
export type StudioTemplate = {
  id: string;
  name: string;
  category: "Instagram" | "Banner" | "Cetak" | "Promo" | "Brand";
  premium: boolean;
  w: number;
  h: number;
  build: () => Design;
};

export const DEFAULT_FILTERS: ImageFilters = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  blur: 0,
  sepia: 0,
  grayscale: 0,
  invert: 0,
  sharpen: 0,
  vignette: 0,
};

export function uid(): string {
  return "el" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

/** Salin elemen (deep) dengan id baru — utk duplicate & paste. */
export function cloneElement<T extends StudioElement>(el: T, dx = 16, dy = 16): T {
  const c = JSON.parse(JSON.stringify(el)) as T;
  c.id = uid();
  c.x += dx;
  c.y += dy;
  if (c.type === "group") {
    c.children = c.children.map((ch) => cloneElement(ch, 0, 0));
  }
  return c;
}

/** Kumpulkan semua teks dari elemen (termasuk dalam group) — utk AI caption/ubah teks. */
export function forEachElement(els: StudioElement[], fn: (e: StudioElement) => void): void {
  for (const e of els) {
    fn(e);
    if (e.type === "group") forEachElement(e.children, fn);
  }
}
