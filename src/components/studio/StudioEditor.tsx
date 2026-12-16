"use client";

/**
 * StudioEditor.tsx — INTI AGSI POSTER & BANNER STUDIO (v1.4.0).
 *
 * Editor kanvas WYSIWYG berbasis Konva.js: state React (Design JSON) adalah
 * sumber kebenaran; node Konva dibangun ulang dari state (desain kecil —
 * <100 elemen) sehingga undo/redo/autosave/ekspor konsisten & bebas bug
 * sinkronisasi. Interaksi: tap/klik pilih, shift+tap multi-pilih, seret
 * kanvas kosong = seleksi karet, seret elemen = pindah (dgn snap & garis
 * bantu), transformer = resize/rotate, dua-ketuk teks = edit inline,
 * cubit/roda = zoom. Fitur: lock, duplikat, salin-tempel, group/ungroup,
 * urutan lapisan, grid, flip, teks melengkung, eraser, hapus latar, filter
 * foto (bake dari sumber asli — tanpa kompounding), QR/barcode, autosave
 * (debounce 1,2 dtk + snapshot versi di server).
 */
import Konva from "konva";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft, Copy, FlipHorizontal, FlipVertical, Grid3x3, Group, Layers, Lock,
  Magnet, Minus, Plus, Redo2, Save, Scissors, Sparkles, SquareStack, Trash2,
  Type as TypeIcon, Ungroup, Undo2, Unlock, ZoomIn, ZoomOut, Shapes, ImageIcon,
  Wand2, QrCode as QrIcon, Palette, LayoutTemplate, ChevronDown,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useNoticeStore } from "@/lib/store";
import type { AppUser } from "@/lib/types";
import { BRAND, FONTS, THEMES, ensureFontsLoaded } from "@/lib/studio/brand";
import { bakeFilters, erasePoints, makeBarcodeDataUrl, makeQrDataUrl, removeBackground, cropImage, fileToDataUrl } from "@/lib/studio/image-tools";
import { applyAiInstruction, proceduralBackground, parsePrompt } from "@/lib/studio/ai";
import { TEMPLATES } from "@/lib/studio/templates";
import {
  cloneElement, DEFAULT_FILTERS, forEachElement, uid,
  type Design, type GroupEl, type ImageEl, type QrEl, type BarcodeEl,
  type ShapeEl, type StudioElement, type StudioProject, type TextEl,
} from "@/lib/studio/types";
import { StudioLeftPanel, StudioPropsPanel, type PanelTab } from "./StudioPanels";
import { StudioExportModal } from "./StudioExportModal";

/* ================= util kecil ================= */
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export type EditorApi = {
  design: Design;
  sel: string[];
  premium: boolean;
  dark: boolean;
  panel: PanelTab | null;
  zoom: number;
  showGrid: boolean;
  snap: boolean;
  saving: "saved" | "saving" | "dirty";
  canUndo: boolean;
  canRedo: boolean;
  projectName: string;
  projectId: string;
  api: {
    logExport: (entry: { format: string; resolution: string; kb: number }) => void;
    select: (ids: string[]) => void;
    updateEl: (id: string, patch: Partial<StudioElement>, commit?: boolean) => void;
    commit: () => void;
    addElements: (els: StudioElement[]) => void;
    deleteSel: () => void;
    dupSel: () => void;
    copySel: () => void;
    pasteSel: () => void;
    groupSel: () => void;
    ungroupSel: () => void;
    zorder: (dir: "up" | "down" | "front" | "back") => void;
    toggleLock: (id: string) => void;
    toggleVisible: (id: string) => void;
    flipSel: (axis: "x" | "y") => void;
    applyTheme: (key: string) => void;
    addTemplate: (id: string) => void;
    aiApply: (instruction: string) => void;
    aiBackground: (prompt: string) => void;
    aiImage: (prompt: string) => Promise<void>;
    uploadImages: (files: FileList | File[]) => Promise<void>;
    setPanel: (p: PanelTab | null) => void;
    setDark: (d: boolean) => void;
    setZoom: (z: number) => void;
    setShowGrid: (v: boolean) => void;
    setSnap: (v: boolean) => void;
    setBg: (bg: Design["bg"]) => void;
    renameProject: (name: string) => void;
    bakeSelFilters: () => void;
    bgRemoveSel: () => void;
    eraseSel: (on: boolean) => void;
    cropSel: (pct: { l: number; t: number; r: number; b: number }) => void;
    addQr: (data: string, fg: string, bg: string) => void;
    addBarcode: (data: string) => void;
    exportStage: (opts: {
      format: "png" | "jpg" | "webp" | "pdf";
      targetLong: number;
      transparent: boolean;
      quality: number;
      dpi: number;
      onlySelected: boolean;
    }) => Promise<string>;
    thumbnail: () => string;
    undo: () => void;
    redo: () => void;
  };
};

export function StudioEditor({
  user,
  project,
  onBack,
}: {
  user: AppUser;
  project: StudioProject;
  onBack: () => void;
}) {
  const showNotice = useNoticeStore((s) => s.show);
  const premium = user.role === "ADMIN" || user.role === "OWNER";

  const [design, setDesign] = useState<Design>(JSON.parse(JSON.stringify(project.data)) as Design);
  const [sel, setSel] = useState<string[]>([]);
  const [zoom, setZoom] = useState(0.3);
  const [panel, setPanel] = useState<PanelTab | null>(null);
  const [dark, setDark] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [snap, setSnap] = useState(true);
  const [saving, setSaving] = useState<"saved" | "saving" | "dirty">("saved");
  const [name, setName] = useState(project.name);
  const [exportOpen, setExportOpen] = useState(false);
  const [editing, setEditing] = useState<{ id: string; x: number; y: number; value: string; fontSize: number; color: string } | null>(null);
  const [eraserOn, setEraserOn] = useState(false);
  const [, forceTick] = useState(0);

  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const layerRef = useRef<Konva.Layer | null>(null);
  const guideRef = useRef<Konva.Layer | null>(null);
  const trRef = useRef<Konva.Transformer | null>(null);
  const nodesRef = useRef<Map<string, Konva.Node>>(new Map());
  const imgCache = useRef<Map<string, HTMLImageElement>>(new Map());
  const historyRef = useRef<{ past: Design[]; future: Design[] }>({ past: [], future: [] });
  const clipboardRef = useRef<StudioElement[]>([]);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bakeTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const selRect = useRef<Konva.Rect | null>(null);
  const eraserStrokes = useRef<{ x: number; y: number; r: number }[]>([]);

  /* ================= riwayat (undo/redo) ================= */
  const pushHistory = useCallback((snap: Design) => {
    const h = historyRef.current;
    h.past.push(JSON.parse(JSON.stringify(snap)));
    if (h.past.length > 100) h.past.shift();
    h.future = [];
  }, []);

  const commit = useCallback(() => {
    forceTick((t) => t + 1);
    setSaving("dirty");
  }, []);

  /** Ubah desain dgn riwayat; live=true → tanpa snapshot (utk slider). */
  const mutate = useCallback(
    (fn: (d: Design) => void, opts?: { live?: boolean; snapshot?: boolean }) => {
      setDesign((prev) => {
        if (!opts?.live) pushHistory(prev);
        const next = JSON.parse(JSON.stringify(prev)) as Design;
        fn(next);
        return next;
      });
      commit();
    },
    [pushHistory, commit],
  );

  const undo = useCallback(() => {
    const h = historyRef.current;
    if (!h.past.length) return;
    setDesign((cur) => {
      h.future.push(JSON.parse(JSON.stringify(cur)));
      const prev = h.past.pop()!;
      return prev;
    });
    setSel([]);
    commit();
  }, [commit]);

  const redo = useCallback(() => {
    const h = historyRef.current;
    if (!h.future.length) return;
    setDesign((cur) => {
      h.past.push(JSON.parse(JSON.stringify(cur)));
      return h.future.pop()!;
    });
    setSel([]);
    commit();
  }, [commit]);

  /* ================= operasi elemen ================= */
  const updateEl = useCallback(
    (id: string, patch: Partial<StudioElement>, doHistory = true) => {
      mutate((d) => {
        const apply = (els: StudioElement[]): boolean => {
          for (let i = 0; i < els.length; i++) {
            const e = els[i];
            if (e.id === id) {
              els[i] = { ...e, ...patch } as StudioElement;
              return true;
            }
            if (e.type === "group" && apply(e.children)) return true;
          }
          return false;
        };
        apply(d.elements);
      }, doHistory ? undefined : { live: true });
    },
    [mutate],
  );

  const addElements = useCallback(
    (els: StudioElement[]) => {
      mutate((d) => {
        d.elements.push(...els);
      });
      setSel(els.map((e) => e.id));
    },
    [mutate],
  );

  const findSelNodes = useCallback(
    (d: Design): { el: StudioElement; parent: StudioElement[]; index: number }[] => {
      const out: { el: StudioElement; parent: StudioElement[]; index: number }[] = [];
      const walk = (els: StudioElement[]) => {
        els.forEach((e, i) => {
          if (sel.includes(e.id)) out.push({ el: e, parent: els, index: i });
          if (e.type === "group") walk(e.children);
        });
      };
      walk(d.elements);
      return out;
    },
    [sel],
  );

  const deleteSel = useCallback(() => {
    mutate((d) => {
      const hit = findSelNodes(d);
      for (const h of hit) h.parent.splice(h.index, 1);
    });
    setSel([]);
  }, [mutate, findSelNodes]);

  const dupSel = useCallback(() => {
    const copies: StudioElement[] = [];
    setDesign((prev) => {
      pushHistory(prev);
      const next = JSON.parse(JSON.stringify(prev)) as Design;
      const walk = (els: StudioElement[]) => {
        els.forEach((e) => {
          if (sel.includes(e.id)) copies.push(cloneElement(e, 24, 24));
        });
      };
      walk(next.elements);
      next.elements.push(...copies);
      return next;
    });
    setSel(copies.map((c) => c.id));
    commit();
  }, [sel, pushHistory, commit]);

  const copySel = useCallback(() => {
    const found: StudioElement[] = [];
    forEachElement(design.elements, (e) => {
      if (sel.includes(e.id)) found.push(JSON.parse(JSON.stringify(e)));
    });
    if (found.length) {
      clipboardRef.current = found;
      showNotice({ type: "info", autoCloseMs: 1800, title: "Tersalin", message: `${found.length} elemen siap ditempel.` });
    }
  }, [design, sel, showNotice]);

  const pasteSel = useCallback(() => {
    if (!clipboardRef.current.length) return;
    const copies = clipboardRef.current.map((e) => cloneElement(e, 32, 32));
    addElements(copies);
  }, [addElements]);

  const groupSel = useCallback(() => {
    if (sel.length < 2) return;
    let gid = "";
    mutate((d) => {
      const members: StudioElement[] = [];
      d.elements = d.elements.filter((e) => {
        if (sel.includes(e.id)) {
          members.push(e);
          return false;
        }
        return true;
      });
      if (members.length < 2) {
        d.elements.unshift(...members);
        return;
      }
      const minX = Math.min(...members.map((m) => m.x));
      const minY = Math.min(...members.map((m) => m.y));
      gid = uid();
      const g: GroupEl = {
        id: gid,
        type: "group",
        x: minX,
        y: minY,
        rot: 0,
        opacity: 1,
        children: members.map((m) => ({ ...m, x: m.x - minX, y: m.y - minY })),
      };
      d.elements.push(g);
    });
    if (gid) setSel([gid]);
    commit();
  }, [sel, mutate, commit]);

  const ungroupSel = useCallback(() => {
    const freed: string[] = [];
    mutate((d) => {
      const walk = (els: StudioElement[]): StudioElement[] =>
        els.flatMap((e) => {
          if (e.type === "group" && sel.includes(e.id)) {
            const kids = e.children.map((c) => ({ ...c, x: c.x + e.x, y: c.y + e.y, rot: c.rot + e.rot }));
            freed.push(...kids.map((k) => k.id));
            return kids;
          }
          if (e.type === "group") e.children = walk(e.children);
          return [e];
        });
      d.elements = walk(d.elements);
    });
    if (freed.length) setSel(freed);
    commit();
  }, [sel, mutate, commit]);

  const zorder = useCallback(
    (dir: "up" | "down" | "front" | "back") => {
      mutate((d) => {
        const hit = findSelNodes(d);
        for (const h of hit) {
          const [m] = h.parent.splice(h.index, 1);
          if (dir === "front") h.parent.push(m);
          else if (dir === "back") h.parent.unshift(m);
          else if (dir === "up") h.parent.splice(Math.min(h.index, h.parent.length), 0, m);
          else h.parent.splice(Math.max(0, h.index), 0, m);
        }
      });
    },
    [mutate, findSelNodes],
  );

  const toggleLock = useCallback(
    (id: string) => {
      const el = (() => {
        let f: StudioElement | null = null;
        forEachElement(design.elements, (e) => {
          if (e.id === id) f = e;
        });
        return f;
      })();
      updateEl(id, { locked: !(el as StudioElement | null)?.locked });
    },
    [design, updateEl],
  );

  const toggleVisible = useCallback(
    (id: string) => {
      const el = (() => {
        let f: StudioElement | null = null;
        forEachElement(design.elements, (e) => {
          if (e.id === id) f = e;
        });
        return f;
      })();
      updateEl(id, { visible: (el as StudioElement | null)?.visible === false });
    },
    [design, updateEl],
  );

  const flipSel = useCallback(
    (axis: "x" | "y") => {
      for (const id of sel) {
        const node = nodesRef.current.get(id);
        if (!node) continue;
        const el = design.elements.find((e) => e.id === id);
        if (el?.type === "image") {
          updateEl(id, axis === "x" ? { flipX: !el.flipX } : { flipY: !el.flipY });
        } else {
          node.scaleX(node.scaleX() * -1);
          layerRef.current?.batchDraw();
        }
      }
      commit();
    },
    [sel, design, updateEl, commit],
  );

  /* ================= brand/template/AI ================= */
  const applyTheme = useCallback(
    (key: string) => {
      const t = THEMES.find((x) => x.key === key);
      if (!t) return;
      const [bg, ink, accent, accent2] = t.colors;
      mutate((d) => {
        d.bg = { kind: "gradient", color: bg, gradient: { from: bg, to: accent, angle: 160 }, src: null, opacity: 1 };
        let idx = 0;
        forEachElement(d.elements, (e) => {
          if (e.type === "text" && e.fill === BRAND.dark) e.fill = ink;
          if (e.type === "text" && e.fill === BRAND.orangeDeep) e.fill = accent;
          if (e.type === "shape" && (e.fill === BRAND.orange || e.fill === BRAND.sambalIjo)) {
            e.fill = idx++ % 2 === 0 ? accent : accent2;
          }
        });
      });
      showNotice({ type: "success", autoCloseMs: 2200, title: `Tema ${t.name}`, message: "Warna Brand Kit diterapkan — elemen lain tidak berubah." });
    },
    [mutate, showNotice],
  );

  const addTemplate = useCallback(
    (id: string) => {
      const t = TEMPLATES.find((x) => x.id === id);
      if (!t) return;
      if (t.premium && !premium) {
        showNotice({ type: "error", title: "Template Premium", message: "Tersedia untuk akun Admin/Owner. Minta pemilik membuka akses." });
        return;
      }
      const d = t.build();
      mutate((cur) => {
        cur.w = d.w;
        cur.h = d.h;
        cur.bg = d.bg;
        cur.elements = d.elements;
      });
      setSel([]);
      setZoom(Math.min(0.5, 700 / d.w));
      commit();
    },
    [mutate, premium, commit, showNotice],
  );

  const aiApply = useCallback(
    (instruction: string) => {
      const { design: next, perubahan } = applyAiInstruction(design, instruction);
      pushHistory(design);
      setDesign(next);
      commit();
      showNotice({
        type: "success",
        autoCloseMs: 4200,
        title: "AI Edit selesai",
        message: perubahan.join(" • "),
      });
    },
    [design, pushHistory, commit, showNotice],
  );

  const aiBackground = useCallback(
    (prompt: string) => {
      const url = proceduralBackground(prompt, design.w, design.h);
      mutate((d) => {
        d.bg = { kind: "image", color: "#000000", gradient: null, src: url, opacity: 1 };
      });
      commit();
    },
    [design, mutate, commit],
  );

  const aiImage = useCallback(
    async (prompt: string) => {
      try {
        const res = await apiFetch("/api/studio/ai/image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt, w: design.w, h: design.h }),
        });
        if (res.status === 503) {
          showNotice({ type: "info", autoCloseMs: 3800, title: "Layanan AI gambar belum aktif", message: "Memakai generator latar pintar bawaan studio (prosedural HD)." });
          aiBackground(prompt);
          return;
        }
        const d = await res.json();
        if (!res.ok || !d.dataUrl) throw new Error(d.error ?? "gagal");
        const el: ImageEl = {
          id: uid(),
          type: "image",
          x: design.w * 0.15,
          y: design.h * 0.15,
          rot: 0,
          opacity: 1,
          src: d.dataUrl,
          w: design.w * 0.7,
          h: design.h * 0.7,
          crop: null,
          mask: "none",
          radius: 24,
          filters: { ...DEFAULT_FILTERS },
          flipX: false,
          flipY: false,
        };
        addElements([el]);
      } catch {
        showNotice({ type: "error", title: "AI gambar gagal", message: "Coba generator latar pintar (panel AI)." });
      }
    },
    [design, addElements, aiBackground, showNotice],
  );

  /* ================= gambar: unggah/olah ================= */
  const uploadImages = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files).filter((f) => /image\/(png|jpeg|webp|svg\+xml)/.test(f.type) || /\.(png|jpe?g|webp|svg)$/i.test(f.name));
      if (!list.length) {
        showNotice({ type: "error", title: "Berkas tidak didukung", message: "Gunakan JPG, PNG, WebP, atau SVG." });
        return;
      }
      const els: StudioElement[] = [];
      for (const f of list) {
        try {
          const src = await fileToDataUrl(f);
          const img = new Image();
          await new Promise((ok, err) => {
            img.onload = ok;
            img.onerror = err;
            img.src = src;
          });
          const maxW = design.w * 0.6;
          const scale = Math.min(1, maxW / Math.max(img.width, 1));
          els.push({
            id: uid(),
            type: "image",
            x: (design.w - img.width * scale) / 2,
            y: design.h * 0.2,
            rot: 0,
            opacity: 1,
            src,
            w: Math.round(img.width * scale),
            h: Math.round(img.height * scale),
            crop: null,
            mask: "none",
            radius: 16,
            filters: { ...DEFAULT_FILTERS },
            flipX: false,
            flipY: false,
          });
        } catch {
          showNotice({ type: "error", title: `Gagal memuat ${f.name}`, message: "Coba berkas lain." });
        }
      }
      if (els.length) addElements(els);
    },
    [design, addElements, showNotice],
  );

  const bakeSelFilters = useCallback(() => {
    const id = sel[0];
    if (!id) return;
    const el = design.elements.find((e) => e.id === id);
    if (el?.type !== "image") return;
    bakeFilters(el.src, el.filters, el.filters.sharpen, el.filters.vignette)
      .then((out) => {
        updateEl(id, {
          src: out,
          filters: { ...DEFAULT_FILTERS },
        } as Partial<StudioElement>);
        showNotice({ type: "success", autoCloseMs: 1600, title: "Efek diterapkan", message: "Penyesuaian dibakar ke gambar." });
      })
      .catch(() => showNotice({ type: "error", title: "Gagal menerapkan efek", message: "Coba gambar lain." }));
  }, [sel, design, updateEl, showNotice]);

  const bgRemoveSel = useCallback(() => {
    const id = sel[0];
    if (!id) return;
    const el = design.elements.find((e) => e.id === id);
    if (el?.type !== "image") return;
    if (!premium) {
      showNotice({ type: "error", title: "Fitur Premium", message: "Hapus latar tersedia untuk Admin/Owner." });
      return;
    }
    showNotice({ type: "info", autoCloseMs: 2600, title: "Memproses…", message: "Menghapus latar otomatis (kunci warna sudut)." });
    removeBackground(el.src, 30)
      .then((out) => {
        updateEl(id, { src: out, filters: { ...DEFAULT_FILTERS } } as Partial<StudioElement>);
        showNotice({ type: "success", title: "Latar dihapus ✓", message: "Tepi dihaluskan otomatis. Perbesar toleransi di panel bila perlu." });
      })
      .catch(() => showNotice({ type: "error", title: "Gagal hapus latar", message: "Foto mungkin tidak punya latar polos." }));
  }, [sel, design, premium, updateEl, showNotice]);

  const eraseSel = useCallback(
    (on: boolean) => {
      setEraserOn(on);
      if (!on && eraserStrokes.current.length && sel[0]) {
        const id = sel[0];
        const el = design.elements.find((e) => e.id === id);
        if (el?.type === "image") {
          erasePoints(el.src, eraserStrokes.current, el.w, el.h).then((out) => {
            updateEl(id, { src: out } as Partial<StudioElement>);
          });
        }
        eraserStrokes.current = [];
      }
    },
    [sel, design, updateEl],
  );

  const cropSel = useCallback(
    (pct: { l: number; t: number; r: number; b: number }) => {
      const id = sel[0];
      if (!id) return;
      const el = design.elements.find((e) => e.id === id);
      if (el?.type !== "image") return;
      const iw = el.w;
      const ih = el.h;
      const x = (pct.l / 100) * iw;
      const y = (pct.t / 100) * ih;
      const w = Math.max(8, iw * (1 - pct.l / 100 - pct.r / 100));
      const h = Math.max(8, ih * (1 - pct.t / 100 - pct.b / 100));
      cropImage(el.src, { x, y, w, h }).then((out) => {
        const scale = Math.min(1, el.w / w);
        updateEl(id, { src: out, w: Math.round(w * scale), h: Math.round(h * scale) } as Partial<StudioElement>);
      });
    },
    [sel, design, updateEl],
  );

  const addQr = useCallback(
    (data: string, fg: string, bg: string) => {
      makeQrDataUrl(data, 512, fg, bg).then((src) => {
        const size = Math.round(Math.min(design.w, design.h) * 0.28);
        const el: QrEl = {
          id: uid(), type: "qr", x: (design.w - size) / 2, y: design.h * 0.3, rot: 0, opacity: 1,
          data, size, fg, bg, src, shadow: null, glow: null,
        };
        addElements([el]);
      });
    },
    [design, addElements],
  );

  const addBarcode = useCallback(
    (data: string) => {
      const w = Math.round(design.w * 0.5);
      const h = Math.round(w * 0.28);
      makeBarcodeDataUrl(data, w, h).then((src) => {
        const el: BarcodeEl = {
          id: uid(), type: "barcode", x: (design.w - w) / 2, y: design.h * 0.35, rot: 0, opacity: 1,
          data, w, h, fg: "#111111", src, shadow: null, glow: null,
        };
        addElements([el]);
      });
    },
    [design, addElements],
  );

  /* ================= autosave ================= */
  const thumbnail = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return project.thumbnail ?? "";
    try {
      trRef.current?.nodes([]);
      guideRef.current?.visible(false);
      const out = stage.toDataURL({ pixelRatio: 300 / Math.max(design.w, design.h), mimeType: "image/jpeg", quality: 0.55 });
      guideRef.current?.visible(true);
      return out;
    } catch {
      guideRef.current?.visible(true);
      return project.thumbnail ?? "";
    }
  }, [design, project.thumbnail]);

  useEffect(() => {
    if (saving !== "dirty") return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      setSaving("saving");
      try {
        await apiFetch(`/api/studio/projects/${project.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: design, name, thumbnail: thumbnail() }),
        });
        setSaving("saved");
      } catch {
        setSaving("dirty");
        showNotice({ type: "error", autoCloseMs: 2600, title: "Autosave gagal", message: "Koneksi bermasalah — perubahan tetap ada di editor." });
      }
    }, 1200);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [design, name, saving, project.id, thumbnail, showNotice]);

  const renameProject = useCallback((n: string) => {
    setName(n);
    commit();
  }, [commit]);

  const setBg = useCallback(
    (bg: Design["bg"]) => {
      mutate((d) => {
        d.bg = bg;
      });
    },
    [mutate],
  );

  /** Catat riwayat ekspor ke proyek (PUT exportEntry — tanpa data). */
  const logExport = useCallback(
    (entry: { format: string; resolution: string; kb: number }) => {
      void apiFetch(`/api/studio/projects/${project.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exportEntry: { ...entry, at: new Date().toISOString() } }),
      }).catch(() => undefined);
    },
    [project.id],
  );

  /* ================= zoom & fit ================= */
  useEffect(() => {
    const fit = () => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const z = Math.min((wrap.clientWidth - 48) / design.w, (wrap.clientHeight - 48) / design.h, 1);
      setZoom(clamp(Math.max(0.05, z), 0.05, 3));
    };
    fit();
  }, [design.w, design.h]);

  const setZoomSafe = useCallback((z: number) => setZoom(clamp(z, 0.05, 8)), []);

  /* ================= pincah/roda zoom ================= */
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    let pinchDist = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1.08 : 1 / 1.08;
      setZoomSafe(zoomRef.current * dir);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2) {
        pinchDist = 0;
        return;
      }
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pinchDist > 0) setZoomSafe(zoomRef.current * (dist / pinchDist));
      pinchDist = dist;
    };
    const onTouchEnd = () => (pinchDist = 0);
    wrap.addEventListener("wheel", onWheel, { passive: false });
    wrap.addEventListener("touchmove", onTouchMove, { passive: false });
    wrap.addEventListener("touchend", onTouchEnd);
    return () => {
      wrap.removeEventListener("wheel", onWheel);
      wrap.removeEventListener("touchmove", onTouchMove);
      wrap.removeEventListener("touchend", onTouchEnd);
    };
  }, [setZoomSafe]);

  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  /* ================= render Konva ================= */
  const loadImageEl = useCallback((src: string, onReady: () => void) => {
    let im = imgCache.current.get(src);
    if (im) return im;
    im = new Image();
    im.onload = () => onReady();
    imgCache.current.set(src, im);
    im.src = src;
    return im;
  }, []);

  /** Bangun node Konva utk satu elemen (rekursif utk group). */
  const buildNode = useCallback(
    (el: StudioElement, layer: Konva.Layer, group?: Konva.Group): Konva.Node => {
      let node: Konva.Node;
      const shadowProps = (n: {
        shadowColor(c: string): void;
        shadowBlur(b: number): void;
        shadowOffset(o: { x: number; y: number }): void;
      }) => {
        if (el.shadow) {
          n.shadowColor(el.shadow.color);
          n.shadowBlur(el.shadow.blur);
          n.shadowOffset({ x: el.shadow.offsetX, y: el.shadow.offsetY });
        }
        if (el.glow) {
          n.shadowColor(el.glow.color);
          n.shadowBlur(el.glow.blur);
          n.shadowOffset({ x: 0, y: 0 });
        }
      };

      if (el.type === "group") {
        const g = new Konva.Group({
          id: el.id,
          x: el.x,
          y: el.y,
          rotation: el.rot,
          opacity: el.opacity,
          draggable: !el.locked,
        });
        for (const c of el.children) {
          const child = buildNode(c, layer, g);
          g.add(child as Konva.Shape);
        }
        node = g;
      } else if (el.type === "text") {
        if (el.curve !== null && el.curve !== 0) {
          const shape = new Konva.Shape({
            id: el.id,
            sceneFunc: (ctx, shapeObj) => drawCurvedText(ctx, shapeObj, el as TextEl),
            draggable: !el.locked,
          });
          shadowProps(shape);
          node = shape;
        } else {
          const t = new Konva.Text({
            id: el.id,
            x: el.x,
            y: el.y,
            text: el.text,
            fontSize: el.fontSize,
            fontFamily: el.fontFamily,
            fontStyle: `${el.italic ? "italic " : ""}${el.bold ? "bold" : "normal"}`.trim(),
            fill: el.fillGradient ? undefined : el.fill,
            width: el.width,
            align: el.align,
            lineHeight: el.lineHeight,
            letterSpacing: el.letterSpacing,
            stroke: el.stroke || undefined,
            strokeWidth: el.strokeWidth || undefined,
            strokeScaleEnabled: false,
            draggable: !el.locked,
          });
          if (el.fillGradient) {
            const rad = ((el.fillGradient.angle % 360) * Math.PI) / 180;
            t.fillLinearGradientStartPoint({ x: 0, y: 0 });
            t.fillLinearGradientEndPoint({ x: Math.cos(rad) * el.width, y: Math.sin(rad) * Math.max(el.fontSize, 40) });
            t.fillLinearGradientColorStops([0, el.fillGradient.from, 1, el.fillGradient.to]);
          }
          if (el.bg) {
            // latar teks: rect di belakang (dibuat sbg anak group sederhana)
            const pad = el.bg.padding;
            const tmp = new Konva.Text({ text: el.text, width: el.width, fontSize: el.fontSize, fontFamily: el.fontFamily, lineHeight: el.lineHeight, align: el.align });
            const size = tmp.measureSize(el.text);
            const lines = Math.max(1, Math.ceil(size.width / Math.max(el.width, 1)));
            const h = size.height * lines * el.lineHeight;
            const bgRect = new Konva.Rect({
              x: -pad,
              y: -pad,
              width: el.width + pad * 2,
              height: h + pad * 2,
              fill: el.bg.color,
              cornerRadius: el.bg.radius,
              listening: false,
            });
            const g = new Konva.Group({ id: el.id, x: el.x, y: el.y, rotation: el.rot, opacity: el.opacity, draggable: !el.locked });
            g.add(bgRect);
            t.x(0);
            t.y(0);
            g.add(t);
            node = g;
          } else {
            shadowProps(t);
            node = t;
          }
        }
      } else if (el.type === "image") {
        const im = loadImageEl(el.src, () => layer.batchDraw());
        const img = new Konva.Image({
          id: el.id,
          x: el.x,
          y: el.y,
          image: im?.complete ? im : undefined,
          width: el.w,
          height: el.h,
          rotation: el.rot,
          opacity: el.opacity,
          scaleX: el.flipX ? -1 : 1,
          scaleY: el.flipY ? -1 : 1,
          draggable: !el.locked,
          crop: el.crop ? { x: el.crop.x, y: el.crop.y, width: el.crop.w, height: el.crop.h } : undefined,
        });
        shadowProps(img);
        if (el.mask === "circle") {
          (img as unknown as { clipFunc(fn: (ctx: Konva.Context) => void): void }).clipFunc((ctx) => {
            ctx.beginPath();
            ctx.arc(el.w / 2, el.h / 2, Math.min(el.w, el.h) / 2, 0, Math.PI * 2, false);
          });
        } else if (el.mask === "rounded") {
          const r = Math.max(1, el.radius);
          (img as unknown as { clipFunc(fn: (ctx: Konva.Context) => void): void }).clipFunc((ctx) => {
            roundRectPath(ctx, 0, 0, el.w, el.h, r);
          });
        }
        node = img;
      } else if (el.type === "qr") {
        const im = el.src ? loadImageEl(el.src, () => layer.batchDraw()) : undefined;
        const img = new Konva.Image({
          id: el.id,
          x: el.x,
          y: el.y,
          image: im?.complete ? im : undefined,
          width: el.size,
          height: el.size,
          rotation: el.rot,
          opacity: el.opacity,
          draggable: !el.locked,
        });
        shadowProps(img);
        node = img;
      } else if (el.type === "barcode") {
        const im = el.src ? loadImageEl(el.src, () => layer.batchDraw()) : undefined;
        const img = new Konva.Image({
          id: el.id,
          x: el.x,
          y: el.y,
          image: im?.complete ? im : undefined,
          width: el.w,
          height: el.h,
          rotation: el.rot,
          opacity: el.opacity,
          draggable: !el.locked,
        });
        node = img;
      } else {
        const s = el as ShapeEl;
        const common = {
          id: el.id,
          x: s.x,
          y: s.y,
          rotation: s.rot,
          opacity: s.opacity,
          draggable: !s.locked,
          fill: s.fillGradient ? undefined : s.fill,
          stroke: s.stroke || undefined,
          strokeWidth: s.strokeWidth || undefined,
        };
        let sh: Konva.Shape;
        if (s.shape === "rect") {
          sh = new Konva.Rect({ ...common, width: s.w, height: s.h, cornerRadius: s.cornerRadius });
        } else if (s.shape === "ellipse") {
          sh = new Konva.Ellipse({ ...common, x: s.x + s.w / 2, y: s.y + s.h / 2, radiusX: s.w / 2, radiusY: s.h / 2 });
        } else if (s.shape === "triangle") {
          sh = new Konva.Line({ ...common, points: [s.w / 2, 0, s.w, s.h, 0, s.h], closed: true });
        } else if (s.shape === "star") {
          sh = new Konva.Star({ ...common, x: s.x + s.w / 2, y: s.y + s.h / 2, numPoints: s.sides, outerRadius: s.w / 2, innerRadius: (s.w / 2) * s.innerRatio });
        } else if (s.shape === "heart") {
          sh = new Konva.Shape({
            ...common,
            sceneFunc: (ctx, shp) => {
              const x = 0;
              const y = 0;
              const w = s.w;
              const h = s.h;
              ctx.beginPath();
              ctx.moveTo(x + w / 2, y + h);
              ctx.bezierCurveTo(x, y + h * 0.72, x, y + h * 0.34, x + w / 2, y + h * 0.26);
              ctx.bezierCurveTo(x + w, y + h * 0.34, x + w, y + h * 0.72, x + w / 2, y + h);
              ctx.closePath();
              ctx.fillStrokeShape(shp);
            },
          });
        } else {
          const pts = s.shape === "arrow" ? [0, s.h / 2, s.w, s.h / 2, s.w - 22, s.h / 2 - 16, s.w, s.h / 2, s.w - 22, s.h / 2 + 16] : [0, s.h / 2, s.w, s.h / 2];
          sh = new Konva.Line({ ...common, points: pts, tension: 0.3, closed: false, lineCap: "round" });
        }
        if (s.fillGradient) {
          sh.fillLinearGradientStartPoint({ x: 0, y: 0 });
          sh.fillLinearGradientEndPoint({ x: s.w, y: s.h });
          sh.fillLinearGradientColorStops([0, s.fillGradient.from, 1, s.fillGradient.to]);
        }
        shadowProps(sh);
        node = sh;
      }

      node.setAttr("__elId", el.id);
      if (group) {
        // posisi elemen anak relatif — node sudah dibangun dgn koordinat lokal
        return node;
      }
      node.visible(el.visible !== false);
      return node;
    },
    [loadImageEl],
  );

  /* ---------- render ulang layer saat design/zoom berubah ---------- */
  useEffect(() => {
    const stage = stageRef.current;
    const layer = layerRef.current;
    if (!stage || !layer) return;
    layer.destroyChildren();
    nodesRef.current.clear();

    // 1) latar
    const bg = design.bg;
    let bgNode: Konva.Shape;
    if (bg.kind === "image" && bg.src) {
      const im = loadImageEl(bg.src, () => layer.batchDraw());
      bgNode = new Konva.Rect({ id: "__bg", x: 0, y: 0, width: design.w, height: design.h, fillPatternImage: im?.complete ? im : undefined, listening: false });
      if (!im?.complete) {
        // gambarkan warna dasar dulu, gambar menyusul
        bgNode.fill(bg.color || "#ffffff");
      }
    } else if (bg.kind === "gradient" && bg.gradient) {
      const g = bg.gradient;
      bgNode = new Konva.Rect({ id: "__bg", x: 0, y: 0, width: design.w, height: design.h, listening: false });
      bgNode.fillLinearGradientStartPoint({ x: 0, y: 0 });
      bgNode.fillLinearGradientEndPoint({ x: Math.cos((g.angle * Math.PI) / 180) * design.w, y: Math.sin((g.angle * Math.PI) / 180) * design.h });
      bgNode.fillLinearGradientColorStops([0, g.from, 1, g.to]);
    } else {
      bgNode = new Konva.Rect({ id: "__bg", x: 0, y: 0, width: design.w, height: design.h, fill: bg.color || "#ffffff", listening: false });
    }
    bgNode.setAttr("__isBg", true);
    layer.add(bgNode);

    // 2) elemen
    for (const el of design.elements) {
      const n = buildNode(el, layer);
      layer.add(n as Konva.Shape);
      nodesRef.current.set(el.id, n);
      const wire = (nd: Konva.Node, elId: string) => {
        nd.on("click tap", (ev) => {
          ev.cancelBubble = true;
          const shift = ev.evt.shiftKey || ev.evt.metaKey || ev.evt.ctrlKey;
          setSel((prev) => {
            if (shift) return prev.includes(elId) ? prev.filter((p) => p !== elId) : [...prev, elId];
            return prev.length === 1 && prev[0] === elId ? prev : [elId];
          });
        });
        nd.on("dragstart", () => {
          setSel((prev) => (prev.includes(elId) ? prev : [elId]));
        });
        nd.on("dragmove", () => applySnap(nd));
        nd.on("dragend", () => {
          clearGuides();
          const pos = nd.getAbsolutePosition();
          const parent = nd.getParent();
          const abs = parent && parent.getAbsolutePosition ? { x: pos.x - parent.getAbsolutePosition().x, y: pos.y - parent.getAbsolutePosition().y } : pos;
          updateEl(elId, { x: Math.round(abs.x), y: Math.round(abs.y) }, false);
          commit();
        });
        nd.on("transformend", () => {
          const sx = nd.scaleX();
          const sy = nd.scaleY();
          const el = findEl(design, elId);
          if (!el) return;
          if (el.type === "image") {
            const w = Math.round(el.w * Math.abs(sx));
            const h = Math.round(el.h * Math.abs(sy));
            updateEl(elId, { w: Math.max(8, w), h: Math.max(8, h), flipX: sx < 0 ? true : el.flipX === true && sx > 0 ? false : el.flipX, flipY: sy < 0 ? true : el.flipY === true && sy > 0 ? false : el.flipY, x: Math.round(nd.x()), y: Math.round(nd.y()), rot: Math.round(nd.rotation()) } as Partial<StudioElement>, false);
            nd.scaleX(sx < 0 ? -1 : 1);
            nd.scaleY(sy < 0 ? -1 : 1);
          } else if (el.type === "group") {
            // bake skala group ke anak-anak
            const kids = (el as GroupEl).children.map((c) => ({ ...c, x: c.x * Math.abs(sx), y: c.y * Math.abs(sy), fontSize: c.type === "text" ? Math.max(8, Math.round((c as TextEl).fontSize * Math.abs(sx))) : (c as { fontSize?: number }).fontSize }));
            updateEl(elId, { children: kids, w: undefined, x: Math.round(nd.x()), y: Math.round(nd.y()), rot: Math.round(nd.rotation()) } as Partial<StudioElement>, false);
            nd.scaleX(1);
            nd.scaleY(1);
          } else if (el.type === "text") {
            const t = el as TextEl;
            updateEl(elId, { fontSize: Math.max(8, Math.round(t.fontSize * Math.abs(sx))), width: Math.max(40, Math.round(t.width * Math.abs(sx))), x: Math.round(nd.x()), y: Math.round(nd.y()), rot: Math.round(nd.rotation()) } as Partial<StudioElement>, false);
            nd.scaleX(1);
            nd.scaleY(1);
          } else if (el.type === "shape") {
            const s = el as ShapeEl;
            updateEl(elId, { w: Math.max(8, Math.round(s.w * Math.abs(sx))), h: Math.max(8, Math.round(s.h * Math.abs(sy))), x: Math.round(nd.x()), y: Math.round(nd.y()), rot: Math.round(nd.rotation()) } as Partial<StudioElement>, false);
            nd.scaleX(1);
            nd.scaleY(1);
          } else {
            updateEl(elId, { x: Math.round(nd.x()), y: Math.round(nd.y()), rot: Math.round(nd.rotation()) } as Partial<StudioElement>, false);
          }
          commit();
        });
        nd.on("dblclick dbltap", () => {
          const el2 = findEl(design, elId);
          if (el2?.type === "text") openTextEditor(el2 as TextEl);
        });
      };
      if (el.type === "group") {
        el.children.forEach((c) => {
          const cn = (n as Konva.Group).findOne(`[data-elid="${c.id}"]`) ?? null;
          void cn;
        });
      }
      wire(n, el.id);
      if (n instanceof Konva.Group) {
        n.getChildren().forEach((child) => {
          const cid = (child as Konva.Shape).getAttr("__elId") as string | undefined;
          if (cid) {
            child.draggable(!el.locked);
            wire(child, cid);
          }
        });
      }
    }

    // 3) seleksi karet (rubber band)
    stage.off("mousedown.rb touchstart.rb");
    stage.on("mousedown.rb", (ev) => {
      if (ev.target !== stage) return;
      const pos = stage.getPointerPosition();
      if (!pos) return;
      const r = new Konva.Rect({ x: pos.x / stage.scaleX(), y: pos.y / stage.scaleX(), width: 0, height: 0, fill: "rgba(234,88,12,0.08)", stroke: BRAND.orange, dash: [6, 4], listening: false });
      guideRef.current?.add(r);
      selRect.current = r;
      const start = pos;
      const onMove = () => {
        const p = stage.getPointerPosition();
        if (!p || !r) return;
        r.x(Math.min(start.x, p.x) / stage.scaleX());
        r.y(Math.min(start.y, p.y) / stage.scaleX());
        r.width(Math.abs(p.x - start.x) / stage.scaleX());
        r.height(Math.abs(p.y - start.y) / stage.scaleX());
        layer.batchDraw();
      };
      const onUp = () => {
        const ids: string[] = [];
        nodesRef.current.forEach((nd, id) => {
          try {
            if (nd.visible() && Konva.Util.haveIntersection(r.getClientRect(), nd.getClientRect())) ids.push(id);
          } catch {
            /* node tanpa rect */
          }
        });
        r.destroy();
        selRect.current = null;
        layer.batchDraw();
        stage.off("mousemove.rm");
        stage.off("mouseup.rm touchend.rm");
        if (ids.length) setSel(ids);
      };
      stage.on("mousemove.rm", onMove);
      stage.on("mouseup.rm touchend.rm", onUp);
    });

    layer.batchDraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design, zoom, buildNode, loadImageEl, updateEl, commit]);

  /* ---------- transformer & garis bantu ---------- */
  useEffect(() => {
    const tr = trRef.current;
    const stage = stageRef.current;
    if (!tr || !stage) return;
    const nds: Konva.Node[] = [];
    for (const id of sel) {
      const n = nodesRef.current.get(id);
      if (n) nds.push(n);
    }
    const allowed = nds.filter((n) => {
      const id = n.getAttr("__elId") as string;
      const el = findEl(design, id);
      return el && !el.locked && el.visible !== false;
    });
    tr.nodes(allowed);
    tr.borderStroke(BRAND.orange);
    tr.anchorStroke(BRAND.orange);
    tr.anchorSize(9);
    tr.rotateAnchorOffset(24);
    stage.container().style.cursor = allowed.length ? "move" : "default";
    stage.batchDraw();
  }, [sel, design]);

  const clearGuides = () => guideRef.current?.destroyChildren();
  const drawGuide = (vertical: boolean, pos: number) => {
    if (!guideRef.current) return;
    const line = new Konva.Line({
      points: vertical ? [pos, 0, pos, design.h] : [0, pos, design.w, pos],
      stroke: "#FF00AA",
      strokeWidth: 1 / zoomRef.current,
      dash: [4, 4],
      listening: false,
    });
    guideRef.current.add(line);
    guideRef.current.batchDraw();
  };

  const applySnap = (nd: Konva.Node) => {
    clearGuides();
    const stage = stageRef.current;
    if (!stage) return;
    const z = stage.scaleX();
    const pos = nd.getAbsolutePosition();
    let x = pos.x;
    let y = pos.y;
    const w = nd.width() * Math.abs(nd.scaleX());
    const h = nd.height() * Math.abs(nd.scaleY());
    const th = 8 / z;
    if (showGrid) {
      const g = 40;
      x = Math.round(x / g) * g;
      y = Math.round(y / g) * g;
    }
    if (snap) {
      const vLines = [0, design.w / 2, design.w];
      const hLines = [0, design.h / 2, design.h];
      forEachElement(design.elements, (e) => {
        if (e.id === nd.getAttr("__elId")) return;
        vLines.push(e.x + (e.type === "text" ? (e as TextEl).width / 2 : (e as ShapeEl).w / 2));
        hLines.push(e.y);
      });
      for (const target of [x, x + w / 2, x + w]) {
        const near = vLines.find((l) => Math.abs(l - target) < th);
        if (near !== undefined) {
          x += near - target;
          drawGuide(true, near);
          break;
        }
      }
      for (const target of [y, y + h / 2, y + h]) {
        const near = hLines.find((l) => Math.abs(l - target) < th);
        if (near !== undefined) {
          y += near - target;
          drawGuide(false, near);
          break;
        }
      }
    }
    nd.absolutePosition({ x, y });
  };

  /* ---------- inisialisasi stage ---------- */
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const stage = new Konva.Stage({
      container: wrap.querySelector("[data-konva-host]") as HTMLDivElement,
      width: design.w * zoom,
      height: design.h * zoom,
      scale: { x: zoom, y: zoom },
    });
    stageRef.current = stage;
    const layer = new Konva.Layer();
    const guides = new Konva.Layer({ listening: false });
    const trLayer = new Konva.Layer({ listening: false });
    stage.add(layer);
    stage.add(guides);
    stage.add(trLayer);
    layerRef.current = layer;
    guideRef.current = guides;
    const tr = new Konva.Transformer({
      keepRatio: false,
      enabledAnchors: ["top-left", "top-center", "top-right", "middle-left", "middle-right", "bottom-left", "bottom-center", "bottom-right", "middle-rotater"],
      anchorCornerRadius: 3,
      anchorFill: "#ffffff",
    });
    trLayer.add(tr);
    trRef.current = tr;
    stage.on("click tap", (ev) => {
      if (ev.target === stage) setSel([]);
    });
    // eraser: gambar titik hapus pd elemen gambar terpilih
    stage.on("mousedown touchstart.er", () => {
      if (!eraserOn) return;
      erasingRef.current = true;
    });
    stage.on("mousemove touchmove.er", () => {
      if (!eraserOn || !erasingRef.current) return;
      const pos = stage.getPointerPosition();
      const id = sel[0];
      const nd = nodesRef.current.get(id);
      if (!pos || !nd) return;
      const tr = nd.getAbsoluteTransform().copy().invert();
      const local = tr.point(pos);
      eraserStrokes.current.push({ x: local.x * (designWRef.current / design.w) , y: local.y, r: 24 / zoomRef.current + 12 });
      const dot = new Konva.Circle({ x: pos.x, y: pos.y, radius: 12 / zoomRef.current, fill: "rgba(239,68,68,0.55)", listening: false });
      guideRef.current?.add(dot);
      guideRef.current?.batchDraw();
    });
    stage.on("mouseup touchend.er", () => {
      erasingRef.current = false;
    });
    ensureFontsLoaded(FONTS.map((f) => f.name)).then(() => layer.batchDraw());
    return () => {
      stage.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const erasingRef = useRef(false);
  const designWRef = useRef(design.w);
  designWRef.current = design.w;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.size({ width: design.w * zoom, height: design.h * zoom });
    stage.scale({ x: zoom, y: zoom });
    stage.batchDraw();
  }, [zoom, design.w, design.h]);

  /* ---------- edit teks inline ---------- */
  const openTextEditor = (el: TextEl) => {
    const stage = stageRef.current;
    const nd = nodesRef.current.get(el.id);
    if (!stage || !nd) return;
    const abs = nd.getAbsolutePosition();
    setEditing({ id: el.id, x: abs.x, y: abs.y, value: el.text, fontSize: Math.max(12, el.fontSize * zoom), color: el.fill });
  };
  const commitText = () => {
    if (!editing) return;
    updateEl(editing.id, { text: editing.value } as Partial<StudioElement>);
    setEditing(null);
    commit();
  };

  /* ================= ekspor ================= */
  const exportStage = useCallback(
    async (opts: { format: "png" | "jpg" | "webp" | "pdf"; targetLong: number; transparent: boolean; quality: number; dpi: number; onlySelected: boolean }): Promise<string> => {
      await ensureFontsLoaded(
        Array.from(new Set([...FONTS.map((f) => f.name), ...collectFonts(design)])),
      );
      const stage = stageRef.current;
      const layer = layerRef.current;
      if (!stage || !layer) return "";
      const ratio = opts.targetLong / Math.max(design.w, design.h);
      const tr = trRef.current;
      const guides = guideRef.current;
      const hidden: Konva.Node[] = [];
      // sembunyikan transformer & lapisan bantu agar tak ikut terekspor
      tr?.nodes([]);
      guides?.visible(false);
      if (opts.transparent) {
        const bg = layer.findOne("#__bg");
        if (bg) hidden.push(bg);
      }
      if (opts.onlySelected) {
        nodesRef.current.forEach((nd, id) => {
          if (!sel.includes(id) && !hidden.includes(nd)) hidden.push(nd);
        });
      }
      for (const n of hidden) n.visible(false);
      layer.batchDraw();
      const mime = opts.format === "jpg" ? "image/jpeg" : opts.format === "webp" ? "image/webp" : "image/png";
      let dataUrl = stage.toDataURL({ pixelRatio: ratio, mimeType: mime, quality: opts.quality });
      if (opts.format === "pdf") {
        const { jsPDF } = await import("jspdf");
        const mmW = (design.w / opts.dpi) * 25.4;
        const mmH = (design.h / opts.dpi) * 25.4;
        const pdf = new jsPDF({ orientation: mmW >= mmH ? "landscape" : "portrait", unit: "mm", format: [mmW, mmH] });
        const png = stage.toDataURL({ pixelRatio: Math.min(ratio, 4), mimeType: "image/png" });
        pdf.addImage(png, "PNG", 0, 0, mmW, mmH);
        dataUrl = "data:application/pdf;base64," + (pdf.output("datauristring").split(",")[1] ?? "");
      }
      for (const n of hidden) n.visible(true);
      guides?.visible(true);
      layer.batchDraw();
      return dataUrl;
    },
    [design, sel],
  );

  /* ================= toolbar bawah & header ================= */
  const selectedEls = useMemo(() => design.elements.filter((e) => sel.includes(e.id)), [design, sel]);

  const api: EditorApi = {
    design,
    sel,
    premium,
    dark,
    panel,
    zoom,
    showGrid,
    snap,
    saving,
    canUndo: historyRef.current.past.length > 0,
    canRedo: historyRef.current.future.length > 0,
    projectName: name,
    projectId: project.id,
    api: {
      logExport,
      select: setSel,
      updateEl,
      commit,
      addElements,
      deleteSel,
      dupSel,
      copySel,
      pasteSel,
      groupSel,
      ungroupSel,
      zorder,
      toggleLock,
      toggleVisible,
      flipSel,
      applyTheme,
      addTemplate,
      aiApply,
      aiBackground,
      aiImage,
      uploadImages,
      setPanel,
      setDark,
      setZoom: setZoomSafe,
      setShowGrid,
      setSnap,
      setBg,
      renameProject,
      bakeSelFilters,
      bgRemoveSel,
      eraseSel,
      cropSel,
      addQr,
      addBarcode,
      exportStage,
      thumbnail,
      undo,
      redo,
    },
  };

  const darkCls = dark ? "bg-neutral-900 text-neutral-100" : "bg-neutral-100 text-neutral-900";
  const chromeCls = dark ? "bg-neutral-800 border-neutral-700" : "bg-white border-neutral-200";
  const kanvasCls = dark ? "bg-[#141414]" : "bg-[#EBECF0]";
  const [zoomMenu, setZoomMenu] = useState(false);
  /** Pas-lebar: skala agar seluruh desain terlihat di area kanvas. */
  const fitZoom = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const z = Math.min((wrap.clientWidth - 48) / design.w, (wrap.clientHeight - 48) / design.h, 1);
    setZoomSafe(Math.max(0.05, z));
    setZoomMenu(false);
  }, [design.w, design.h, setZoomSafe]);

  return (
    <div className={`flex h-full min-h-0 flex-col overflow-hidden ${darkCls}`}>
      {/* ===== HEADER — gaya top bar Canva ===== */}
      <header className={`flex shrink-0 items-center gap-2 border-b px-3 py-2 shadow-sm ${chromeCls}`}>
        <button onClick={onBack} className="press-effect flex h-9 w-9 items-center justify-center rounded-xl hover:bg-black/5" aria-label="Kembali">
          <ArrowLeft className="h-4.5 w-4.5" />
        </button>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <input
            value={name}
            onChange={(e) => renameProject(e.target.value.slice(0, 80))}
            className="min-w-0 max-w-[240px] truncate rounded-lg bg-transparent px-2 py-1 text-sm font-black outline-none hover:bg-black/5 focus:bg-black/10"
            aria-label="Nama proyek"
          />
          <span className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black sm:block ${saving === "saved" ? "bg-green-100 text-green-700" : saving === "saving" ? "bg-amber-100 text-amber-700" : "bg-neutral-200 text-neutral-600"}`}>
            {saving === "saving" ? "Menyimpan…" : saving === "dirty" ? "Belum tersimpan" : "Tersimpan ✓"}
          </span>
        </div>
        <div className={`flex items-center gap-0.5 rounded-xl border p-0.5 ${chromeCls}`}>
          <button onClick={undo} disabled={!api.canUndo} className="press-effect flex h-8 w-8 items-center justify-center rounded-lg disabled:opacity-30 hover:bg-black/5" aria-label="Urungkan"><Undo2 className="h-4 w-4" /></button>
          <button onClick={redo} disabled={!api.canRedo} className="press-effect flex h-8 w-8 items-center justify-center rounded-lg disabled:opacity-30 hover:bg-black/5" aria-label="Ulangi"><Redo2 className="h-4 w-4" /></button>
        </div>
        <button onClick={() => setDark(!dark)} className="press-effect hidden h-9 w-9 items-center justify-center rounded-xl hover:bg-black/5 sm:flex" aria-label="Mode gelap/terang">
          <Palette className="h-4.5 w-4.5" />
        </button>
        <button
          onClick={() => {
            commit();
            setExportOpen(true);
          }}
          className="press-effect flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-orange-500 px-3.5 text-xs font-black text-white shadow-lg shadow-orange-600/30 transition hover:brightness-105"
        >
          <Sparkles className="h-4 w-4" /> Ekspor
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* ===== RAIL KIRI — ikon + label, gaya sidebar Canva ===== */}
        <nav className={`hidden w-[72px] shrink-0 flex-col items-center gap-1 border-r py-2 md:flex ${chromeCls}`}>
          {PANEL_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setPanel(panel === t.key ? null : (t.key as PanelTab))}
              className={`press-effect flex h-14 w-16 flex-col items-center justify-center gap-0.5 rounded-2xl text-[9px] font-black transition ${panel === t.key ? "bg-orange-600 text-white shadow-md shadow-orange-600/30" : "hover:bg-black/5"}`}
              title={t.label}
            >
              <t.icon className="h-[18px] w-[18px]" />
              {t.label}
            </button>
          ))}
        </nav>

        {/* ===== PANEL ISI (bila terbuka) ===== */}
        {panel && (
          <aside className={`absolute inset-y-0 left-[72px] z-30 hidden w-72 shrink-0 overflow-y-auto border-r md:block ${chromeCls}`}>
            <StudioLeftPanel api={api} />
          </aside>
        )}

        {/* ===== KANVAS ===== */}
        <main className={`relative min-w-0 flex-1 overflow-auto ${kanvasCls}`} ref={wrapRef}>
          <div className="flex min-h-full min-w-full items-center justify-center p-4" style={{ minWidth: design.w * zoom + 64, minHeight: design.h * zoom + 64 }}>
            <div
              className="relative rounded-2xl shadow-2xl ring-1 ring-black/10"
              style={{ width: design.w * zoom, height: design.h * zoom, background: "#fff" }}
            >
              <div data-konva-host className="absolute inset-0" />
              {editing && (
                <textarea
                  autoFocus
                  value={editing.value}
                  onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                  onBlur={commitText}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") commitText();
                  }}
                  className="absolute z-20 resize-none rounded-md border-2 border-orange-500 bg-white/95 p-0 outline-none"
                  style={{ left: editing.x, top: editing.y, width: Math.max(160, design.w * zoom * 0.4), fontSize: editing.fontSize, color: editing.color }}
                  rows={2}
                />
              )}
            </div>
          </div>
          {/* kontrol zoom — pill dropdown gaya Canva */}
          <div className={`absolute bottom-3 left-3 flex items-center gap-1 rounded-2xl border px-1.5 py-1 shadow-xl ${chromeCls}`}>
            <button onClick={() => setZoomSafe(zoom / 1.25)} className="press-effect rounded-lg p-1.5 hover:bg-black/5" aria-label="Perkecil"><ZoomOut className="h-4 w-4" /></button>
            <button onClick={() => setZoomMenu(!zoomMenu)} className="press-effect w-12 rounded-lg text-center text-[11px] font-black hover:bg-black/5" aria-label="Pilih zoom">
              {Math.round(zoom * 100)}%
            </button>
            <button onClick={() => setZoomSafe(zoom * 1.25)} className="press-effect rounded-lg p-1.5 hover:bg-black/5" aria-label="Perbesar"><ZoomIn className="h-4 w-4" /></button>
            <button onClick={() => setShowGrid(!showGrid)} className={`press-effect rounded-lg p-1.5 ${showGrid ? "bg-orange-600 text-white" : "hover:bg-black/5"}`} aria-label="Grid"><Grid3x3 className="h-4 w-4" /></button>
            <button onClick={() => setSnap(!snap)} className={`press-effect rounded-lg p-1.5 ${snap ? "bg-orange-600 text-white" : "hover:bg-black/5"}`} aria-label="Snap"><Magnet className="h-4 w-4" /></button>
            {zoomMenu && (
              <div className={`absolute bottom-11 left-0 z-30 w-36 overflow-hidden rounded-2xl border shadow-2xl ${chromeCls}`}>
                {[
                  { l: "Fit halaman", a: fitZoom },
                  { l: "100%", a: () => { setZoomSafe(1); setZoomMenu(false); } },
                  { l: "50%", a: () => { setZoomSafe(0.5); setZoomMenu(false); } },
                  { l: "25%", a: () => { setZoomSafe(0.25); setZoomMenu(false); } },
                ].map((o) => (
                  <button key={o.l} onClick={o.a} className="block w-full px-4 py-2.5 text-left text-[11px] font-black hover:bg-black/5">{o.l}</button>
                ))}
              </div>
            )}
          </div>
        </main>

        {/* ===== PANEL PROPERTI (desktop) ===== */}
        <aside className={`hidden w-72 shrink-0 overflow-y-auto border-l lg:block ${chromeCls}`}>
          <StudioPropsPanel api={api} />
        </aside>
      </div>

      {/* ===== TOOLBAR BAWAH (mobile) + panel geser ===== */}
      <div className={`flex shrink-0 items-center justify-around gap-1 border-t px-2 py-1.5 md:hidden ${chromeCls}`}>
        <button onClick={() => setPanel(panel === "template" ? null : "template")} className={`press-effect flex flex-col items-center rounded-lg px-3 py-1 text-[9px] font-black ${panel === "template" ? "text-orange-600" : ""}`}><LayoutTemplate className="h-5 w-5" />Template</button>
        <button onClick={() => setPanel(panel === "elemen" ? null : "elemen")} className={`press-effect flex flex-col items-center rounded-lg px-3 py-1 text-[9px] font-black ${panel === "elemen" ? "text-orange-600" : ""}`}><Shapes className="h-5 w-5" />Elemen</button>
        <button onClick={() => setPanel(panel === "teks" ? null : "teks")} className={`press-effect flex flex-col items-center rounded-lg px-3 py-1 text-[9px] font-black ${panel === "teks" ? "text-orange-600" : ""}`}><TypeIcon className="h-5 w-5" />Teks</button>
        <button onClick={() => setPanel(panel === "gambar" ? null : "gambar")} className={`press-effect flex flex-col items-center rounded-lg px-3 py-1 text-[9px] font-black ${panel === "gambar" ? "text-orange-600" : ""}`}><ImageIcon className="h-5 w-5" />Gambar</button>
        <button onClick={() => setPanel(panel === "layer" ? null : "layer")} className={`press-effect flex flex-col items-center rounded-lg px-3 py-1 text-[9px] font-black ${panel === "layer" ? "text-orange-600" : ""}`}><Layers className="h-5 w-5" />Lapisan</button>
        <button onClick={() => setPanel(panel === "ai" ? null : "ai")} className={`press-effect flex flex-col items-center rounded-lg px-3 py-1 text-[9px] font-black ${panel === "ai" ? "text-orange-600" : ""}`}><Wand2 className="h-5 w-5" />AI</button>
      </div>
      {panel && (
        <motion.aside
          initial={{ y: 60, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className={`max-h-[46dvh] overflow-y-auto border-t px-3 py-3 md:hidden ${chromeCls}`}
        >
          <div className="mb-1 flex items-center justify-between">
            <span className="text-xs font-black">Panel Desain</span>
            <button onClick={() => setPanel(null)} className="press-effect rounded-lg p-1 hover:bg-black/5"><ChevronDown className="h-4 w-4" /></button>
          </div>
          <StudioLeftPanel api={api} />
          <div className="mt-3 border-t border-dashed border-current/10 pt-3">
            <StudioPropsPanel api={api} />
          </div>
        </motion.aside>
      )}

      {/* ===== PANEL PROPERTI mengapung utk tablet ===== */}
      {sel.length > 0 && (
        <div className={`absolute right-3 top-16 z-30 hidden w-60 rounded-2xl border p-2 shadow-2xl lg:hidden ${chromeCls}`}>
          <StudioPropsPanel api={api} compact />
        </div>
      )}

      {/* baris aksi cepat elemen terpilih */}
      {sel.length > 0 && (
        <div className={`pointer-events-auto absolute bottom-16 left-1/2 z-30 hidden -translate-x-1/2 items-center gap-1 rounded-2xl border px-2 py-1.5 shadow-2xl md:flex ${chromeCls}`}>
          <QuickBtn onClick={dupSel} icon={Copy} label="Duplikat" />
          <QuickBtn onClick={() => flipSel("x")} icon={FlipHorizontal} label="Balik X" />
          <QuickBtn onClick={() => flipSel("y")} icon={FlipVertical} label="Balik Y" />
          {sel.length >= 2 ? (
            <>
              <QuickBtn onClick={groupSel} icon={Group} label="Grup" />
              <QuickBtn onClick={ungroupSel} icon={Ungroup} label="Bongkar" />
            </>
          ) : (
            <>
              <QuickBtn onClick={() => toggleLock(sel[0])} icon={selectedEls[0]?.locked ? Unlock : Lock} label={selectedEls[0]?.locked ? "Buka" : "Kunci"} />
              <QuickBtn onClick={() => zorder("up")} icon={SquareStack} label="Naik" />
            </>
          )}
          {selectedEls.length === 1 && selectedEls[0].type === "image" && (
            <QuickBtn onClick={() => eraseSel(!eraserOn)} icon={Scissors} label={eraserOn ? "Selesai Hapus" : "Penghapus"} active={eraserOn} />
          )}
          <QuickBtn onClick={deleteSel} icon={Trash2} label="Hapus" danger />
        </div>
      )}

      {exportOpen && <StudioExportModal api={api} onClose={() => setExportOpen(false)} />}
    </div>
  );
}

/* ================= komponen & util lokal ================= */
function QuickBtn({ onClick, icon: Icon, label, danger, active }: { onClick: () => void; icon: React.ComponentType<{ className?: string }>; label: string; danger?: boolean; active?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`press-effect flex flex-col items-center rounded-xl px-2.5 py-1.5 text-[9px] font-bold transition hover:bg-black/5 ${danger ? "text-red-600" : active ? "bg-orange-600 text-white" : ""}`}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
}

const PANEL_TABS = [
  { key: "template", label: "Template", icon: LayoutTemplate },
  { key: "elemen", label: "Elemen", icon: Shapes },
  { key: "teks", label: "Teks", icon: TypeIcon },
  { key: "gambar", label: "Gambar", icon: ImageIcon },
  { key: "brand", label: "Brand Kit", icon: Palette },
  { key: "ai", label: "AI", icon: Wand2 },
  { key: "layer", label: "Lapisan", icon: Layers },
  { key: "qr", label: "QR/Barcode", icon: QrIcon },
];

function findEl(d: Design, id: string): StudioElement | null {
  let found: StudioElement | null = null;
  forEachElement(d.elements, (e) => {
    if (e.id === id) found = e;
  });
  return found;
}

function collectFonts(d: Design): string[] {
  const out: string[] = [];
  forEachElement(d.elements, (e) => {
    if (e.type === "text") out.push(e.fontFamily);
  });
  return out;
}

function roundRectPath(ctx: Konva.Context, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Gambar teks melengkung (bentuk kustom Konva) — vektor tajam saat ekspor. */
function drawCurvedText(ctx: Konva.Context, shape: Konva.Shape, el: TextEl) {
  if (el.curve === null || el.curve === 0) return;
  const radius = Math.abs(el.curve);
  const dir = el.curve > 0 ? 1 : -1;
  const chars = [...el.text];
  ctx.font = `${el.italic ? "italic " : ""}${el.bold ? "700" : "400"} ${el.fontSize}px "${el.fontFamily}", sans-serif`;
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b + el.letterSpacing, 0);
  const anglePer = (arc: number) => arc / radius;
  let angle = -(total / radius) / 2;
  ctx.save();
  ctx.translate(el.width / 2, dir > 0 ? radius : radius * -0.4 + el.fontSize);
  ctx.fillStyle = el.fill;
  if (el.stroke) {
    ctx.strokeStyle = el.stroke;
    ctx.lineWidth = el.strokeWidth || 2;
    ctx.lineJoin = "round";
  }
  for (let i = 0; i < chars.length; i++) {
    const a = angle + anglePer(widths[i] + el.letterSpacing) / 2;
    ctx.save();
    ctx.rotate(dir * a);
    ctx.translate(0, -dir * radius);
    if (el.stroke && el.strokeWidth) {
      ctx.strokeText(chars[i], -widths[i] / 2, 0);
    }
    ctx.fillText(chars[i], -widths[i] / 2, 0);
    ctx.restore();
    angle += anglePer(widths[i] + el.letterSpacing);
  }
  ctx.restore();
  ctx.fillStrokeShape(shape);
}
