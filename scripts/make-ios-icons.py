#!/usr/bin/env python3
"""
make-ios-icons.py — ikon "Tambah ke Layar Utama" iPhone + ikon PWA AGSI.

Masalah yang diperbaiki:
  1. public/apple-touch-icon.png lama = lingkaran transparan → di layar utama
     iPhone sudutnya muncul HITAM (iOS menembak gambar apa adanya lalu
     membulatkan sudut sendiri; area transparan dikomposit hitam).
  2. public/push-icon-192/512.png lama = logo "Z" generik (bukan ayam AGSI).
  3. public/icon-192-maskable.png & icon-512-maskable.png TIDAK ADA padahal
     dirujuk manifest.webmanifest → 404 → instalasi PWA tercemar.

Desain baru (satu identitas untuk semua):
  - Latar oranye radial full-bleed (memenuhi seluruh kotak, tanpa transparansi).
  - Cincin putih tipis + seni ayam 3D AGSI (download/AGSI-splash-3d.png)
    di tengah, dalam safe-zone maskable Android.
  - Keluaran: apple-touch-icon 180/167/152 (RGB opak), push-icon 192/512,
    maskable 192/512.
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path("/home/z/my-project")
SRC = ROOT / "download" / "AGSI-splash-3d.png"
PUB = ROOT / "public"

# ===== Ambil seni ayam: potong ke kotak bounding alpha (lingkaran + cincin) =====
art = Image.open(SRC).convert("RGBA")
alpha = art.getchannel("A")
bbox = alpha.point(lambda a: 255 if a > 8 else 0).getbbox()
art = art.crop(bbox)
side = min(art.size)
art = art.crop(
    (
        (art.width - side) // 2,
        (art.height - side) // 2,
        (art.width + side) // 2,
        (art.height + side) // 2,
    )
)
print(f"seni ayam dipotong: {art.size}")

# Warna tema AGSI (senada theme_color manifest #F97316)
C_CENTER = (253, 152, 70)   # oranye terang di tengah
C_EDGE = (224, 74, 8)       # oranye tua di tepi
C_RING = (255, 255, 255)    # cincin putih


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient_bg(s: int) -> Image.Image:
    """Latar oranye radial full-bleed (tanpa alpha)."""
    img = Image.new("RGB", (s, s), C_CENTER)
    px = img.load()
    cx = cy = (s - 1) / 2
    maxd = (s * 0.74) ** 0.5
    for y in range(s):
        dy = y - cy
        for x in range(s):
            t = ((x - cx) ** 2 + dy * dy) / (2 * maxd * maxd)
            t = min(1.0, t) ** 1.15
            px[x, y] = lerp(C_CENTER, C_EDGE, t)
    return img


def compose(s: int, chicken_frac: float, ring: bool) -> Image.Image:
    """Kanvas penuh: latar + (cincin) + ayam di tengah."""
    base = gradient_bg(s).convert("RGBA")
    d = int(s * chicken_frac)
    cx = cy = s // 2

    if ring:
        # Cincin putih tepat di luar tepi lingkaran ayam
        rw = max(3, int(s * 0.024))
        rr = d / 2 + s * 0.012 + rw / 2
        ring_layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
        ImageDraw.Draw(ring_layer).ellipse(
            (cx - rr, cy - rr, cx + rr, cy + rr),
            outline=C_RING + (238,),
            width=rw,
        )
        base = Image.alpha_composite(base, ring_layer)

    chick = art.resize((d, d), Image.LANCZOS)
    base.alpha_composite(chick, (cx - d // 2, cy - d // 2))
    return base


def save(img: Image.Image, name: str, flatten: bool) -> None:
    out = PUB / name
    if flatten:
        img.convert("RGB").save(out, "PNG", optimize=True)
    else:
        img.save(out, "PNG", optimize=True)
    print(f"  ✓ {name} {img.size} {out.stat().st_size:,} B")


def main() -> None:
    S = 512

    # ===== Varian standar ("any"): ayam 78% + cincin =====
    std = compose(S, 0.78, ring=True)

    # ===== Varian maskable: ayam 72% + cincin (semuanya < radius aman 40%) =====
    mask = compose(S, 0.72, ring=True)

    print("menulis ikon:")
    for s in (192, 512):
        save(std.resize((s, s), Image.LANCZOS), f"push-icon-{s}.png", flatten=False)
    for s in (192, 512):
        save(mask.resize((s, s), Image.LANCZOS), f"icon-{s}-maskable.png", flatten=False)
    # apple-touch-icon: WAJIB opak (tanpa alpha) — sudut diisi latar oranye,
    # iPhone yang membulatkan sudutnya sendiri.
    for s in (180, 167, 152):
        save(std.resize((s, s), Image.LANCZOS), f"apple-touch-icon.png" if s == 180 else f"apple-touch-icon-{s}.png", flatten=True)

    # Pratinjau untuk pemilik
    prev = ROOT / "download" / "AGSI-ikon-baru-512.png"
    std.convert("RGB").save(prev, "PNG")
    print(f"pratinjau: {prev}")


if __name__ == "__main__":
    main()
