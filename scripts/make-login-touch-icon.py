#!/usr/bin/env python3
"""
APPLE-TOUCH-ICON AGSI — gaya halaman login (maskot ChickenLogo di atas
bg-brand-gradient). Render SVG statis scripts/agsi-login-icon.svg via
Playwright Chromium (gradien + filter feDropShadow tampil sempurna),
lalu turun-skala LANCZOS ke 180x180 (ukuran resmi apple-touch-icon iOS).

Output: public/apple-touch-icon.png (RGB penuh — TANPA transparansi,
karena iOS menutup piksel transparan dgn hitam di layar utama).
"""
from playwright.sync_api import sync_playwright
from PIL import Image

SVG = "/home/z/my-project/scripts/agsi-login-icon.svg"
OUT = "/home/z/my-project/public/apple-touch-icon.png"
HIRES = "/tmp/touch-720.png"

with open(SVG, "r", encoding="utf-8") as f:
    svg_body = f.read()

# SVG di-inline langsung (file:// sebagai subresource dari about:blank diblokir
# Chromium) — ukuran dipaksa 720px via CSS, viewBox menangani penskalaan.
HTML = f"""<!doctype html><html><head><meta charset="utf-8">
<style>*{{margin:0;padding:0}}body{{width:720px;height:720px;overflow:hidden}}
svg{{display:block;width:720px;height:720px}}</style>
</head><body>{svg_body}</body></html>"""

with sync_playwright() as p:
    b = p.chromium.launch()
    page = b.new_page(viewport={"width": 720, "height": 720})
    page.set_content(HTML)
    page.wait_for_timeout(300)
    page.screenshot(path=HIRES)
    b.close()

im = Image.open(HIRES).convert("RGBA")
im = im.resize((180, 180), Image.LANCZOS).convert("RGB")  # buang alpha sepenuhnya
im.save(OUT, "PNG")

# verifikasi
chk = Image.open(OUT)
a = chk.convert("RGBA").getchannel("A").getextrema()
px = chk.load()
print("size:", chk.size, "mode:", chk.mode, "alpha:", a)
print("corner(0,0):", px[0, 0], "corner(179,179):", px[179, 179], "center:", px[90, 100])
assert chk.size == (180, 180) and a == (255, 255), "HARUS 180x180 & tanpa transparansi"
print("OK ->", OUT)
