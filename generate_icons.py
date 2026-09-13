from PIL import Image
import os

ASSETS = "/home/claude/fox-motor-spares/assets"
RES_ROOT = "/home/claude/fox-motor-spares/app/src/main/res"

BRAND_ORANGE = (238, 93, 3, 255)     # #EE5D03
BRAND_BLACK = (13, 13, 13, 255)      # #0D0D0D
BRAND_SILVER = (134, 134, 134, 255)  # #868686
BG_COLOR = (255, 255, 255, 255)      # white background behind fox for legacy/adaptive bg

fox = Image.open(f"{ASSETS}/fox_mark_only.png").convert("RGBA")
fw, fh = fox.size
side = max(fw, fh)
# pad to square, centered
square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
square.paste(fox, ((side - fw) // 2, (side - fh) // 2), fox)
square.save(f"{ASSETS}/fox_mark_square.png")

densities = {
    "mdpi": 1.0,
    "hdpi": 1.5,
    "xhdpi": 2.0,
    "xxhdpi": 3.0,
    "xxxhdpi": 4.0,
}

# Adaptive icon: 108dp canvas, foreground content should sit within ~66dp safe zone (circle)
ADAPTIVE_DP = 108
LEGACY_BASE = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}

for name, scale in densities.items():
    px = int(ADAPTIVE_DP * scale)
    mipmap_dir = f"{RES_ROOT}/mipmap-{name}"
    os.makedirs(mipmap_dir, exist_ok=True)

    # ---- foreground layer (fox mark scaled to ~62% of canvas, centered) ----
    fg_canvas = Image.new("RGBA", (px, px), (0, 0, 0, 0))
    target = int(px * 0.62)
    fox_resized = square.resize((target, target), Image.LANCZOS)
    fg_canvas.paste(fox_resized, ((px - target) // 2, (px - target) // 2), fox_resized)
    fg_canvas.save(f"{mipmap_dir}/ic_launcher_foreground.png")

    # ---- background layer (solid brand white) ----
    bg_canvas = Image.new("RGBA", (px, px), BG_COLOR)
    bg_canvas.save(f"{mipmap_dir}/ic_launcher_background.png")

    # ---- legacy flattened icon (square, no mask, OS will round on old versions) ----
    legacy_px = LEGACY_BASE[name]
    legacy = Image.new("RGBA", (legacy_px, legacy_px), BG_COLOR)
    legacy_target = int(legacy_px * 0.72)
    fox_legacy = square.resize((legacy_target, legacy_target), Image.LANCZOS)
    legacy.paste(fox_legacy, ((legacy_px - legacy_target) // 2, (legacy_px - legacy_target) // 2), fox_legacy)
    legacy.save(f"{mipmap_dir}/ic_launcher.png")
    # round variant (simple circular mask) for ic_launcher_round
    from PIL import ImageDraw
    mask = Image.new("L", (legacy_px, legacy_px), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, legacy_px, legacy_px), fill=255)
    round_icon = Image.new("RGBA", (legacy_px, legacy_px), (0, 0, 0, 0))
    round_icon.paste(legacy, (0, 0), mask)
    round_icon.save(f"{mipmap_dir}/ic_launcher_round.png")

print("Icons generated for densities:", list(densities.keys()))
