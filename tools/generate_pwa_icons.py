#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
生成 ShotSpec iOS / Android 標準高解析 PNG PWA 圖示（4x 超取樣抗鋸齒）
產出：
  - public/apple-touch-icon.png     (180x180, 不透明深色底, iOS 主畫面)
  - public/pwa-192x192.png          (192x192, purpose: any)
  - public/pwa-512x512.png          (512x512, purpose: any)
  - public/pwa-maskable-512x512.png (512x512, purpose: maskable, 中央 80% 安全區)
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw

BG = (9, 10, 13, 255)          # #090A0D
SURFACE = (18, 21, 27, 255)    # #12151B
BORDER = (42, 49, 64, 255)     # #2A3140
WHITE = (248, 250, 252, 255)   # #F8FAFC
AMBER = (245, 158, 11, 255)    # #F59E0B
CYAN = (56, 189, 248, 255)     # #38BDF8


def render_icon(size: int, *, rounded_card: bool, safe_scale: float) -> Image.Image:
    ss = 4
    canvas_size = size * ss
    img = Image.new("RGBA", (canvas_size, canvas_size), BG)
    draw = ImageDraw.Draw(img)

    cx = canvas_size / 2.0
    cy = canvas_size / 2.0
    u = (canvas_size / 512.0) * safe_scale

    if rounded_card:
        pad = 28 * u
        radius = 92 * u
        draw.rounded_rectangle(
            [cx - 228 * u, cy - 228 * u, cx + 228 * u, cy + 228 * u],
            radius=radius,
            fill=SURFACE,
            outline=BORDER,
            width=max(2, round(6 * u)),
        )
        _ = pad
    else:
        # Maskable: 全幅不透明深色背景，內部光圈圓盤置於中央安全區
        r_plate = 196 * u
        draw.ellipse(
            [cx - r_plate, cy - r_plate, cx + r_plate, cy + r_plate],
            fill=SURFACE,
            outline=BORDER,
            width=max(2, round(6 * u)),
        )

    # 外環刻度軌
    r_outer = 148 * u
    draw.ellipse(
        [cx - r_outer, cy - r_outer, cx + r_outer, cy + r_outer],
        outline=BORDER,
        width=max(2, round(10 * u)),
    )

    # 琥珀橘虛線對焦刻度環
    r_dash = 124 * u
    dash_w = max(2, round(10 * u))
    num_dashes = 20
    step_deg = 360.0 / num_dashes
    for i in range(num_dashes):
        start = i * step_deg
        end = start + step_deg * 0.48
        draw.arc(
            [cx - r_dash, cy - r_dash, cx + r_dash, cy + r_dash],
            start=start,
            end=end,
            fill=AMBER,
            width=dash_w,
        )

    # 菱形快門／取景核心框
    diamond = [
        (cx, cy - 102 * u),
        (cx + 66 * u, cy),
        (cx, cy + 102 * u),
        (cx - 66 * u, cy),
    ]
    draw.polygon(diamond, fill=None)
    # Draw crisp joined stroke around diamond
    stroke_w = max(2, round(14 * u))
    for idx in range(4):
        p1 = diamond[idx]
        p2 = diamond[(idx + 1) % 4]
        draw.line([p1, p2], fill=WHITE, width=stroke_w)
    for px, py in diamond:
        jr = stroke_w * 0.48
        draw.ellipse([px - jr, py - jr, px + jr, py + jr], fill=WHITE)

    # 中央光圈（氙氣青）
    r_inner = 34 * u
    draw.ellipse(
        [cx - r_inner, cy - r_inner, cx + r_inner, cy + r_inner],
        fill=BG,
        outline=CYAN,
        width=max(2, round(12 * u)),
    )

    # 核心焦點紅點（琥珀橘）
    r_dot = 10 * u
    draw.ellipse([cx - r_dot, cy - r_dot, cx + r_dot, cy + r_dot], fill=AMBER)

    # 四向準星刻線
    tick_w = max(2, round(10 * u))
    for angle_deg in (0, 90, 180, 270):
        rad = math.radians(angle_deg)
        r1 = 154 * u
        r2 = 182 * u
        x1, y1 = cx + math.cos(rad) * r1, cy + math.sin(rad) * r1
        x2, y2 = cx + math.cos(rad) * r2, cy + math.sin(rad) * r2
        draw.line([(x1, y1), (x2, y2)], fill=AMBER, width=tick_w)
        tr = tick_w * 0.45
        for px, py in ((x1, y1), (x2, y2)):
            draw.ellipse([px - tr, py - tr, px + tr, py + tr], fill=AMBER)

    # 下採樣至目標尺寸並轉為不透明 RGB（iOS 主畫面圖示建議無 alpha）
    resized = img.resize((size, size), Image.Resampling.LANCZOS).convert("RGB")
    return resized


def main() -> int:
    public_dir = Path(__file__).resolve().parent.parent / "public"
    public_dir.mkdir(parents=True, exist_ok=True)

    outputs = [
        ("apple-touch-icon.png", 180, False, 0.90),
        ("pwa-192x192.png", 192, True, 0.98),
        ("pwa-512x512.png", 512, True, 0.98),
        # Maskable 安全區要求圖案置於中央直徑 80% 圓內
        ("pwa-maskable-512x512.png", 512, False, 0.78),
    ]

    for filename, sz, rounded, scale in outputs:
        out_path = public_dir / filename
        icon = render_icon(sz, rounded_card=rounded, safe_scale=scale)
        icon.save(out_path, format="PNG", optimize=True)
        print(f"Generated {out_path.name} ({icon.size[0]}x{icon.size[1]}, mode={icon.mode})")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
