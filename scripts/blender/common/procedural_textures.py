"""Generate crisp Indian Railways signage, dial, LV, and plaque PNG textures (pure Python).

Uses Blender's built-in bpy.data.images.new + a compact 5x7 bitmap font so zero
external pip packages are required on headless GitHub Actions runners.
"""

import math
import os
import bpy

FONT_5X7 = {
    'A': ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    'B': ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    'C': ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
    'D': ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
    'E': ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    'F': ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
    'G': ["01111", "10000", "10000", "10111", "10001", "10001", "01111"],
    'H': ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    'I': ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
    'J': ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
    'K': ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    'L': ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    'M': ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    'N': ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    'O': ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    'P': ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
    'Q': ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
    'R': ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    'S': ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    'T': ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    'U': ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    'V': ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
    'W': ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
    'X': ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
    'Y': ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
    'Z': ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
    '0': ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
    '1': ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    '2': ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    '3': ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    '4': ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    '5': ["11111", "10000", "10000", "11110", "00001", "00001", "11110"],
    '6': ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
    '7': ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    '8': ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    '9': ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
    '/': ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
    '-': ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
    '.': ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
    ' ': ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
}


def _ensure_dir(path: str) -> None:
    os.makedirs(path, exist_ok=True)


class _Canvas:
    """Tiny RGBA float buffer (y=0 bottom, matching Blender image memory layout)."""

    def __init__(self, width: int, height: int, bg=(0.0, 0.0, 0.0)):
        self.w = width
        self.h = height
        r, g, b = bg
        self.buf = [r, g, b, 1.0] * (width * height)

    def px(self, x: int, y: int, rgb):
        if 0 <= x < self.w and 0 <= y < self.h:
            i = (y * self.w + x) * 4
            self.buf[i] = rgb[0]
            self.buf[i + 1] = rgb[1]
            self.buf[i + 2] = rgb[2]

    def rect(self, x0: int, y0: int, x1: int, y1: int, rgb):
        xa, xb = max(0, int(x0)), min(self.w, int(x1))
        ya, yb = max(0, int(y0)), min(self.h, int(y1))
        r, g, b = rgb
        for y in range(ya, yb):
            row = y * self.w * 4
            for x in range(xa, xb):
                i = row + x * 4
                self.buf[i] = r
                self.buf[i + 1] = g
                self.buf[i + 2] = b

    def border(self, pad: int, thick: int, rgb):
        self.rect(pad, pad, self.w - pad, pad + thick, rgb)
        self.rect(pad, self.h - pad - thick, self.w - pad, self.h - pad, rgb)
        self.rect(pad, pad, pad + thick, self.h - pad, rgb)
        self.rect(self.w - pad - thick, pad, self.w - pad, self.h - pad, rgb)

    def line(self, x0: float, y0: float, x1: float, y1: float, thick: float, rgb):
        steps = int(max(abs(x1 - x0), abs(y1 - y0)) * 1.5) + 1
        r = max(0, int(thick * 0.5))
        for s in range(steps + 1):
            t = s / steps
            cx = int(x0 + (x1 - x0) * t)
            cy = int(y0 + (y1 - y0) * t)
            for dy in range(-r, r + 1):
                for dx in range(-r, r + 1):
                    if dx * dx + dy * dy <= r * r + 1:
                        self.px(cx + dx, cy + dy, rgb)

    def circle_outline(self, cx: float, cy: float, radius: float, thick: float, rgb):
        r0 = max(0.0, radius - thick * 0.5)
        r1 = radius + thick * 0.5
        for y in range(max(0, int(cy - r1 - 1)), min(self.h, int(cy + r1 + 2))):
            for x in range(max(0, int(cx - r1 - 1)), min(self.w, int(cx + r1 + 2))):
                d = math.hypot(x - cx, y - cy)
                if r0 <= d <= r1:
                    self.px(x, y, rgb)

    def text_center(self, text: str, cx: int, cy: int, scale: int, rgb):
        upper = text.upper()
        char_w = 6 * scale
        total_w = max(0, len(upper) * char_w - scale)
        x0 = cx - total_w // 2
        y0 = cy - (7 * scale) // 2
        for ci, ch in enumerate(upper):
            glyph = FONT_5X7.get(ch, FONT_5X7[' '])
            for gy, row in enumerate(glyph):
                # Flip row vertically because Blender y=0 is bottom
                py = y0 + (6 - gy) * scale
                for gx, bit in enumerate(row):
                    if bit == '1':
                        px = x0 + ci * char_w + gx * scale
                        self.rect(px, py, px + scale, py + scale, rgb)

    def save(self, name: str, out_dir: str) -> str:
        _ensure_dir(out_dir)
        out_path = os.path.join(out_dir, f"{name}.png")
        img = bpy.data.images.get(name)
        if img is not None:
            bpy.data.images.remove(img)
        img = bpy.data.images.new(name, width=self.w, height=self.h, alpha=False)
        img.pixels.foreach_set(self.buf)
        img.filepath_raw = out_path
        img.file_format = 'PNG'
        img.save()
        return out_path


def create_solid_striped_board_image(name: str, out_dir: str, bg_rgb, stripe_rgb, horizontal: bool = True) -> str:
    """Create a 256x256 reflective sign texture using Blender's built-in image API."""
    c = _Canvas(256, 256, bg=bg_rgb)
    for y in range(256):
        for x in range(256):
            band = ((y // 28) % 2 == 0) if horizontal else (((x + y) // 28) % 2 == 0)
            if band:
                c.px(x, y, stripe_rgb)
    c.border(0, 10, stripe_rgb)
    return c.save(name, out_dir)


def generate_ir_textures(out_dir: str) -> dict:
    """Generate all authentic Indian Railways signage, dial, LV, and plaque PNGs."""
    _ensure_dir(out_dir)
    paths = {}

    # 1. 3x2 Labeled Backlit Cab Gauge Atlas (512x256)
    # Row 1 (top, v: 0.5..1.0): SPEED, BP, FP; Row 0 (bottom, v: 0.0..0.5): MR, BC, kV
    da = _Canvas(512, 256, bg=(0.04, 0.07, 0.11))
    specs = [
        (0, 1, "SPEED", "KM/H", (0.22, 0.78, 1.0), 160),
        (1, 1, "BP", "KG/CM2", (0.98, 0.78, 0.18), 10),
        (2, 1, "FP", "KG/CM2", (0.30, 0.92, 0.62), 10),
        (0, 0, "MR", "KG/CM2", (0.85, 0.88, 0.95), 12),
        (1, 0, "BC", "KG/CM2", (1.0, 0.36, 0.32), 10),
        (2, 0, "OHE", "KV", (0.32, 0.92, 0.55), 30),
    ]
    cell_w, cell_h = 512 / 3.0, 128.0
    for col, row, title, unit, accent, max_v in specs:
        cx = (col + 0.5) * cell_w
        cy = (row + 0.5) * cell_h
        r = 54.0
        da.circle_outline(cx, cy, r, 3.0, (0.24, 0.34, 0.45))
        # Redline arc region near high end (last 20%)
        for ti in range(11):
            frac = ti / 10.0
            # Match Three.js Needle rotation.z = +0.72*pi - frac*1.44*pi
            ang = math.pi * 0.5 + math.pi * 0.72 - frac * math.pi * 1.44
            r0 = r - 11.0 if ti % 2 == 0 else r - 7.0
            tc = (1.0, 0.25, 0.25) if frac >= 0.8 else accent
            da.line(cx + math.cos(ang) * r0, cy + math.sin(ang) * r0,
                    cx + math.cos(ang) * (r - 2.0), cy + math.sin(ang) * (r - 2.0),
                    2.5 if ti % 2 == 0 else 1.5, tc)
        da.text_center(title, int(cx), int(cy + 14), 2, (0.94, 0.97, 1.0))
        da.text_center(unit, int(cx), int(cy - 18), 1, accent)
        da.text_center(str(max_v), int(cx + 24), int(cy - 30), 1, (0.72, 0.78, 0.84))
    paths["dial_atlas"] = da.save("dial_atlas", out_dir)

    # 2. Trilingual Indian Railways Yellow Station Board (512x192)
    sb = _Canvas(512, 192, bg=(0.95, 0.78, 0.08))
    sb.border(6, 8, (0.08, 0.08, 0.09))
    # Top script bar representing Hindi Devanagari shirorekha + crisp stylized strokes
    sb.rect(68, 148, 444, 152, (0.08, 0.08, 0.09))
    for kx in range(78, 434, 18):
        sb.rect(kx, 128, kx + 4, 150, (0.08, 0.08, 0.09))
        sb.rect(kx - 4, 134, kx + 8, 138, (0.08, 0.08, 0.09))
    # Middle bold English name
    sb.text_center("KALYANPUR CENTRAL", 256, 94, 3, (0.06, 0.06, 0.08))
    # Bottom script bar representing Bengali matra + stylized strokes
    sb.rect(82, 54, 430, 58, (0.08, 0.08, 0.09))
    for kx in range(90, 420, 20):
        sb.rect(kx, 34, kx + 4, 56, (0.08, 0.08, 0.09))
        sb.line(kx - 3, 44, kx + 9, 36, 2.0, (0.08, 0.08, 0.09))
    sb.text_center("KYN  MSL 18.2M", 256, 18, 1, (0.14, 0.14, 0.14))
    paths["station_board"] = sb.save("station_board_trilingual", out_dir)

    # 3. Coach Number & Route Board (512x128)
    cb = _Canvas(512, 128, bg=(0.06, 0.24, 0.48))
    cb.border(4, 6, (0.94, 0.96, 0.98))
    cb.rect(10, 10, 126, 118, (0.95, 0.78, 0.08))
    cb.text_center("LHB", 68, 86, 2, (0.08, 0.08, 0.09))
    cb.text_center("S1", 68, 42, 4, (0.08, 0.08, 0.09))
    cb.text_center("12951 RAJDHANI", 316, 82, 3, (0.98, 0.98, 0.98))
    cb.text_center("NDLS - BCT", 316, 36, 2, (0.96, 0.84, 0.24))
    paths["coach_board"] = cb.save("coach_board_lhb", out_dir)

    # 4. Guard SLR High-Vis LV Board (256x256)
    lv = _Canvas(256, 256, bg=(0.96, 0.80, 0.08))
    lv.border(0, 16, (0.08, 0.08, 0.08))
    lv.line(20, 20, 236, 236, 12.0, (0.08, 0.08, 0.08))
    lv.line(236, 20, 20, 236, 12.0, (0.08, 0.08, 0.08))
    lv.rect(58, 72, 198, 184, (0.96, 0.80, 0.08))
    lv.border(58, 8, (0.08, 0.08, 0.08))
    lv.text_center("LV", 128, 128, 10, (0.06, 0.06, 0.06))
    paths["lv_board"] = lv.save("lv_board", out_dir)

    # 5. WAP-7 Numberplate (256x96)
    np = _Canvas(256, 96, bg=(0.76, 0.11, 0.08))
    np.border(4, 5, (0.95, 0.95, 0.94))
    np.text_center("WAP-7", 128, 66, 3, (0.98, 0.98, 0.96))
    np.text_center("30284", 128, 28, 3, (0.98, 0.88, 0.22))
    paths["wap7_plate"] = np.save("wap7_numberplate", out_dir)

    # 6. Neutral Section Reflective Warning Boards (256x192)
    for key, fname, bg, fg, l1, l2, chev in (
        ("ns_500m", "board_ns_500m", (0.95, 0.95, 0.93), (0.08, 0.08, 0.09), "NS", "500M", True),
        ("ns_250m", "board_ns_250m", (0.95, 0.95, 0.93), (0.08, 0.08, 0.09), "NS", "250M", True),
        ("ns_open", "board_ns_open_dj", (0.86, 0.14, 0.10), (0.98, 0.98, 0.96), "OPEN", "DJ", False),
        ("ns_close", "board_ns_close_dj", (0.08, 0.56, 0.28), (0.98, 0.98, 0.96), "CLOSE", "DJ", False),
    ):
        nb = _Canvas(256, 192, bg=bg)
        nb.border(0, 12, (0.08, 0.08, 0.09) if chev else (0.96, 0.96, 0.94))
        if chev:
            nb.rect(12, 12, 244, 34, (0.08, 0.08, 0.09))
            nb.rect(12, 158, 244, 180, (0.08, 0.08, 0.09))
        nb.text_center(l1, 128, 120, 5, fg)
        nb.text_center(l2, 128, 66, 5, fg)
        paths[key] = nb.save(fname, out_dir)

    return paths
