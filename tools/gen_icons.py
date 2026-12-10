#!/usr/bin/env python3
"""Generator ikon PWA untuk aplikasi Anggota & Pengelola."""
from PIL import Image, ImageDraw
import os

NAVY = (18, 48, 90, 255)
GOLD = (212, 175, 55, 255)
GREEN = (20, 83, 45, 255)
WHITE = (255, 255, 255, 255)


def shield_points(cx, cy, w, h, n=48):
    pts = [(cx - w / 2, cy - h / 2), (cx + w / 2, cy - h / 2)]
    ctrl = (cx + w / 2, cy - h / 2 + h * 0.66)
    for i in range(1, n + 1):
        t = i / n
        x = (1 - t) ** 2 * (cx + w / 2) + 2 * (1 - t) * t * ctrl[0] + t ** 2 * cx
        y = (1 - t) ** 2 * (cy - h / 2) + 2 * (1 - t) * t * ctrl[1] + t ** 2 * (cy + h / 2)
        pts.append((x, y))
    ctrl = (cx - w / 2, cy - h / 2 + h * 0.66)
    for i in range(1, n + 1):
        t = i / n
        x = (1 - t) ** 2 * cx + 2 * (1 - t) * t * ctrl[0] + t ** 2 * (cx - w / 2)
        y = (1 - t) ** 2 * (cy + h / 2) + 2 * (1 - t) * t * ctrl[1] + t ** 2 * (cy - h / 2)
        pts.append((x, y))
    return pts


def draw_icon(size, bg, kind, rounded=True, scale=1.0):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if rounded:
        d.rounded_rectangle([0, 0, size - 1, size - 1], radius=size * 0.22, fill=bg)
    else:
        d.rectangle([0, 0, size - 1, size - 1], fill=bg)
    s = size * scale
    cx = cy = size / 2
    sh = shield_points(cx, cy * 1.0, s * 0.60, s * 0.72)
    d.polygon(sh, fill=GOLD)
    if kind == "person":
        hr = s * 0.10
        d.ellipse([cx - hr, cy * 0.70 - hr, cx + hr, cy * 0.70 + hr], fill=WHITE)
        bw, bh = s * 0.175, s * 0.155
        d.pieslice([cx - bw, cy * 1.02 - bh * 2, cx + bw, cy * 1.02 + bh * 2], 180, 360, fill=WHITE)
        d.rectangle([cx - bw, cy * 1.02 - 1, cx + bw, cy * 1.02 + s * 0.02], fill=WHITE)
    else:  # clipboard + check
        w2, h2 = s * 0.25, s * 0.30
        x0, y0 = cx - w2 / 2, cy * 0.84
        d.rounded_rectangle([x0, y0, x0 + w2, y0 + h2], radius=s * 0.028, fill=WHITE)
        d.rounded_rectangle([cx - s * 0.055, y0 - s * 0.032, cx + s * 0.055, y0 + s * 0.035],
                            radius=s * 0.016, fill=WHITE)
        d.line([(x0 + w2 * 0.22, y0 + h2 * 0.50), (x0 + w2 * 0.43, y0 + h2 * 0.72),
                (x0 + w2 * 0.80, y0 + h2 * 0.26)], fill=NAVY if kind == "pengelola-clip" else NAVY,
               width=max(2, int(s * 0.042)), joint="curve")
    return img


BASE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "apps")

for app, bg, kind in (("anggota", NAVY, "person"), ("pengelola", GREEN, "pengelola-clip")):
    out = os.path.join(BASE, app, "icons")
    os.makedirs(out, exist_ok=True)
    draw_icon(192, bg, kind).save(os.path.join(out, "icon-192.png"))
    draw_icon(512, bg, kind).save(os.path.join(out, "icon-512.png"))
    draw_icon(512, bg, kind, rounded=False, scale=0.72).save(os.path.join(out, "maskable-512.png"))
    draw_icon(180, bg, kind, rounded=False, scale=0.80).save(os.path.join(out, "apple-touch-icon.png"))
    print("icons OK:", app)
