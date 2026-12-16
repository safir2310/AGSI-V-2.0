"use client";

/**
 * StudioPanels.tsx — panel kiri Studio (Template/Elemen/Teks/Gambar/Brand
 * Kit/AI/Lapisan/QR) + panel PROPERTI elemen terpilih. Semua kontrol menulis
 * ke desain lewat EditorApi (state = sumber kebenaran).
 */
import { useEffect, useRef, useState } from "react";
import {
  ChevronUp, ChevronDown, Eye, EyeOff, Lock, LockOpen, Loader2, Sparkles,
  Trash2, Upload, Wand2, Scissors, WandSparkles,
} from "lucide-react";
import { BRAND, FONTS, LOGO_URL, PROMO_PRESETS, PHOTO_FILTERS, STICKERS, THEMES } from "@/lib/studio/brand";
import { TEMPLATES } from "@/lib/studio/templates";
import { generateCaption, parsePrompt, suggestTypography } from "@/lib/studio/ai";
import { urlToPngDataUrl } from "@/lib/studio/image-tools";
import { renderThumbnail } from "@/lib/studio/thumbnail";
import { cloneElement, DEFAULT_FILTERS, uid, type GroupEl, type ShapeEl, type StudioElement, type TextEl } from "@/lib/studio/types";
import type { EditorApi } from "./StudioEditor";
import { cn } from "@/lib/utils";

export type PanelTab = "template" | "elemen" | "teks" | "gambar" | "brand" | "ai" | "layer" | "qr";

/** Pratinjau template mini utk panel (sumber: renderThumbnail). */
function PanelThumb({ id, w, h }: { id: string; w: number; h: number }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const t = TEMPLATES.find((x) => x.id === id);
    if (t) void renderThumbnail(`tpl:${id}`, t.build(), 220).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [id]);
  return (
    <div className="flex w-full items-center justify-center overflow-hidden rounded-xl bg-neutral-100 ring-1 ring-neutral-200/70" style={{ aspectRatio: `${w}/${h}` }}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-contain" loading="lazy" />
      ) : (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-neutral-300" />
      )}
    </div>
  );
}

/** Ikon bentuk visual (SVG inline, warna brand) — gaya panel Elemen Canva. */
function ShapeGlyph({ shape }: { shape: string }) {
  const f = "url(#gstudio)";
  const defs = (
    <defs>
      <linearGradient id="gstudio" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#F97316" />
        <stop offset="100%" stopColor="#EA580C" />
      </linearGradient>
    </defs>
  );
  const common = { width: 22, height: 22, viewBox: "0 0 24 24", fill: f } as const;
  return (
    <svg {...common}>
      {defs}
      {shape === "rect" && <rect x="2.5" y="5" width="19" height="14" rx="4" />}
      {shape === "ellipse" && <ellipse cx="12" cy="12" rx="9.5" ry="7.5" />}
      {shape === "triangle" && <path d="M12 3.5 21.5 20h-19Z" />}
      {shape === "star" && <path d="M12 2.5l2.6 6 6.4.5-4.9 4.2 1.5 6.3L12 16l-5.6 3.5 1.5-6.3L3 9l6.4-.5Z" />}
      {shape === "line" && <rect x="2.5" y="10.5" width="19" height="3" rx="1.5" />}
      {shape === "arrow" && <path d="M2.5 10.5h12V6l7 6-7 6v-4.5h-12Z" />}
      {shape === "heart" && <path d="M12 21C6 16.5 2.5 13 2.5 9.3 2.5 6.4 4.7 4.5 7.3 4.5c1.8 0 3.5 1 4.7 2.6C13.2 5.5 14.9 4.5 16.7 4.5c2.6 0 4.8 1.9 4.8 4.8 0 3.7-3.5 7.2-9.5 11.7Z" />}
      {shape === "polygon" && <path d="M12 2.8l7.4 4.3v8.6L12 20 4.6 15.7V7.1Z" />}
    </svg>
  );
}

/* ===================== PANEL KIRI ===================== */
export function StudioLeftPanel({ api }: { api: EditorApi }) {
  const { panel } = api;
  if (!panel) return null;
  const head = (t: string, s?: string) => (
    <div className="mb-2">
      <p className="text-[13px] font-black">{t}</p>
      {s && <p className="text-[10px] font-medium opacity-60">{s}</p>}
    </div>
  );
  const chip = "press-effect rounded-xl border border-neutral-200 bg-white px-2.5 py-1.5 text-[11px] font-bold transition hover:border-orange-300 hover:bg-orange-50";

  if (panel === "template") {
    const cats = Array.from(new Set(TEMPLATES.map((t) => t.category)));
    return (
      <div>
        {head("Template Premium", "Klik untuk memakai — mengganti kanvas")}
        {cats.map((c) => (
          <div key={c} className="mb-3">
            <p className="mb-1.5 text-[10px] font-black uppercase tracking-widest opacity-50">{c}</p>
            <div className="grid grid-cols-2 gap-2.5">
              {TEMPLATES.filter((t) => t.category === c).map((t) => (
                <button
                  key={t.id}
                  onClick={() => api.api.addTemplate(t.id)}
                  className="press-effect group rounded-2xl p-0.5 text-left transition hover:-translate-y-0.5"
                >
                  <div className="relative">
                    <PanelThumb id={t.id} w={t.w} h={t.h} />
                    {t.premium && !api.premium && (
                      <span className="absolute right-1.5 top-1.5 rounded-md bg-amber-400 px-1.5 py-0.5 text-[8px] font-black text-amber-900 shadow">PRO</span>
                    )}
                  </div>
                  <p className="mt-1 truncate px-0.5 text-[10px] font-black leading-tight">{t.name}</p>
                  <p className="px-0.5 text-[8px] font-bold opacity-45">{t.w}×{t.h}</p>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (panel === "elemen") {
    const addShape = (shape: ShapeEl["shape"]) => {
      const w = Math.round(api.design.w * 0.35);
      const h = Math.round(shape === "line" || shape === "arrow" ? w * 0.12 : w * 0.7);
      const el: ShapeEl = {
        id: uid(), type: "shape", shape,
        x: (api.design.w - w) / 2, y: (api.design.h - h) / 2, w, h,
        rot: 0, opacity: 1, fill: BRAND.orange, fillGradient: null,
        stroke: "", strokeWidth: 0, cornerRadius: shape === "rect" ? 24 : 0,
        sides: 5, innerRatio: 0.4, shadow: null, glow: null,
      };
      api.api.addElements([el]);
    };
    const addBadge = (key: string) => {
      const p = PROMO_PRESETS.find((x) => x.key === key)!;
      if (p.premium && !api.premium) return;
      const m = p.make({ text: "" });
      const w = Math.round(api.design.w * 0.42);
      const h = Math.round(m.shape === "star" ? w : w * 0.32);
      const g: GroupEl = {
        id: uid(), type: "group", x: (api.design.w - w) / 2, y: api.design.h * 0.12, rot: m.shape === "star" ? 8 : 0, opacity: 1,
        children: [
          {
            id: uid(), type: "shape", shape: m.shape === "rect" ? "rect" : m.shape === "star" ? "star" : "ellipse",
            x: 0, y: 0, w, h, rot: 0, opacity: 1, fill: m.bg, fillGradient: null, stroke: "",
            strokeWidth: 0, cornerRadius: m.shape === "rect" ? h / 2 : 0, sides: 8, innerRatio: 0.62, shadow: { color: "#00000044", blur: 16, offsetX: 0, offsetY: 5 }, glow: null,
          } as ShapeEl,
          {
            id: uid(), type: "text", x: 0, y: h / 2 - w * 0.045, rot: 0, opacity: 1, text: m.text,
            fontSize: Math.round(w / 8.5), fontFamily: "Bebas Neue", bold: true, italic: false,
            fill: m.fg, fillGradient: null, stroke: "", strokeWidth: 0, letterSpacing: 1,
            lineHeight: 1.1, align: "center", width: w, curve: null, bg: null, shadow: null, glow: null,
          } as TextEl,
        ],
        shadow: null, glow: null,
      };
      api.api.addElements([g]);
      api.api.select([g.id]);
    };
    return (
      <div>
        {head("Bentuk", "Klik untuk menambah ke kanvas")}
        <div className="mb-3 grid grid-cols-4 gap-2">
          {([["rect", "Kotak"], ["ellipse", "Bulat"], ["triangle", "Segitiga"], ["star", "Bintang"], ["line", "Garis"], ["arrow", "Panah"], ["heart", "Hati"], ["polygon", "Poligon"]] as const).map(([s, l]) => (
            <button key={s} onClick={() => addShape(s)} className={cn(chip, "flex flex-col items-center gap-1 py-2.5")}>
              <ShapeGlyph shape={s} />
              <span className="text-[9px]">{l}</span>
            </button>
          ))}
        </div>
        {head("Stiker", "Emoji tajam saat diekspor (digambar sbg teks)")}
        <div className="mb-3 flex flex-wrap gap-1.5">
          {STICKERS.map((s) => (
            <button
              key={s.emoji}
              onClick={() =>
                api.api.addElements([
                  {
                    id: uid(), type: "text", x: api.design.w * 0.4, y: api.design.h * 0.3, rot: 0, opacity: 1,
                    text: s.emoji, fontSize: Math.round(api.design.w * 0.12), fontFamily: "Poppins",
                    bold: false, italic: false, fill: BRAND.dark, fillGradient: null, stroke: "",
                    strokeWidth: 0, letterSpacing: 0, lineHeight: 1.1, align: "center",
                    width: api.design.w * 0.2, curve: null, bg: null, shadow: null, glow: null,
                  } as TextEl,
                ])
              }
              className="press-effect rounded-xl border border-current/10 p-2 text-2xl transition hover:bg-black/5"
              title={s.label}
            >
              {s.emoji}
            </button>
          ))}
        </div>
        {head("Badge, Label & CTA", "Preset siap pakai — teks bisa diedit")}
        <div className="flex flex-wrap gap-1.5">
          {PROMO_PRESETS.map((p) => {
            const m = p.make({ text: "" });
            const terkunci = p.premium && !api.premium;
            return (
              <button
                key={p.key}
                onClick={() => addBadge(p.key)}
                disabled={terkunci}
                title={p.label}
                className="press-effect flex items-center gap-1 rounded-full px-3 py-1.5 text-[10px] font-black shadow-sm ring-1 ring-black/10 transition hover:-translate-y-0.5 disabled:opacity-50"
                style={{ background: m.bg, color: m.fg }}
              >
                {m.text.length > 16 ? `${m.text.slice(0, 16)}…` : m.text}
                {terkunci && " 🔒"}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (panel === "teks") {
    const addText = (p: Partial<TextEl> & { text: string }) => {
      const el: TextEl = {
        id: uid(), type: "text", x: api.design.w * 0.2, y: api.design.h * 0.3, rot: 0, opacity: 1,
        fontSize: 48, fontFamily: "Poppins", bold: true, italic: false, fill: BRAND.dark,
        fillGradient: null, stroke: "", strokeWidth: 0, letterSpacing: 0, lineHeight: 1.15,
        align: "center", width: api.design.w * 0.6, curve: null, bg: null, shadow: null, glow: null,
        ...p,
      };
      api.api.addElements([el]);
    };
    const selText = api.design.elements.find((e) => e.id === api.sel[0] && e.type === "text") as TextEl | undefined;
    return (
      <div>
        {head("Tambah Teks", "Dua-ketuk teks di kanvas untuk mengedit langsung")}
        <div className="mb-3 space-y-1.5">
          <button onClick={() => addText({ text: "Judul Utama", fontSize: 96, fontFamily: "Bebas Neue", y: api.design.h * 0.18 })} className="press-effect w-full rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-left transition hover:border-orange-300 hover:bg-orange-50">
            <span className="block text-[26px] font-black leading-none tracking-tight" style={{ fontFamily: '"Bebas Neue", sans-serif' }}>Tambah judul besar</span>
            <span className="text-[9px] font-bold opacity-45">Bebas Neue • 96px</span>
          </button>
          <button onClick={() => addText({ text: "Subjudul", fontSize: 48 })} className="press-effect w-full rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-left transition hover:border-orange-300 hover:bg-orange-50">
            <span className="block text-[17px] font-bold leading-tight">Tambah subjudul</span>
            <span className="text-[9px] font-bold opacity-45">Poppins • 48px</span>
          </button>
          <button onClick={() => addText({ text: "Isi teks penjelasan di sini.", fontSize: 30, bold: false, lineHeight: 1.5 })} className="press-effect w-full rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-left transition hover:border-orange-300 hover:bg-orange-50">
            <span className="block text-[13px] font-medium leading-snug">Tambah teks isi</span>
            <span className="text-[9px] font-bold opacity-45">Poppins • 30px</span>
          </button>
          <button
            onClick={() => addText({ text: "TEKS MELALENGKUNG".replace("MELA", "MEL"), fontSize: 56, fontFamily: "Oswald", curve: Math.round(api.design.w * 0.28), y: api.design.h * 0.1 })}
            className="press-effect w-full rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-left transition hover:border-orange-300 hover:bg-orange-50"
          >
            <span className="block text-[15px] font-black leading-tight" style={{ fontFamily: '"Oswald", sans-serif' }}>Teks Melengkung ∪</span>
            <span className="text-[9px] font-bold opacity-45">Oswald • lengkung atas/bawah</span>
          </button>
        </div>
        {head("Pustaka Font", selText ? "Klik font → diterapkan ke teks terpilih" : "Pilih teks dulu untuk menerapkan font")}
        <div className="grid grid-cols-1 gap-1.5">
          {FONTS.map((f) => {
            const locked = f.premium && !api.premium;
            return (
              <button
                key={f.name}
                disabled={!selText || locked}
                onClick={() => selText && api.api.updateEl(selText.id, { fontFamily: f.name } as Partial<StudioElement>)}
                className={cn("press-effect flex items-center justify-between rounded-xl border border-current/10 px-3 py-2 text-left transition hover:bg-black/5 disabled:opacity-40")}
              >
                <span style={{ fontFamily: `"${f.name}", sans-serif`, fontSize: 15 }} className="font-bold">{f.name}</span>
                <span className="text-[9px] font-bold opacity-50">
                  {locked ? "PRO" : f.category}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[10px] font-medium opacity-50">Ingin font sendiri? Panel properti teks menyimpan gaya tebal/miring/jarak huruf.</p>
      </div>
    );
  }

  if (panel === "gambar") {
    const selImg = api.design.elements.find((e) => e.id === api.sel[0] && e.type === "image");
    const fileRef = useRef<HTMLInputElement>(null);
    return (
      <div>
        {head("Unggah Gambar", "JPG, PNG, WebP, SVG — dari galeri/berkas")}
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          multiple
          className="hidden"
          onChange={(e) => e.target.files && void api.api.uploadImages(e.target.files)}
        />
        <button onClick={() => fileRef.current?.click()} className="press-effect mb-3 flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-3 text-xs font-black text-white shadow-lg shadow-orange-600/25 transition hover:bg-orange-700">
          <Upload className="h-4 w-4" /> Pilih Berkas Gambar
        </button>
        {head("Filter Foto Profesional", selImg ? "Klik filter → langsung diterapkan" : "Pilih gambar di kanvas dulu")}
        <div className="grid grid-cols-2 gap-1.5">
          {PHOTO_FILTERS.map((f) => (
            <button
              key={f.key}
              disabled={!selImg || (f.premium && !api.premium)}
              onClick={() => {
                if (!selImg) return;
                api.api.updateEl(selImg.id, { filters: { ...DEFAULT_FILTERS, ...f.f } } as Partial<StudioElement>);
                setTimeout(() => api.api.bakeSelFilters(), 60);
              }}
              className={cn(chip, "text-center disabled:opacity-40")}
            >
              {f.name}{f.premium && !api.premium ? " 🔒" : ""}
            </button>
          ))}
        </div>
        <p className="mt-3 text-[10px] font-medium opacity-50">Penyesuaian halus (kecerahan, kontras, blur…) ada di panel Properti saat gambar dipilih.</p>
      </div>
    );
  }

  if (panel === "brand") {
    return (
      <div>
        {head("Brand Kit AGSI", "Identitas resmi — jaga konsistensi desain")}
        <div className="mb-3 flex flex-wrap gap-1.5">
          <button
            onClick={async () => {
              const png = await urlToPngDataUrl(LOGO_URL, 700);
              api.api.addElements([{
                id: uid(), type: "image", x: api.design.w * 0.38, y: api.design.h * 0.1, rot: 0, opacity: 1,
                src: png, w: api.design.w * 0.24, h: api.design.w * 0.24, crop: null, mask: "none", radius: 0,
                filters: { ...DEFAULT_FILTERS }, flipX: false, flipY: false,
              }]);
            }}
            className={chip}
          >
            Logo AGSI
          </button>
          <button onClick={() => api.api.addElements([
            { id: uid(), type: "text", x: api.design.w * 0.1, y: api.design.h * 0.85, rot: 0, opacity: 1, text: BRAND.name, fontSize: Math.round(api.design.w * 0.05), fontFamily: "Bebas Neue", bold: true, italic: false, fill: BRAND.orangeDeep, fillGradient: null, stroke: "", strokeWidth: 0, letterSpacing: 2, lineHeight: 1.1, align: "center", width: api.design.w * 0.8, curve: null, bg: null, shadow: null, glow: null } as TextEl,
          ])} className={chip}>Nama Brand</button>
          <button onClick={() => api.api.addElements([
            { id: uid(), type: "text", x: api.design.w * 0.1, y: api.design.h * 0.85, rot: 0, opacity: 1, text: BRAND.tagline, fontSize: Math.round(api.design.w * 0.04), fontFamily: "Pacifico", bold: false, italic: false, fill: BRAND.sambalIjo, fillGradient: null, stroke: "", strokeWidth: 0, letterSpacing: 0, lineHeight: 1.2, align: "center", width: api.design.w * 0.8, curve: null, bg: null, shadow: null, glow: null } as TextEl,
          ])} className={chip}>Tagline</button>
        </div>
        {head("Warna Identitas", "Orange • Putih • Sambal Ijo")}
        <div className="mb-3 flex gap-2">
          {[BRAND.orange, BRAND.orangeDeep, BRAND.white, BRAND.sambalIjo, BRAND.redHot, BRAND.gold, BRAND.dark].map((c) => (
            <button key={c} onClick={() => navigator.clipboard?.writeText(c)} className="h-9 w-9 rounded-xl border border-black/10 shadow-inner" style={{ background: c }} title={c} />
          ))}
        </div>
        {head("Tema Preset", "Terapkan palet ke latar + elemen")}
        <div className="grid grid-cols-1 gap-1.5">
          {THEMES.map((t) => (
            <button key={t.key} onClick={() => api.api.applyTheme(t.key)} className="press-effect flex items-center gap-2 rounded-xl border border-current/10 px-3 py-2 transition hover:bg-black/5">
              <span className="flex gap-1">
                {t.colors.map((c) => (
                  <span key={c} className="h-5 w-5 rounded-md border border-black/10" style={{ background: c }} />
                ))}
              </span>
              <span className="text-[12px] font-black">{t.name}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-[10px] font-medium opacity-50">Foto produk ayam geprek: unggah lewat tab Gambar, lalu hapus latarnya (panel properti).</p>
      </div>
    );
  }

  if (panel === "ai") {
    return <AiPanel api={api} />;
  }

  if (panel === "layer") {
    const els = [...api.design.elements].reverse();
    return (
      <div>
        {head("Lapisan", "Atas = depan. Ketuk utk pilih, geser utk pindah.")}
        <div className="space-y-1">
          {els.map((e) => {
            const name =
              e.type === "text" ? `Teks: ${(e as TextEl).text.slice(0, 18) || "…"}` :
              e.type === "image" ? "Gambar" :
              e.type === "qr" ? `QR: ${(e as { data: string }).data.slice(0, 14)}` :
              e.type === "barcode" ? `Barcode: ${(e as { data: string }).data.slice(0, 12)}` :
              e.type === "group" ? `Grup (${(e as GroupEl).children.length} anak)` :
              `Bentuk: ${(e as ShapeEl).shape}`;
            const aktif = api.sel.includes(e.id);
            return (
              <div key={e.id} className={cn("flex items-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-bold", aktif ? "border-orange-400 bg-orange-50" : "border-current/10")}>
                <button onClick={() => api.api.select([e.id])} className="min-w-0 flex-1 truncate text-left">{name}</button>
                <button onClick={() => api.api.toggleVisible(e.id)} className="press-effect rounded-lg p-1 hover:bg-black/5" title="Tampil/sembunyi">
                  {e.visible === false ? <EyeOff className="h-3.5 w-3.5 opacity-50" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
                <button onClick={() => api.api.toggleLock(e.id)} className="press-effect rounded-lg p-1 hover:bg-black/5" title="Kunci">
                  {e.locked ? <Lock className="h-3.5 w-3.5 text-orange-600" /> : <LockOpen className="h-3.5 w-3.5 opacity-40" />}
                </button>
                <button onClick={() => { api.api.select([e.id]); api.api.zorder("up"); }} className="press-effect rounded-lg p-1 hover:bg-black/5" title="Naik"><ChevronUp className="h-3.5 w-3.5" /></button>
                <button onClick={() => { api.api.select([e.id]); api.api.zorder("down"); }} className="press-effect rounded-lg p-1 hover:bg-black/5" title="Turun"><ChevronDown className="h-3.5 w-3.5" /></button>
                <button onClick={() => { api.api.select([e.id]); api.api.deleteSel(); }} className="press-effect rounded-lg p-1 text-red-500 hover:bg-red-50" title="Hapus"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            );
          })}
          {!els.length && <p className="text-[11px] font-medium opacity-50">Kanvas masih kosong — tambah template/elemen dulu.</p>}
        </div>
      </div>
    );
  }

  if (panel === "qr") return <QrPanel api={api} />;
  return null;
}

/* ===================== AI panel ===================== */
function AiPanel({ api }: { api: EditorApi }) {
  const [prompt, setPrompt] = useState("");
  const [instr, setInstr] = useState("");
  const [busy, setBusy] = useState(false);
  const parse = prompt.trim() ? parsePrompt(prompt) : null;
  const typo = parse ? suggestTypography(parse.jenis) : null;
  const cap = parse ? generateCaption(parse.jenis) : null;
  return (
    <div>
      <p className="mb-1 text-[13px] font-black">AI Design Generator</p>
      <p className="mb-2 text-[10px] font-medium opacity-60">Tulis dalam bahasa Indonesia, mis. "poster promo diskon 40% ayam geprek warna orange premium".</p>
      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        rows={2}
        className="mb-2 w-full rounded-xl border border-current/15 bg-transparent px-3 py-2 text-[12px] font-semibold outline-none focus:border-orange-400"
        placeholder="Deskripsi desain yang kamu mau…"
      />
      <div className="mb-3 flex gap-1.5">
        <button
          disabled={!prompt.trim() || busy}
          onClick={async () => {
            setBusy(true);
            await api.api.aiImage(prompt);
            setBusy(false);
          }}
          className="press-effect flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-orange-600 py-2.5 text-[11px] font-black text-white transition hover:bg-orange-700 disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Gambar AI
        </button>
        <button
          disabled={!prompt.trim()}
          onClick={() => api.api.aiBackground(prompt)}
          className="press-effect flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-orange-400 bg-orange-50 py-2.5 text-[11px] font-black text-orange-700 transition hover:bg-orange-100 disabled:opacity-40"
        >
          <Wand2 className="h-4 w-4" /> Latar Pintar
        </button>
      </div>
      {parse && (
        <div className="mb-3 rounded-xl border border-current/10 p-2.5">
          <p className="text-[10px] font-black uppercase tracking-widest opacity-50">Rekomendasi AI</p>
          <p className="mt-1 text-[11px] font-bold">Tema: {THEMES.find((t) => t.key === parse.tema)?.name} • Jenis: {parse.jenis}</p>
          {typo && (
            <button onClick={() => api.api.aiApply(`font ${typo.judul} untuk semua teks`)} className="press-effect mt-1.5 w-full rounded-lg bg-black/5 px-2 py-1.5 text-left text-[10px] font-bold hover:bg-black/10">
              ✍️ Font: <b>{typo.judul}</b> + {typo.isi} — {typo.alasan} (klik utk terapkan)
            </button>
          )}
          {cap && (
            <div className="mt-1.5 space-y-1">
              <button onClick={() => api.api.addElements([headEl(cap.headline, api.design)])} className="press-effect w-full rounded-lg bg-black/5 px-2 py-1.5 text-left text-[10px] font-bold hover:bg-black/10">
                🔥 Headline: “{cap.headline}” (klik utk tambah)
              </button>
              <button onClick={() => api.api.addElements([subEl(cap.sub, api.design)])} className="press-effect w-full rounded-lg bg-black/5 px-2 py-1.5 text-left text-[10px] font-bold hover:bg-black/10">
                💬 Caption: “{cap.caption.slice(0, 40)}…” (klik utk tambah)
              </button>
            </div>
          )}
          <div className="mt-1.5 flex flex-wrap gap-1">
            {api.design && suggestLayoutsMini(api.design.w, api.design.h).map((l) => (
              <span key={l.name} className="rounded-lg bg-black/5 px-2 py-1 text-[9px] font-bold">{l.name}: {l.desc}</span>
            ))}
          </div>
        </div>
      )}
      <p className="mb-1 text-[13px] font-black">AI Edit (instruksi Indonesia)</p>
      <p className="mb-2 text-[10px] font-medium opacity-60">Contoh: "ubah background menjadi orange premium, buat ayam geprek terlihat menggugah selera, pertahankan teks dan logo" → hanya bagian yang diminta yang berubah.</p>
      <textarea
        value={instr}
        onChange={(e) => setInstr(e.target.value)}
        rows={2}
        className="mb-2 w-full rounded-xl border border-current/15 bg-transparent px-3 py-2 text-[12px] font-semibold outline-none focus:border-orange-400"
        placeholder="Instruksi pengubahan desain…"
      />
      <button
        disabled={!instr.trim()}
        onClick={() => api.api.aiApply(instr)}
        className="press-effect flex w-full items-center justify-center gap-1.5 rounded-xl bg-neutral-900 py-2.5 text-[11px] font-black text-white transition hover:bg-black disabled:opacity-40"
      >
        <WandSparkles className="h-4 w-4" /> Terapkan AI Edit
      </button>
    </div>
  );
}

function suggestLayoutsMini(w: number, h: number) {
  const portrait = h > w;
  return [
    { name: portrait ? "Hero Tengah" : "Hero Kiri", desc: portrait ? "judul tengah, foto bawah, CTA bawah" : "judul kiri, foto kanan, CTA bawah" },
    { name: "Badge Sudut", desc: "diskon menancap di pojok atas-kanan" },
  ];
}

function headEl(text: string, d: { w: number; h: number }): StudioElement {
  return {
    id: uid(), type: "text", x: d.w * 0.1, y: d.h * 0.08, rot: 0, opacity: 1, text,
    fontSize: Math.round(d.w * 0.09), fontFamily: "Anton", bold: true, italic: false,
    fill: BRAND.orangeDeep, fillGradient: null, stroke: "", strokeWidth: 0,
    letterSpacing: 1, lineHeight: 1.05, align: "center", width: d.w * 0.8,
    curve: null, bg: null, shadow: null, glow: null,
  } as TextEl;
}

function subEl(text: string, d: { w: number; h: number }): StudioElement {
  return {
    id: uid(), type: "text", x: d.w * 0.1, y: d.h * 0.2, rot: 0, opacity: 1, text,
    fontSize: Math.round(d.w * 0.036), fontFamily: "Poppins", bold: false, italic: false,
    fill: "#44403C", fillGradient: null, stroke: "", strokeWidth: 0,
    letterSpacing: 0, lineHeight: 1.5, align: "center", width: d.w * 0.8,
    curve: null, bg: null, shadow: null, glow: null,
  } as TextEl;
}

/* ===================== QR & Barcode panel ===================== */
function QrPanel({ api }: { api: EditorApi }) {
  const [qr, setQr] = useState("https://ayamgepreksambalijo.vercel.app");
  const [fg, setFg] = useState("#111111");
  const [bg, setBg] = useState("#FFFFFF");
  const [bc, setBc] = useState("AGSI-0001");
  return (
    <div>
      <p className="mb-1 text-[13px] font-black">QR Code Generator</p>
      <input value={qr} onChange={(e) => setQr(e.target.value)} className="mb-1.5 w-full rounded-xl border border-current/15 bg-transparent px-3 py-2 text-[12px] font-semibold outline-none focus:border-orange-400" placeholder="URL / teks" />
      <div className="mb-2 flex items-center gap-2">
        <label className="flex items-center gap-1 text-[10px] font-bold">Warna <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} className="h-7 w-9 rounded" /></label>
        <label className="flex items-center gap-1 text-[10px] font-bold">Latar <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-7 w-9 rounded" /></label>
        <button onClick={() => api.api.addQr(qr, fg, bg)} className="press-effect flex-1 rounded-xl bg-orange-600 py-2 text-[11px] font-black text-white hover:bg-orange-700">Tambah QR</button>
      </div>
      <p className="mb-1 mt-3 text-[13px] font-black">Barcode Generator (CODE128)</p>
      <input value={bc} onChange={(e) => setBc(e.target.value)} className="mb-1.5 w-full rounded-xl border border-current/15 bg-transparent px-3 py-2 text-[12px] font-semibold outline-none focus:border-orange-400" placeholder="Kode produk/anggota" />
      <button onClick={() => api.api.addBarcode(bc)} className="press-effect w-full rounded-xl bg-neutral-900 py-2 text-[11px] font-black text-white hover:bg-black">Tambah Barcode</button>
    </div>
  );
}

/* ===================== PANEL PROPERTI ===================== */
export function StudioPropsPanel({ api, compact }: { api: EditorApi; compact?: boolean }) {
  const selId = api.sel[0];
  const el = api.design.elements.find((e) => e.id === selId);
  const num = (v: string) => Number(v) || 0;
  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div className="mb-2">
      <label className="mb-0.5 block text-[9px] font-black uppercase tracking-widest opacity-50">{label}</label>
      {children}
    </div>
  );
  const slider = (label: string, value: number, min: number, max: number, on: (v: number) => void, up?: () => void) => (
    <Row label={label}>
      <div className="flex items-center gap-2">
        <input
          type="range" min={min} max={max} value={value}
          onChange={(e) => on(num(e.target.value))}
          onPointerUp={up}
          onTouchEnd={up}
          className="h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-neutral-300 accent-orange-600"
        />
        <span className="w-9 text-right text-[10px] font-black">{value}</span>
      </div>
    </Row>
  );

  // ===== tanpa seleksi → properti LATAR =====
  if (!el) {
    return (
      <div>
        <p className="mb-2 text-[13px] font-black">Latar Kanvas</p>
        <Row label="Warna Latar">
          <div className="flex flex-wrap gap-1.5">
            {["#FFFFFF", "#FFF7ED", "#FFEDD5", BRAND.orange, BRAND.orangeDeep, BRAND.sambalIjo, "#14532D", "#1C1917"].map((c) => (
              <button
                key={c}
                onClick={() => api.api.setBg({ kind: "color", color: c, gradient: null, src: null, opacity: 1 })}
                className="h-8 w-8 rounded-lg border border-black/10"
                style={{ background: c }}
              />
            ))}
            <input
              type="color"
              onChange={(e) => api.api.setBg({ kind: "color", color: e.target.value, gradient: null, src: null, opacity: 1 })}
              className="h-8 w-9 rounded-lg border border-black/10"
              title="Warna kustom"
            />
          </div>
        </Row>
        <Row label="Gradasi Latar">
          <div className="flex gap-1.5">
            {THEMES.map((t) => (
              <button
                key={t.key}
                onClick={() => api.api.setBg({ kind: "gradient", color: t.colors[0], gradient: { from: t.colors[0], to: t.colors[2], angle: 160 }, src: null, opacity: 1 })}
                className="h-8 w-8 rounded-lg border border-black/10"
                style={{ background: `linear-gradient(135deg, ${t.colors[0]}, ${t.colors[2]})` }}
                title={t.name}
              />
            ))}
          </div>
        </Row>
        <p className="text-[10px] font-medium opacity-50">Latar gambar HD: tab AI → "Latar Pintar", atau unggah gambar di tab Gambar lalu posisikan paling belakang.</p>
        {!compact && (
          <div className="mt-3 rounded-xl border border-current/10 p-2.5">
            <p className="text-[10px] font-black uppercase tracking-widest opacity-50">Kanvas</p>
            <p className="mt-1 text-[11px] font-bold">{api.design.w} × {api.design.h} px</p>
            <p className="text-[10px] font-medium opacity-60">Ganti ukuran lewat memilih template baru.</p>
          </div>
        )}
      </div>
    );
  }

  const up = () => api.api.commit();

  return (
    <div>
      <p className="mb-2 text-[13px] font-black">
        Properti: {el.type === "text" ? "Teks" : el.type === "image" ? "Gambar" : el.type === "group" ? "Grup" : el.type === "qr" ? "QR" : el.type === "barcode" ? "Barcode" : "Bentuk"}
      </p>

      <Row label="Posisi & Rotasi">
        <div className="grid grid-cols-3 gap-1.5">
          <input type="number" value={Math.round(el.x)} onChange={(e) => api.api.updateEl(el.id, { x: num(e.target.value) } as Partial<StudioElement>, false)} onPointerUp={up} className="w-full rounded-lg border border-current/15 bg-transparent px-2 py-1.5 text-[11px] font-bold outline-none" title="X" />
          <input type="number" value={Math.round(el.y)} onChange={(e) => api.api.updateEl(el.id, { y: num(e.target.value) } as Partial<StudioElement>, false)} onPointerUp={up} className="w-full rounded-lg border border-current/15 bg-transparent px-2 py-1.5 text-[11px] font-bold outline-none" title="Y" />
          <input type="number" value={Math.round(el.rot)} onChange={(e) => api.api.updateEl(el.id, { rot: num(e.target.value) } as Partial<StudioElement>, false)} onPointerUp={up} className="w-full rounded-lg border border-current/15 bg-transparent px-2 py-1.5 text-[11px] font-bold outline-none" title="Rotasi°" />
        </div>
      </Row>
      {slider("Transparansi", Math.round(el.opacity * 100), 5, 100, (v) => api.api.updateEl(el.id, { opacity: v / 100 } as Partial<StudioElement>, false), up)}

      {el.type === "text" && (
        <>
          <Row label="Isi Teks">
            <textarea
              value={el.text}
              rows={2}
              onChange={(e) => api.api.updateEl(el.id, { text: e.target.value } as Partial<StudioElement>, false)}
              onBlur={up}
              className="w-full rounded-xl border border-current/15 bg-transparent px-3 py-2 text-[12px] font-semibold outline-none focus:border-orange-400"
            />
          </Row>
          <div className="grid grid-cols-2 gap-1.5">
            <Row label="Font">
              <select
                value={el.fontFamily}
                onChange={(e) => api.api.updateEl(el.id, { fontFamily: e.target.value } as Partial<StudioElement>)}
                className="w-full rounded-lg border border-current/15 bg-transparent px-2 py-1.5 text-[11px] font-bold outline-none"
              >
                {FONTS.map((f) => (
                  <option key={f.name} value={f.name} disabled={f.premium && !api.premium}>
                    {f.name}{f.premium && !api.premium ? " (PRO)" : ""}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Rata">
              <select value={el.align} onChange={(e) => api.api.updateEl(el.id, { align: e.target.value as TextEl["align"] } as Partial<StudioElement>)} className="w-full rounded-lg border border-current/15 bg-transparent px-2 py-1.5 text-[11px] font-bold outline-none">
                <option value="left">Kiri</option>
                <option value="center">Tengah</option>
                <option value="right">Kanan</option>
              </select>
            </Row>
          </div>
          {slider("Ukuran", el.fontSize, 8, Math.round(api.design.w * 0.4), (v) => api.api.updateEl(el.id, { fontSize: v } as Partial<StudioElement>, false), up)}
          {slider("Jarak Huruf", el.letterSpacing, -5, 40, (v) => api.api.updateEl(el.id, { letterSpacing: v } as Partial<StudioElement>, false), up)}
          {slider("Tinggi Baris", Math.round(el.lineHeight * 100), 80, 250, (v) => api.api.updateEl(el.id, { lineHeight: v / 100 } as Partial<StudioElement>, false), up)}
          <div className="mb-2 flex gap-1.5">
            <button onClick={() => api.api.updateEl(el.id, { bold: !el.bold } as Partial<StudioElement>)} className={cn("press-effect flex-1 rounded-xl border border-current/10 py-2 text-[11px] font-black", el.bold && "bg-orange-600 text-white")}>B</button>
            <button onClick={() => api.api.updateEl(el.id, { italic: !el.italic } as Partial<StudioElement>)} className={cn("press-effect flex-1 rounded-xl border border-current/10 py-2 text-[11px] font-black italic", el.italic && "bg-orange-600 text-white")}>I</button>
            <label className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-current/10 py-2 text-[11px] font-black">
              Warna
              <input type="color" value={el.fill} onChange={(e) => api.api.updateEl(el.id, { fill: e.target.value, fillGradient: null } as Partial<StudioElement>, false)} onPointerUp={up} className="h-6 w-8 rounded" />
            </label>
          </div>
          <div className="mb-2 flex gap-1.5">
            <button
              onClick={() => api.api.updateEl(el.id, { fillGradient: el.fillGradient ? null : { from: BRAND.orange, to: BRAND.gold, angle: 120 } } as Partial<StudioElement>)}
              className={cn("press-effect flex-1 rounded-xl border border-current/10 py-2 text-[10px] font-black", el.fillGradient && "bg-orange-600 text-white")}
            >
              Gradasi
            </button>
            <button
              onClick={() => api.api.updateEl(el.id, { curve: el.curve === null ? Math.round(api.design.w * 0.22) : null } as Partial<StudioElement>)}
              className={cn("press-effect flex-1 rounded-xl border border-current/10 py-2 text-[10px] font-black", el.curve !== null && "bg-orange-600 text-white")}
            >
              Lengkung
            </button>
            {el.curve !== null && slider("Radius", Math.abs(el.curve), 40, Math.round(api.design.w * 0.6), (v) => api.api.updateEl(el.id, { curve: v } as Partial<StudioElement>, false), up)}
          </div>
          {slider("Outline", el.strokeWidth, 0, 14, (v) => api.api.updateEl(el.id, { strokeWidth: v, stroke: v > 0 ? el.stroke || "#7C2D12" : "" } as Partial<StudioElement>, false), up)}
          <Row label="Warna Outline">
            <input type="color" value={el.stroke || "#7C2D12"} onChange={(e) => api.api.updateEl(el.id, { stroke: e.target.value, strokeWidth: el.strokeWidth || 3 } as Partial<StudioElement>, false)} onPointerUp={up} className="h-8 w-14 rounded" />
          </Row>
          <button
            onClick={() => api.api.updateEl(el.id, { bg: el.bg ? null : { color: BRAND.orange, padding: 14, radius: 16 } } as Partial<StudioElement>)}
            className={cn("press-effect mb-2 w-full rounded-xl border border-current/10 py-2 text-[10px] font-black", el.bg && "bg-orange-600 text-white")}
          >
            Latar Teks
          </button>
          {el.bg && slider("Padding", el.bg.padding, 0, 60, (v) => api.api.updateEl(el.id, { bg: { ...el.bg!, padding: v } } as Partial<StudioElement>, false), up)}
        </>
      )}

      {el.type === "image" && (
        <>
          {slider("Kecerahan", el.filters.brightness, 20, 200, (v) => api.api.updateEl(el.id, { filters: { ...el.filters, brightness: v } } as Partial<StudioElement>, false), up)}
          {slider("Kontras", el.filters.contrast, 20, 200, (v) => api.api.updateEl(el.id, { filters: { ...el.filters, contrast: v } } as Partial<StudioElement>, false), up)}
          {slider("Saturasi", el.filters.saturation, 0, 200, (v) => api.api.updateEl(el.id, { filters: { ...el.filters, saturation: v } } as Partial<StudioElement>, false), up)}
          {slider("Rona (Temperature)", el.filters.hue, 0, 360, (v) => api.api.updateEl(el.id, { filters: { ...el.filters, hue: v } } as Partial<StudioElement>, false), up)}
          {slider("Blur", el.filters.blur, 0, 20, (v) => api.api.updateEl(el.id, { filters: { ...el.filters, blur: v } } as Partial<StudioElement>, false), up)}
          {slider("Sepia", el.filters.sepia, 0, 100, (v) => api.api.updateEl(el.id, { filters: { ...el.filters, sepia: v } } as Partial<StudioElement>, false), up)}
          {slider("Hitam Putih", el.filters.grayscale, 0, 100, (v) => api.api.updateEl(el.id, { filters: { ...el.filters, grayscale: v } } as Partial<StudioElement>, false), up)}
          {slider("Penajaman (Sharpen)", el.filters.sharpen, 0, 100, (v) => api.api.updateEl(el.id, { filters: { ...el.filters, sharpen: v } } as Partial<StudioElement>, false), up)}
          {slider("Vignette", el.filters.vignette, 0, 100, (v) => api.api.updateEl(el.id, { filters: { ...el.filters, vignette: v } } as Partial<StudioElement>, false), up)}
          <button onClick={() => api.api.bakeSelFilters()} className="press-effect mb-2 w-full rounded-xl border border-current/10 py-2 text-[10px] font-black hover:bg-black/5">
            🔥 Terapkan Permanen (bake)
          </button>
          <Row label="Topeng (Mask)">
            <div className="flex gap-1.5">
              {(["none", "circle", "rounded"] as const).map((m) => (
                <button key={m} onClick={() => api.api.updateEl(el.id, { mask: m } as Partial<StudioElement>)} className={cn("press-effect flex-1 rounded-xl border border-current/10 py-2 text-[10px] font-black", el.mask === m && "bg-orange-600 text-white")}>
                  {m === "none" ? "Bebas" : m === "circle" ? "Lingkaran" : "Bulat Sudut"}
                </button>
              ))}
            </div>
          </Row>
          {el.mask === "rounded" && slider("Radius Sudut", el.radius, 0, 200, (v) => api.api.updateEl(el.id, { radius: v } as Partial<StudioElement>, false), up)}
          <CropTool api={api} el={el} />
          <div className="mb-2 flex gap-1.5">
            <button onClick={() => api.api.flipSel("x")} className="press-effect flex-1 rounded-xl border border-current/10 py-2 text-[10px] font-black hover:bg-black/5">Balik Horizontal</button>
            <button onClick={() => api.api.flipSel("y")} className="press-effect flex-1 rounded-xl border border-current/10 py-2 text-[10px] font-black hover:bg-black/5">Balik Vertikal</button>
          </div>
          <button onClick={() => api.api.bgRemoveSel()} className="press-effect mb-1.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 py-2.5 text-[11px] font-black text-white shadow-lg shadow-orange-600/25 hover:from-orange-700">
            ✨ Hapus Latar Otomatis
          </button>
          <button
            onClick={() => api.api.eraseSel(true)}
            className="press-effect flex w-full items-center justify-center gap-1.5 rounded-xl border border-current/10 py-2 text-[10px] font-black hover:bg-black/5"
            title="Aktifkan penghapus → sapu di gambar → tekan lagi utk selesai"
          >
            <Scissors className="h-3.5 w-3.5" /> Penghapus (sapu di kanvas)
          </button>
        </>
      )}

      {el.type === "shape" && (
        <>
          <Row label="Warna Isi">
            <div className="flex items-center gap-2">
              <input type="color" value={el.fill.startsWith("#") ? el.fill : BRAND.orange} onChange={(e) => api.api.updateEl(el.id, { fill: e.target.value, fillGradient: null } as Partial<StudioElement>, false)} onPointerUp={up} className="h-8 w-14 rounded" />
              <button
                onClick={() => api.api.updateEl(el.id, { fillGradient: el.fillGradient ? null : { from: BRAND.orange, to: BRAND.gold, angle: 135 } } as Partial<StudioElement>)}
                className={cn("press-effect flex-1 rounded-xl border border-current/10 py-2 text-[10px] font-black", el.fillGradient && "bg-orange-600 text-white")}
              >
                Gradasi
              </button>
            </div>
          </Row>
          {slider("Tebal Garis", el.strokeWidth, 0, 20, (v) => api.api.updateEl(el.id, { strokeWidth: v, stroke: v > 0 ? el.stroke || BRAND.dark : "" } as Partial<StudioElement>, false), up)}
          {el.shape === "rect" && slider("Sudut", el.cornerRadius, 0, Math.round(el.h / 2), (v) => api.api.updateEl(el.id, { cornerRadius: v } as Partial<StudioElement>, false), up)}
          {(el.shape === "star" || el.shape === "polygon") && slider("Jumlah Sisi", el.sides, 3, 12, (v) => api.api.updateEl(el.id, { sides: v } as Partial<StudioElement>, false), up)}
          {el.shape === "star" && slider("Rasio Dalam", Math.round(el.innerRatio * 100), 10, 90, (v) => api.api.updateEl(el.id, { innerRatio: v / 100 } as Partial<StudioElement>, false), up)}
        </>
      )}

      {(el.type === "qr" || el.type === "barcode") && (
        <Row label={el.type === "qr" ? "Isi QR (URL/teks)" : "Isi Barcode"}>
          <div className="flex gap-1.5">
            <input
              value={el.data}
              onChange={(e) => api.api.updateEl(el.id, { data: e.target.value } as Partial<StudioElement>, false)}
              onBlur={up}
              className="min-w-0 flex-1 rounded-lg border border-current/15 bg-transparent px-2 py-1.5 text-[11px] font-bold outline-none"
            />
            <button
              onClick={async () => {
                if (el.type === "qr") {
                  const { makeQrDataUrl } = await import("@/lib/studio/image-tools");
                  api.api.updateEl(el.id, { src: await makeQrDataUrl(el.data, 512, el.fg, el.bg) } as Partial<StudioElement>);
                } else {
                  const { makeBarcodeDataUrl } = await import("@/lib/studio/image-tools");
                  api.api.updateEl(el.id, { src: await makeBarcodeDataUrl(el.data, el.w, el.h, el.fg) } as Partial<StudioElement>);
                }
                api.api.commit();
              }}
              className="press-effect rounded-xl bg-orange-600 px-3 text-[10px] font-black text-white"
            >
              Segarkan
            </button>
          </div>
        </Row>
      )}

      {/* Efek bayangan / glow untuk semua jenis */}
      <p className="mb-1 mt-3 text-[10px] font-black uppercase tracking-widest opacity-50">Efek</p>
      <div className="mb-2 flex gap-1.5">
        <button
          onClick={() => api.api.updateEl(el.id, { shadow: el.shadow ? null : { color: "#00000055", blur: 18, offsetX: 4, offsetY: 6 } } as Partial<StudioElement>)}
          className={cn("press-effect flex-1 rounded-xl border border-current/10 py-2 text-[10px] font-black", el.shadow && "bg-orange-600 text-white")}
        >
          Bayangan
        </button>
        <button
          onClick={() => api.api.updateEl(el.id, { glow: el.glow ? null : { color: "#FDE68ACC", blur: 26 } } as Partial<StudioElement>)}
          className={cn("press-effect flex-1 rounded-xl border border-current/10 py-2 text-[10px] font-black", el.glow && "bg-orange-600 text-white")}
        >
          Glow
        </button>
        {el.shadow && slider("Blur Bayangan", el.shadow.blur, 0, 60, (v) => api.api.updateEl(el.id, { shadow: { ...el.shadow!, blur: v } } as Partial<StudioElement>, false), up)}
      </div>
    </div>
  );
}

function CropTool({ api, el }: { api: EditorApi; el: Extract<StudioElement, { type: "image" }> }) {
  const [pct, setPct] = useState({ l: 0, t: 0, r: 0, b: 0 });
  return (
    <div className="mb-2 rounded-xl border border-current/10 p-2">
      <p className="mb-1 text-[9px] font-black uppercase tracking-widest opacity-50">Potong (%)</p>
      {(["l", "t", "r", "b"] as const).map((k) => (
        <div key={k} className="flex items-center gap-2">
          <span className="w-8 text-[10px] font-black uppercase">{k}</span>
          <input
            type="range" min={0} max={45} value={pct[k]}
            onChange={(e) => setPct({ ...pct, [k]: Number(e.target.value) })}
            className="h-1.5 min-w-0 flex-1 accent-orange-600"
          />
        </div>
      ))}
      <button onClick={() => api.api.cropSel(pct)} className="press-effect mt-1 w-full rounded-lg bg-black/5 py-1.5 text-[10px] font-black hover:bg-black/10">Terapkan Potong</button>
    </div>
  );
}
