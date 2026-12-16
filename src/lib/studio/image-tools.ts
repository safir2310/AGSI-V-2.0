/**
 * image-tools.ts — alat pengolah gambar sisi-klien untuk Studio (jalan di
 * WebView & browser, tanpa server): muat & kompres unggahan, remove
 * background (flood-fill kunci warna sudut), bake filter penyesuaian
 * (brightness/contrast/saturation/hue/blur + sharpen), vignette, eraser,
 * generator QR (qrcode) & barcode (jsbarcode).
 *
 * Semua fungsi menerima/mengembalikan dataURL agar mudah disimpan dalam
 * JSON desain dan tetap utuh saat ekspor HD.
 */
import { DEFAULT_FILTERS, type ImageFilters } from "./types";

const MAX_UPLOAD_PX = 1600; // sisi terpanjang unggahan (jaga JSON tetap ringan)

/** Baca berkas gambar → dataURL terkompresi (PNG bila ada alpha, JPEG selain itu). */
export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_UPLOAD_PX / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext("2d")!;
      const adaAlpha = /\.(png|webp|svg)$/i.test(file.name) || file.type === "image/png" || file.type === "image/webp" || file.type === "image/svg+xml";
      if (!adaAlpha) ctx.drawImage(img, 0, 0, w, h);
      const out = adaAlpha ? cv.toDataURL("image/png") : compress(ctx.canvas, w, h, 0.92);
      URL.revokeObjectURL(url);
      resolve(out);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Gagal membaca gambar"));
    };
    img.src = url;
  });
}

function compress(cv: HTMLCanvasElement, w: number, h: number, q: number): string {
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  out.getContext("2d")!.drawImage(cv, 0, 0);
  return out.toDataURL("image/jpeg", q);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gambar gagal dimuat"));
    img.src = src;
  });
}

function canvasOf(img: HTMLImageElement): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = img.naturalWidth;
  cv.height = img.naturalHeight;
  cv.getContext("2d")!.drawImage(img, 0, 0);
  return cv;
}

/**
 * REMOVE BACKGROUND otomatis: flood-fill dari 4 sudut berdasarkan kemiripan
 * warna (toleransi 0..100) — sudut diasumsikan latar. Piksel latar dijadikan
 * transparan + tepi dihaluskan 1px. Efektif utk foto produk berlatar polos.
 */
export async function removeBackground(src: string, tolerance = 30): Promise<string> {
  const img = await loadImage(src);
  const cv = canvasOf(img);
  const ctx = cv.getContext("2d")!;
  const W = cv.width;
  const H = cv.height;
  if (W === 0 || H === 0) return src;
  const scale = Math.min(1, 1000 / Math.max(W, H)); // batasi biaya BFS
  const w = Math.max(1, Math.round(W * scale));
  const h = Math.max(1, Math.round(H * scale));
  const small = document.createElement("canvas");
  small.width = w;
  small.height = h;
  const sctx = small.getContext("2d")!;
  sctx.drawImage(cv, 0, 0, w, h);
  const id = sctx.getImageData(0, 0, w, h);
  const d = id.data;
  const tol = (tolerance / 100) * 442; // jarak max RGB ~441.7
  const visited = new Uint8Array(w * h);
  const seeds: number[] = [0, w - 1, (h - 1) * w, h * w - 1];
  const stack: number[] = [];
  for (const s of seeds) stack.push(s);
  const match = (i: number, r: number, g: number, b: number) => {
    const dr = d[i * 4] - r;
    const dg = d[i * 4 + 1] - g;
    const db = d[i * 4 + 2] - b;
    return Math.sqrt(dr * dr + dg * dg + db * db) <= tol;
  };
  while (stack.length) {
    const p = stack.pop()!;
    if (visited[p]) continue;
    visited[p] = 1;
    const r = d[p * 4];
    const g = d[p * 4 + 1];
    const b = d[p * 4 + 2];
    if (match(p, r, g, b)) {
      d[p * 4 + 3] = 0;
      const x = p % w;
      const y = (p / w) | 0;
      if (x > 0 && !visited[p - 1]) stack.push(p - 1);
      if (x < w - 1 && !visited[p + 1]) stack.push(p + 1);
      if (y > 0 && !visited[p - w]) stack.push(p - w);
      if (y < h - 1 && !visited[p + w]) stack.push(p + w);
    }
  }
  sctx.putImageData(id, 0, 0);
  // haluskan tepi (blur alpha) lalu pakai alpha-nya utk memask gambar asli
  const soft = document.createElement("canvas");
  soft.width = W;
  soft.height = H;
  const softCtx = soft.getContext("2d")!;
  softCtx.filter = "blur(0.6px)";
  softCtx.drawImage(small, 0, 0, w, h, 0, 0, W, H);
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const octx = out.getContext("2d")!;
  octx.imageSmoothingQuality = "high";
  octx.drawImage(cv, 0, 0);
  octx.save();
  octx.globalCompositeOperation = "destination-in";
  octx.drawImage(soft, 0, 0);
  octx.restore();
  return out.toDataURL("image/png");
}

/** Bake filter penyesuaian (plus sharpen konvolusi ringan bila amount>0). */
export async function bakeFilters(
  src: string,
  filters: ImageFilters,
  sharpen = 0,
  vignette = 0,
): Promise<string> {
  const img = await loadImage(src);
  const cv = canvasOf(img);
  const ctx = cv.getContext("2d")!;
  const f = filters ?? DEFAULT_FILTERS;
  const parts: string[] = [];
  if (f.brightness !== 100) parts.push(`brightness(${f.brightness}%)`);
  if (f.contrast !== 100) parts.push(`contrast(${f.contrast}%)`);
  if (f.saturation !== 100) parts.push(`saturate(${f.saturation}%)`);
  if (f.hue) parts.push(`hue-rotate(${f.hue}deg)`);
  if (f.blur) parts.push(`blur(${f.blur}px)`);
  if (f.sepia) parts.push(`sepia(${f.sepia}%)`);
  if (f.grayscale) parts.push(`grayscale(${f.grayscale}%)`);
  if (f.invert) parts.push(`invert(${f.invert}%)`);
  ctx.filter = parts.join(" ") || "none";
  ctx.drawImage(cv, 0, 0);
  ctx.filter = "none";
  if (sharpen > 0) sharpenCanvas(cv, sharpen / 100);
  if (vignette > 0) applyVignette(cv, vignette / 100);
  return cv.toDataURL("image/png");
}

/** Unsharp mask sederhana: blur salinan, beda dengan asli, tambahkan. */
function sharpenCanvas(cv: HTMLCanvasElement, amount: number): void {
  const ctx = cv.getContext("2d")!;
  const W = cv.width;
  const H = cv.height;
  const blurred = document.createElement("canvas");
  blurred.width = W;
  blurred.height = H;
  const bctx = blurred.getContext("2d")!;
  bctx.filter = "blur(2px)";
  bctx.drawImage(cv, 0, 0);
  const a = ctx.getImageData(0, 0, W, H);
  const b = bctx.getImageData(0, 0, W, H);
  for (let i = 0; i < a.data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const diff = a.data[i + c] - b.data[i + c];
      a.data[i + c] = Math.max(0, Math.min(255, a.data[i + c] + diff * amount));
    }
  }
  ctx.putImageData(a, 0, 0);
}

function applyVignette(cv: HTMLCanvasElement, amount: number): void {
  const ctx = cv.getContext("2d")!;
  const W = cv.width;
  const H = cv.height;
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.72);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(0,0,0,${amount})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/**
 * ERASER: goresan dihapus destination-out. strokes = [{x,y,r}] dalam
 * KOORDINAT ELEMEN (elW×elH) — diskalakan ke piksel asli gambar.
 */
export async function erasePoints(
  src: string,
  strokes: { x: number; y: number; r: number }[],
  elW?: number,
  elH?: number,
): Promise<string> {
  const img = await loadImage(src);
  const cv = canvasOf(img);
  const ctx = cv.getContext("2d")!;
  const sx = elW && elW > 0 ? cv.width / elW : 1;
  const sy = elH && elH > 0 ? cv.height / elH : 1;
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  for (const s of strokes) {
    const x = s.x * sx;
    const y = s.y * sy;
    const r = s.r * Math.max(sx, sy);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(0,0,0,1)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return cv.toDataURL("image/png");
}

/** Potong (crop) gambar: rect di koordinat gambar asli → dataURL baru. */
export async function cropImage(src: string, rect: { x: number; y: number; w: number; h: number }): Promise<string> {
  const img = await loadImage(src);
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(rect.w));
  out.height = Math.max(1, Math.round(rect.h));
  out.getContext("2d")!.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}

/** QR Code → dataURL (modul `qrcode`). */
export async function makeQrDataUrl(data: string, size = 512, fg = "#111111", bg = "#FFFFFF"): Promise<string> {
  const QR = (await import("qrcode")).default;
  return QR.toDataURL(data || "AGSI", {
    width: size,
    margin: 1,
    color: { dark: fg, light: bg },
    errorCorrectionLevel: "M",
  });
}

/** Barcode CODE128 → dataURL (modul `jsbarcode` menggambar ke canvas). */
export async function makeBarcodeDataUrl(data: string, w = 600, h = 160, fg = "#111111"): Promise<string> {
  const JsBarcode = (await import("jsbarcode")).default;
  const cv = document.createElement("canvas");
  JsBarcode(cv, data || "AGSI-0001", {
    format: "CODE128",
    width: Math.max(2, Math.round(w / 240)),
    height: Math.round(h * 0.72),
    displayValue: false,
    lineColor: fg,
    margin: 6,
  });
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(cv, 0, 0, w, h);
  return out.toDataURL("image/png");
}

/** Muat SVG (mis. logo) → dataURL → utk Konva Image. */
export async function urlToPngDataUrl(url: string, maxPx = 800): Promise<string> {
  const img = await loadImage(url);
  const scale = Math.min(1, maxPx / Math.max(img.naturalWidth, img.naturalHeight));
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(img.naturalWidth * scale));
  out.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = out.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}

/** Ambil frame video (per detik) — dipakai AI desain dari foto unggahan? tidak; util umum. */
export function estimateDataUrlKb(dataUrl: string): number {
  const b64 = dataUrl.split(",")[1] ?? "";
  return Math.round((b64.length * 3) / 4 / 1024);
}
