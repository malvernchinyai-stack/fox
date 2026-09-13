from PIL import Image
import numpy as np
from collections import Counter

src = "/root/.claude/uploads/b49e73e2-f8ad-518d-a066-b52162f908e8/5d3ad3be-image.png"
img = Image.open(src).convert("RGBA")
arr = np.array(img).astype(np.float64)

r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]

# Distance from white
dist_white = np.sqrt((255 - r) ** 2 + (255 - g) ** 2 + (255 - b) ** 2)

# Build alpha: fully transparent where very close to white, fully opaque where far,
# smooth ramp in between to preserve anti-aliased edges.
low, high = 8, 60
new_alpha = np.clip((dist_white - low) / (high - low), 0, 1) * 255
new_alpha = new_alpha.astype(np.uint8)

out = arr.copy()
out[..., 3] = np.minimum(a, new_alpha)
out = out.astype(np.uint8)

result = Image.fromarray(out, mode="RGBA")

# Crop to content bounding box with small padding
bbox = result.getbbox()
if bbox:
    pad = 20
    left, top, right, bottom = bbox
    left = max(0, left - pad)
    top = max(0, top - pad)
    right = min(result.width, right + pad)
    bottom = min(result.height, bottom + pad)
    result = result.crop((left, top, right, bottom))

out_path = "/home/claude/fox-motor-spares/assets/fox_logo_transparent.png"
result.save(out_path)
print("Saved:", out_path, result.size)

# ---- Extract dominant brand colors from opaque pixels ----
arr2 = np.array(result)
mask = arr2[..., 3] > 200
pixels = arr2[mask][:, :3]

# Quantize to reduce noise
quantized = (pixels // 16) * 16
tuples = [tuple(p) for p in quantized]
counts = Counter(tuples)

# Filter out near-black-white grayscale noise duplicates minimal count
common = counts.most_common(40)

def classify(rgb):
    r, g, b = rgb
    mx, mn = max(r, g, b), min(r, g, b)
    if mx < 60:
        return "black"
    if mx - mn < 25 and mx > 100:
        return "gray"
    if r > 150 and g < 150 and b < 100 and (r - b) > 60:
        return "orange"
    return "other"

buckets = {"orange": Counter(), "black": Counter(), "gray": Counter()}
for color, cnt in common:
    cls = classify(color)
    if cls in buckets:
        buckets[cls][color] += cnt

print("\nTop colors by category:")
for cls, ctr in buckets.items():
    top = ctr.most_common(3)
    print(cls, top)
