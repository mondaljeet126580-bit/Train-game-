"""Generate signage & dial texture sheets using pure Python (zero pip installs).

Writes simple PPM/BMP textures or PNG via Blender bpy.data.images.new so
Neutral Section signs, LV boards, and station boards render crisply offline.
"""

import os
import bpy


def _ensure_dir(path: str) -> None:
    os.makedirs(path, exist_ok=True)


def create_solid_striped_board_image(name: str, out_dir: str, bg_rgb, stripe_rgb, horizontal: bool = True) -> str:
    """Create a 256x256 reflective sign texture using Blender's built-in image API."""
    _ensure_dir(out_dir)
    out_path = os.path.join(out_dir, f"{name}.png")
    if name in bpy.data.images:
        img = bpy.data.images[name]
    else:
        img = bpy.data.images.new(name, width=256, height=256, alpha=False)
    pixels = [0.0] * (256 * 256 * 4)
    for y in range(256):
        for x in range(256):
            idx = (y * 256 + x) * 4
            border = x < 10 or x > 245 or y < 10 or y > 245
            band = ((y // 28) % 2 == 0) if horizontal else (((x + y) // 28) % 2 == 0)
            rgb = stripe_rgb if (border or band) else bg_rgb
            pixels[idx] = rgb[0]
            pixels[idx + 1] = rgb[1]
            pixels[idx + 2] = rgb[2]
            pixels[idx + 3] = 1.0
    img.pixels.foreach_set(pixels)
    img.filepath_raw = out_path
    img.file_format = 'PNG'
    img.save()
    return out_path
