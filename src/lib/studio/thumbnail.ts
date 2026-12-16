/**
 * thumbnail.ts — RENDER PRATINJAU MINI desain studio (gaya galeri Canva).
 * Menggambar desain JSON ke canvas 2D kecil (tanpa Konva — ringan, aman di
 * daftar/galeri): latar warna/gradasi, bentuk, teks (pembungkusan baris +
 * font Google yang sudah dimuat), gambar bila sudah terkompresi di cache.
 * Hasil di-cache per kunci agar galeri tidak menggambar ulang.
 */
import { type Design, type ShapeEl, type StudioElement, type TextEl } from "./types";

const cache = new Map<string, string>();
const imgCache = new Map<string, HTMLImageElement>();

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function shapePath(ctx: CanvasRenderingContext2D, s: ShapeEl): void {
  const { shape, w, h } = s;
  switch (shape) {
    case "rect":
      roundRect(ctx, 0, 0, w, h, s.cornerRadius);
      break;
    case "ellipse":
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case "triangle":
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      break;
    case "star": {
      ctx.beginPath();
      const n = Math.max(3, s.sides);
      for (let i = 0; i < n * 2; i++) {
        const r = i % 2 === 0 ? w / 2 : (w / 2) * s.innerRatio;
        const a = (i * Math.PI) / n - Math.PI / 2;
        const x = w / 2 + Math.cos(a) * r;
        const y = h / 2 + Math.sin(a) * r;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
    }
    case "heart":
      ctx.beginPath();
      ctx.moveTo(w / 2, h);
      ctx.bezierCurveTo(0, h * 0.72, 0, h * 0.34, w / 2, h * 0.26);
      ctx.bezierCurveTo(w, h * 0.34, w, h * 0.72, w / 2, h);
      ctx.closePath();
      break;
    case "arrow":
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w * 0.62, h / 2);
      ctx.lineTo(w * 0.62, h * 0.2);
      ctx.lineTo(w, h / 2);
      ctx.lineTo(w * 0.62, h * 0.8);
      ctx.lineTo(w * 0.62, h / 2);
      ctx.moveTo(0, h / 2);
      ctx.closePath();
      break;
    default:
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.closePath();
  }
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(" ");
    let line = "";
    for (const wd of words) {
      const test = line ? `${line} ${wd}` : wd;
      if (ctx.measureText(test).width > maxW && line) {
        out.push(line);
        line = wd;
      } else {
        line = test;
      }
    }
    out.push(line);
  }
  return out;
}

async function siapkanFont(families: Set<string>): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  const jobs: Promise<unknown>[] = [];
  for (const f of families) {
    for (const w of [400, 700]) {
      try {
        jobs.push(document.fonts.load(`${w} 32px "${f}"`));
      } catch {
        /* fallback */
      }
    }
  }
  await Promise.allSettled(jobs);
}

function gambarElemen(ctx: CanvasRenderingContext2D, el: StudioElement, scale: number, ox = 0, oy = 0): void {
  if (el.visible === false) return;
  ctx.save();
  ctx.globalAlpha = el.opacity;
  ctx.translate((ox + el.x) * scale, (oy + el.y) * scale);
  if (el.rot) {
    ctx.rotate((el.rot * Math.PI) / 180);
  }
  if (el.type === "group") {
    for (const c of el.children) {
      ctx.save();
      gambarElemen(ctx, c, scale, 0, 0);
      ctx.restore();
    }
    ctx.restore();
    return;
  }
  if (el.shadow) {
    ctx.shadowColor = el.shadow.color;
    ctx.shadowBlur = el.shadow.blur * scale;
    ctx.shadowOffsetX = el.shadow.offsetX * scale;
    ctx.shadowOffsetY = el.shadow.offsetY * scale;
  }
  if (el.type === "text") {
    const t = el as TextEl;
    const fs = t.fontSize * scale;
    ctx.font = `${t.italic ? "italic " : ""}${t.bold ? "700" : "400"} ${fs}px "${t.fontFamily}", sans-serif`;
    try {
      (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${t.letterSpacing * scale}px`;
    } catch {
      /* browser lama */
    }
    ctx.textAlign = t.align === "left" ? "left" : t.align === "right" ? "right" : "center";
    if (t.bg) {
      const lines = wrapText(ctx, t.text, t.width * scale);
      const maxLine = Math.max(...lines.map((l) => ctx.measureText(l).width));
      const hTot = lines.length * fs * t.lineHeight;
      ctx.save();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = t.bg.color;
      roundRect(ctx, -t.bg.padding * scale, -t.bg.padding * scale, maxLine + t.bg.padding * 2 * scale + fs * 0.3, hTot + t.bg.padding * 2 * scale, t.bg.radius * scale);
      ctx.fill();
      ctx.restore();
    }
    const lines = wrapText(ctx, t.text, t.width * scale);
    const cx = t.align === "left" ? 0 : t.align === "right" ? t.width * scale : (t.width * scale) / 2;
    if (t.fillGradient) {
      const g = ctx.createLinearGradient(0, 0, t.width * scale, Math.max(fs, 24));
      g.addColorStop(0, t.fillGradient.from);
      g.addColorStop(1, t.fillGradient.to);
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = t.fill;
    }
    lines.forEach((line, i) => {
      const y = i * fs * t.lineHeight + fs * 0.86;
      ctx.shadowColor = "transparent";
      if (t.stroke && t.strokeWidth) {
        ctx.strokeStyle = t.stroke;
        ctx.lineWidth = t.strokeWidth * scale;
        ctx.lineJoin = "round";
        ctx.strokeText(line, cx, y);
      }
      ctx.fillText(line, cx, y);
    });
  } else if (el.type === "image") {
    let im = imgCache.get(el.src);
    if (!im) {
      im = new Image();
      im.src = el.src;
      imgCache.set(el.src, im);
    }
    if (im.complete && im.naturalWidth > 0) {
      // gambar "cover" ke kotak
      const s = Math.max(el.w / im.naturalWidth, el.h / im.naturalHeight);
      const dw = im.naturalWidth * s;
      const dh = im.naturalHeight * s;
      if (el.mask === "circle") {
        ctx.save();
        ctx.beginPath();
        ctx.arc((el.w * scale) / 2, (el.h * scale) / 2, (Math.min(el.w, el.h) * scale) / 2, 0, Math.PI * 2);
        ctx.clip();
      }
      ctx.drawImage(im, (el.w * scale - dw) / 2, (el.h * scale - dh) / 2, dw, dh);
      if (el.mask === "circle") ctx.restore();
    } else {
      ctx.fillStyle = "#E7E5E4";
      roundRect(ctx, 0, 0, el.w * scale, el.h * scale, 12 * scale);
      ctx.fill();
    }
  } else if (el.type === "qr" || el.type === "barcode") {
    ctx.fillStyle = "#FFFFFF";
    const w = el.type === "qr" ? el.size : el.w;
    const h = el.type === "qr" ? el.size : el.h;
    roundRect(ctx, 0, 0, w * scale, h * scale, 6 * scale);
    ctx.fill();
    ctx.fillStyle = "#292524";
    const cell = Math.max(2, (w * scale) / 12);
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 5; j++) {
        if ((i * 7 + j * 5) % 3 === 0) ctx.fillRect(i * cell * 1.6 + cell * 0.4, j * cell * 1.6 + cell * 0.4, cell, cell);
      }
    }
  } else {
    const s = el as ShapeEl;
    shapePath(ctx, s);
    if (s.fillGradient) {
      const g = ctx.createLinearGradient(0, 0, s.w * scale, s.h * scale);
      g.addColorStop(0, s.fillGradient.from);
      g.addColorStop(1, s.fillGradient.to);
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = s.fill;
    }
    ctx.fill();
    if (s.strokeWidth) {
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = s.stroke;
      ctx.lineWidth = s.strokeWidth * scale;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Render desain → dataURL thumbnail (di-cache per kunci). */
export async function renderThumbnail(key: string, design: Design, maxPx = 360): Promise<string> {
  const hit = cache.get(key);
  if (hit) return hit;
  await siapkanFont(
    (() => {
      const fams = new Set<string>();
      const walk = (els: StudioElement[]) => {
        for (const e of els) {
          if (e.type === "text") fams.add(e.fontFamily);
          if (e.type === "group") walk(e.children);
        }
      };
      walk(design.elements);
      return fams;
    })(),
  );
  const scale = maxPx / Math.max(design.w, design.h);
  const cv = document.createElement("canvas");
  cv.width = Math.round(design.w * scale);
  cv.height = Math.round(design.h * scale);
  const ctx = cv.getContext("2d")!;
  const bg = design.bg;
  if (bg.kind === "gradient" && bg.gradient) {
    const g = ctx.createLinearGradient(0, 0, cv.width, cv.height);
    g.addColorStop(0, bg.gradient.from);
    g.addColorStop(1, bg.gradient.to);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = bg.kind === "image" ? bg.color || "#FFF7ED" : bg.color || "#FFFFFF";
  }
  ctx.fillRect(0, 0, cv.width, cv.height);
  if (bg.kind === "image" && bg.src) {
    let im = imgCache.get(bg.src);
    if (!im) {
      im = new Image();
      im.src = bg.src;
      imgCache.set(bg.src, im);
    }
    if (im.complete && im.naturalWidth > 0) {
      const s = Math.max(cv.width / im.naturalWidth, cv.height / im.naturalHeight);
      ctx.drawImage(im, (cv.width - im.naturalWidth * s) / 2, (cv.height - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
    }
  }
  for (const el of design.elements) {
    ctx.save();
    gambarElemen(ctx, el, scale);
    ctx.restore();
  }
  const url = cv.toDataURL("image/jpeg", 0.82);
  cache.set(key, url);
  return url;
}

/** Hapus cache (mis. setelah edit besar). */
export function invalidateThumb(key: string): void {
  cache.delete(key);
}
