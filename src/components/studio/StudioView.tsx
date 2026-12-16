"use client";

/**
 * StudioView.tsx — pintu masuk AGSI POSTER & BANNER STUDIO.
 * MANAGER PROYEK: daftar proyek (metadata ringan), filter folder, favorit,
 * recent, buat desain baru (pilih template — 13 jenis + kanvas kosong),
 * buka/edit ulang, duplikat, ganti nama, pindah folder, versi desain
 * (riwayat + pulihkan), riwayat ekspor, hapus. Membuka proyek → StudioEditor.
 */
import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Copy, Folder, Heart, History, LayoutTemplate, Loader2, Pencil, Plus,
  Sparkles, Trash2, X, Download,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useNoticeStore } from "@/lib/store";
import type { AppUser } from "@/lib/types";
import { TEMPLATES } from "@/lib/studio/templates";
import { cloneElement, uid, type Design, type StudioProject, type VersionSnapshot, type ExportEntry } from "@/lib/studio/types";
import { StudioEditor } from "./StudioEditor";
import { cn } from "@/lib/utils";

type Meta = Pick<StudioProject, "id" | "name" | "folder" | "favorite" | "width" | "height" | "thumbnail" | "updatedAt" | "createdAt">;

export function StudioView({ user, onBack }: { user: AppUser; onBack: () => void }) {
  const showNotice = useNoticeStore((s) => s.show);
  const [projects, setProjects] = useState<Meta[]>([]);
  const [loading, setLoading] = useState(true);
  const [folder, setFolder] = useState<string>("Semua");
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newPicker, setNewPicker] = useState(false);
  const [versi, setVersi] = useState<{ project: StudioProject } | null>(null);
  const [riwayatEkspor, setRiwayatEkspor] = useState<StudioProject | null>(null);

  const folders = ["Semua", ...Array.from(new Set(projects.map((p) => p.folder)))];
  const list = projects.filter((p) => folder === "Semua" || p.folder === folder);

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/studio/projects", { cache: "no-store" });
      const d = await res.json();
      setProjects(d.projects ?? []);
    } catch {
      showNotice({ type: "error", title: "Gagal memuat proyek", message: "Periksa koneksi lalu coba lagi." });
    } finally {
      setLoading(false);
    }
  }, [showNotice]);

  useEffect(() => {
    void muat();
  }, [muat]);

  /** Buat proyek baru dari template (atau kanvas kosong 1080×1080). */
  const buatBaru = async (templateId: string | null) => {
    setCreating(true);
    try {
      const t = TEMPLATES.find((x) => x.id === templateId);
      const data: Design = t
        ? t.build()
        : {
            w: 1080,
            h: 1080,
            bg: { kind: "color", color: "#FFFFFF", gradient: null, src: null, opacity: 1 },
            elements: [],
          };
      const res = await apiFetch("/api/studio/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: t ? t.name : "Desain Baru", folder: "Umum", width: data.w, height: data.h, data }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "gagal");
      setOpenId(d.project.id as string);
    } catch {
      showNotice({ type: "error", title: "Gagal membuat proyek", message: "Coba lagi." });
    } finally {
      setCreating(false);
      setNewPicker(false);
    }
  };

  if (openId) {
    return <OpenEditor userId={user.id} projectId={openId} onBack={() => { setOpenId(null); void muat(); }} user={user} />;
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-gradient-to-b from-orange-50 via-white to-amber-50 px-4 pb-8 pt-4">
      <header className="mb-4 flex items-center gap-3">
        <button onClick={onBack} className="press-effect flex h-10 w-10 items-center justify-center rounded-xl bg-white shadow-md ring-1 ring-orange-100 hover:bg-orange-50" aria-label="Kembali">
          <X className="h-5 w-5 text-orange-600" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-1.5 text-lg font-black text-neutral-900">
            <Sparkles className="h-5 w-5 text-orange-600" /> Poster & Banner Studio
          </h1>
          <p className="text-[11px] font-semibold text-neutral-500">Editor desain premium — poster, banner, iklan, menu.</p>
        </div>
        <button
          onClick={() => setNewPicker(true)}
          className="press-effect flex h-10 items-center gap-1.5 rounded-xl bg-orange-600 px-4 text-xs font-black text-white shadow-lg shadow-orange-600/25 hover:bg-orange-700"
        >
          <Plus className="h-4 w-4" /> Baru
        </button>
      </header>

      {/* filter folder */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {folders.map((f) => (
          <button
            key={f}
            onClick={() => setFolder(f)}
            className={cn(
              "press-effect flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-black transition",
              folder === f ? "border-orange-500 bg-orange-600 text-white" : "border-orange-100 bg-white text-neutral-600 hover:bg-orange-50",
            )}
          >
            <Folder className="h-3.5 w-3.5" /> {f}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex flex-1 items-center justify-center py-16"><Loader2 className="h-7 w-7 animate-spin text-orange-600" /></div>
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center py-16 text-center">
          <LayoutTemplate className="mb-2 h-10 w-10 text-orange-300" />
          <p className="text-sm font-black text-neutral-800">Belum ada desain di folder ini</p>
          <p className="mb-4 mt-1 max-w-[260px] text-xs font-medium text-neutral-500">Mulai dari template siap edit atau kanvas kosong — semua elemen bisa diubah kapan saja.</p>
          <button onClick={() => setNewPicker(true)} className="press-effect rounded-xl bg-orange-600 px-5 py-2.5 text-xs font-black text-white shadow-lg shadow-orange-600/25 hover:bg-orange-700">
            Buat Desain Pertama
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {list.map((p) => (
            <motion.div key={p.id} layout className="overflow-hidden rounded-2xl bg-white shadow-md ring-1 ring-orange-100">
              <button onClick={() => setOpenId(p.id)} className="block w-full">
                {p.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.thumbnail} alt={p.name} className="aspect-video w-full bg-orange-50 object-cover" />
                ) : (
                  <div className="flex aspect-video w-full items-center justify-center bg-orange-50">
                    <LayoutTemplate className="h-8 w-8 text-orange-200" />
                  </div>
                )}
              </button>
              <div className="p-2.5">
                <p className="truncate text-[12px] font-black text-neutral-900">{p.name}</p>
                <p className="text-[10px] font-bold text-neutral-400">{new Date(p.updatedAt).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} • {p.width}×{p.height}</p>
                <div className="mt-1.5 flex items-center gap-1">
                  <IconBtn title="Favorit" onClick={async () => { await apiFetch(`/api/studio/projects/${p.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ favorite: !p.favorite }) }); void muat(); }} className={p.favorite ? "text-red-500" : ""}>
                    <Heart className={cn("h-3.5 w-3.5", p.favorite && "fill-current")} />
                  </IconBtn>
                  <IconBtn title="Duplikat" onClick={async () => { await apiFetch(`/api/studio/projects/${p.id}/duplicate`, { method: "POST" }); void muat(); }}>
                    <Copy className="h-3.5 w-3.5" />
                  </IconBtn>
                  <IconBtn title="Ganti nama" onClick={() => { const n = promptForName(p.name); if (n) void apiFetch(`/api/studio/projects/${p.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: n }) }).then(() => muat()); }}>
                    <Pencil className="h-3.5 w-3.5" />
                  </IconBtn>
                  <IconBtn title="Pindah folder" onClick={() => { const f = promptForName(p.folder); if (f) void apiFetch(`/api/studio/projects/${p.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ folder: f }) }).then(() => muat()); }}>
                    <Folder className="h-3.5 w-3.5" />
                  </IconBtn>
                  <IconBtn title="Versi desain" onClick={async () => { const res = await apiFetch(`/api/studio/projects/${p.id}`); const d = await res.json(); setVersi({ project: d.project }); }}>
                    <History className="h-3.5 w-3.5" />
                  </IconBtn>
                  <IconBtn title="Riwayat ekspor" onClick={async () => { const res = await apiFetch(`/api/studio/projects/${p.id}`); const d = await res.json(); setRiwayatEkspor(d.project); }}>
                    <Download className="h-3.5 w-3.5" />
                  </IconBtn>
                  <IconBtn title="Hapus" danger onClick={async () => { if (!window.confirm(`Hapus "${p.name}"? Tidak bisa dibatalkan.`)) return; await apiFetch(`/api/studio/projects/${p.id}`, { method: "DELETE" }); void muat(); }}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconBtn>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* ===== pilih template baru ===== */}
      {newPicker && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-neutral-900/70 p-4 backdrop-blur-sm" onClick={() => setNewPicker(false)}>
          <div className="max-h-[84dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-black">Mulai Desain Baru</p>
              <button onClick={() => setNewPicker(false)} className="press-effect rounded-lg p-1 hover:bg-neutral-100"><X className="h-4 w-4" /></button>
            </div>
            <button onClick={() => void buatBaru(null)} disabled={creating} className="press-effect mb-3 flex w-full items-center gap-2 rounded-2xl border-2 border-dashed border-orange-300 bg-orange-50 py-3 text-xs font-black text-orange-700 hover:bg-orange-100">
              <Plus className="h-4 w-4" /> Kanvas Kosong 1080×1080
            </button>
            <div className="grid grid-cols-2 gap-2">
              {TEMPLATES.map((t) => (
                <button key={t.id} onClick={() => void buatBaru(t.id)} disabled={creating} className="press-effect rounded-2xl border border-neutral-200 p-2.5 text-left transition hover:border-orange-400 hover:bg-orange-50">
                  <p className="text-[12px] font-black leading-tight">{t.name}</p>
                  <p className="text-[10px] font-bold text-neutral-400">{t.w}×{t.h}{t.premium ? " • Premium" : ""}</p>
                </button>
              ))}
            </div>
            {creating && <div className="mt-3 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-orange-600" /></div>}
          </div>
        </div>
      )}

      {/* ===== riwayat versi ===== */}
      {versi && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-neutral-900/70 p-4 backdrop-blur-sm" onClick={() => setVersi(null)}>
          <div className="max-h-[80dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-black">Versi Desain — {versi.project.name}</p>
              <button onClick={() => setVersi(null)} className="press-effect rounded-lg p-1 hover:bg-neutral-100"><X className="h-4 w-4" /></button>
            </div>
            {(versi.project.versions ?? []).length === 0 ? (
              <p className="py-6 text-center text-[12px] font-bold text-neutral-400">Belum ada versi tersimpan. Versi dibuat otomatis tiap ±5 menit saat mengedit.</p>
            ) : (
              <div className="space-y-2">
                {[...(versi.project.versions as VersionSnapshot[])].reverse().map((v, i) => (
                  <div key={v.at} className="flex items-center gap-2 rounded-xl border border-neutral-200 p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={thumbOf(v.data)} alt="" className="h-10 w-16 rounded-lg bg-orange-50 object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-black">{new Date(v.at).toLocaleString("id-ID")}</p>
                      <p className="text-[10px] font-bold text-neutral-400">#{(versi.project.versions as VersionSnapshot[]).length - i}</p>
                    </div>
                    <button
                      onClick={async () => {
                        await apiFetch(`/api/studio/projects/${versi.project.id}`, {
                          method: "PUT",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ data: v.data }),
                        });
                        setVersi(null);
                        showNotice({ type: "success", title: "Versi dipulihkan ✓", message: "Desain dikembalikan ke versi terpilih." });
                        void muat();
                        setOpenId(versi.project.id);
                      }}
                      className="press-effect rounded-xl bg-orange-600 px-3 py-1.5 text-[10px] font-black text-white hover:bg-orange-700"
                    >
                      Pulihkan
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===== riwayat ekspor ===== */}
      {riwayatEkspor && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-neutral-900/70 p-4 backdrop-blur-sm" onClick={() => setRiwayatEkspor(null)}>
          <div className="max-h-[80dvh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-black">Riwayat Ekspor — {riwayatEkspor.name}</p>
              <button onClick={() => setRiwayatEkspor(null)} className="press-effect rounded-lg p-1 hover:bg-neutral-100"><X className="h-4 w-4" /></button>
            </div>
            {!(riwayatEkspor.exportLog ?? []).length ? (
              <p className="py-6 text-center text-[12px] font-bold text-neutral-400">Belum pernah mengekspor desain ini.</p>
            ) : (
              <div className="space-y-1.5">
                {[...(riwayatEkspor.exportLog as ExportEntry[])].reverse().map((e, i) => (
                  <div key={e.at ?? i} className="flex items-center justify-between rounded-xl border border-neutral-200 px-3 py-2 text-[11px] font-bold">
                    <span>{e.format} • {e.resolution}</span>
                    <span className="text-neutral-400">{e.kb} KB • {e.at ? new Date(e.at).toLocaleString("id-ID") : ""}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function IconBtn({ children, onClick, title, danger, className }: { children: React.ReactNode; onClick: () => void; title: string; danger?: boolean; className?: string }) {
  return (
    <button onClick={onClick} title={title} className={cn("press-effect rounded-lg p-1.5 hover:bg-black/5", danger ? "text-red-500" : "text-neutral-500", className)}>
      {children}
    </button>
  );
}

function promptForName(current: string): string | null {
  const v = window.prompt("Nama baru:", current);
  return v && v.trim() ? v.trim().slice(0, 80) : null;
}

/** Thumbnail mini utk snapshot versi (dari warna latar). */
function thumbOf(d: Design): string {
  const c =
    d.bg.kind === "color" ? d.bg.color : d.bg.kind === "gradient" ? d.bg.gradient?.from ?? "#FFF7ED" : "#FFF7ED";
  return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="42"><rect width="64" height="42" fill="${c}"/></svg>`)}`;
}

/** Pembungkus pemuatan proyek penuh → editor. */
function OpenEditor({ userId, projectId, onBack, user }: { userId: string; projectId: string; onBack: () => void; user: AppUser }) {
  const showNotice = useNoticeStore((s) => s.show);
  const [project, setProject] = useState<StudioProject | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    void userId;
    (async () => {
      try {
        const res = await apiFetch(`/api/studio/projects/${projectId}`, { cache: "no-store" });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error ?? "gagal");
        setProject({
          ...d.project,
          data: d.project.data as Design,
          versions: (d.project.versions ?? []) as VersionSnapshot[],
          exportLog: (d.project.exportLog ?? []) as ExportEntry[],
        });
      } catch {
        setErr(true);
        showNotice({ type: "error", title: "Gagal membuka proyek", message: "Mungkin sudah dihapus atau koneksi terputus." });
      }
    })();
  }, [projectId, userId, showNotice]);
  if (err) return onBackUi(onBack);
  if (!project) return <div className="flex h-full items-center justify-center bg-white"><Loader2 className="h-7 w-7 animate-spin text-orange-600" /></div>;
  return <StudioEditor user={user} project={project} onBack={onBack} />;
}

function onBackUi(onBack: () => void) {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-white gap-3">
      <p className="text-sm font-black text-neutral-700">Proyek tidak dapat dibuka.</p>
      <button onClick={onBack} className="press-effect rounded-xl bg-orange-600 px-4 py-2 text-xs font-black text-white">Kembali ke Daftar</button>
    </div>
  );
}
