"""
Velora product background removal — trimap approach.

Key insight: products are warm-toned like the background, so pure colour
distance fails. Instead:
  1. Narrow border strip (outer 6%) = definitely background.
  2. Inner core (inner 50%) = definitely foreground.
  3. Uncertain band between them: use colour distance + local variance
     to decide.
  4. Feather the alpha edge.
  5. Quality check: inner core must stay opaque.
"""

from PIL import Image, ImageFilter
import numpy as np
import os

SRC = 'D:/Velora/Velora/Velora_Project_Assets/Velora_Project_Assets/product_images'
DST = 'D:/Velora/Velora/frontend/public/images/cutouts'
os.makedirs(DST, exist_ok=True)

WORK_SIZE = 512
REPORT = []


def sample_bg_colour(arr):
    """Sample background from outer 6% border."""
    h, w = arr.shape[:2]
    bw = max(1, int(w * 0.06))
    bh = max(1, int(h * 0.06))
    border = np.concatenate([
        arr[:bh, :].reshape(-1, 3),
        arr[-bh:, :].reshape(-1, 3),
        arr[:, :bw].reshape(-1, 3),
        arr[:, -bw:].reshape(-1, 3),
    ])
    return border.mean(axis=0), border.std(axis=0).mean()


def remove_background(img_orig, product_id):
    orig_w, orig_h = img_orig.size
    img = img_orig.resize((WORK_SIZE, WORK_SIZE), Image.LANCZOS)
    arr = np.array(img, dtype=np.float32)
    h, w = arr.shape[:2]

    bg_colour, bg_std = sample_bg_colour(arr)

    # --- Build trimap ---
    # Outer border band = definitely background
    border_px = max(4, int(WORK_SIZE * 0.06))
    # Inner core = definitely foreground
    core_px = int(WORK_SIZE * 0.25)

    trimap = np.full((h, w), 128, dtype=np.uint8)  # 128 = uncertain

    # Mark outer border as background (0)
    trimap[:border_px, :] = 0
    trimap[-border_px:, :] = 0
    trimap[:, :border_px] = 0
    trimap[:, -border_px:] = 0

    # Mark inner core as foreground (255)
    trimap[core_px:-core_px, core_px:-core_px] = 255

    # --- Process uncertain band ---
    # Colour distance from background
    diff = arr - bg_colour
    dist = np.sqrt((diff ** 2).sum(axis=2))

    # Local variance (texture) — background is smooth, products have texture
    # Compute local std in a 5x5 window using a simple approach
    from PIL import ImageFilter as IF
    grey = Image.fromarray(arr.mean(axis=2).astype(np.uint8))
    grey_blur = np.array(grey.filter(IF.GaussianBlur(radius=2)), dtype=np.float32)
    grey_arr = np.array(grey, dtype=np.float32)
    local_var = np.abs(grey_arr - grey_blur)

    # Threshold for uncertain region
    # Background pixels: low colour distance AND low local variance
    # Use adaptive threshold based on bg_std
    colour_thresh = max(bg_std * 1.8 + 12, 20)
    var_thresh = max(bg_std * 0.8 + 4, 6)

    uncertain_mask = trimap == 128
    # In uncertain region: classify as background if close to bg colour AND low texture
    is_bg_uncertain = uncertain_mask & (dist < colour_thresh) & (local_var < var_thresh)
    # Also: if very close to bg colour regardless of texture
    is_bg_certain = uncertain_mask & (dist < max(colour_thresh * 0.5, 12))

    # Build alpha: start from trimap
    alpha = np.where(trimap == 255, 255.0,
             np.where(trimap == 0, 0.0, 128.0))

    # Resolve uncertain pixels
    alpha[is_bg_uncertain] = 0.0
    alpha[is_bg_certain] = 0.0
    # Remaining uncertain pixels → foreground
    alpha[uncertain_mask & ~is_bg_uncertain & ~is_bg_certain] = 255.0

    # --- Flood-fill from border to catch connected background ---
    # Only flood pixels that are currently alpha=0 or uncertain
    # Use a tight tolerance to avoid eating into product
    flood_tol = max(colour_thresh * 0.7, 15)
    visited = np.zeros((h, w), dtype=bool)
    stack = []

    # Seeds: border pixels
    for y in range(h):
        for x in [0, w-1]:
            if not visited[y, x] and dist[y, x] < flood_tol:
                visited[y, x] = True
                alpha[y, x] = 0.0
                stack.append((y, x))
    for x in range(w):
        for y in [0, h-1]:
            if not visited[y, x] and dist[y, x] < flood_tol:
                visited[y, x] = True
                alpha[y, x] = 0.0
                stack.append((y, x))

    while stack:
        y, x = stack.pop()
        for dy, dx in [(-1,0),(1,0),(0,-1),(0,1)]:
            ny, nx = y+dy, x+dx
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx]:
                visited[ny, nx] = True
                if dist[ny, nx] < flood_tol and trimap[ny, nx] != 255:
                    alpha[ny, nx] = 0.0
                    stack.append((ny, nx))

    # --- Feather edges ---
    alpha_img = Image.fromarray(alpha.astype(np.uint8), mode='L')
    alpha_img = alpha_img.filter(ImageFilter.GaussianBlur(radius=1.5))
    alpha_arr = np.array(alpha_img)

    # --- Quality check ---
    # Inner 30% of image should be mostly opaque
    qy1, qy2 = int(h * 0.35), int(h * 0.65)
    qx1, qx2 = int(w * 0.35), int(w * 0.65)
    inner_alpha = alpha_arr[qy1:qy2, qx1:qx2].mean()

    # Also check: at least 8% of total pixels should be opaque (product exists)
    total_opaque_pct = (alpha_arr > 128).mean() * 100

    if inner_alpha < 120 or total_opaque_pct < 8:
        return None, inner_alpha, total_opaque_pct

    # Scale alpha back to original size
    alpha_full = Image.fromarray(alpha_arr, mode='L').resize((orig_w, orig_h), Image.LANCZOS)

    rgba = img_orig.convert('RGBA')
    rgba.putalpha(alpha_full)
    return rgba, inner_alpha, total_opaque_pct


ok_list = []
warn_list = []

for f in sorted(os.listdir(SRC)):
    pid = f.split('.')[0]
    src_path = SRC + '/' + f
    dst_path = DST + '/' + pid + '.png'

    img_orig = Image.open(src_path).convert('RGB')
    result, inner_alpha, opaque_pct = remove_background(img_orig, pid)

    if result is None:
        msg = 'WARN %s: inner_alpha=%.0f opaque_pct=%.0f — keeping original JPEG' % (pid, inner_alpha, opaque_pct)
        warn_list.append(pid)
        REPORT.append(msg)
        # Don't save a damaged cutout — the renderer will fall back to JPEG
    else:
        result.save(dst_path, optimize=False)
        msg = 'OK   %s: inner_alpha=%.0f opaque_pct=%.0f' % (pid, inner_alpha, opaque_pct)
        ok_list.append(pid)
        REPORT.append(msg)

report = '\n'.join(REPORT) + '\n\nOK: %d  WARN: %d\n' % (len(ok_list), len(warn_list))
if warn_list:
    report += 'WARN products (will use JPEG): ' + ', '.join(warn_list) + '\n'
open('D:/Velora/Velora/cutout_report.txt', 'w').write(report)
print(report)
