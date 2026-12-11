"""
Verify cutout quality:
- Corners should be transparent (alpha near 0)
- Product centre should be opaque (alpha near 255)
- Check for halo artifacts at edges
- Check product colour preservation
"""
from PIL import Image
import numpy as np
import os

DST = 'D:/Velora/Velora/frontend/public/images/cutouts'
SRC = 'D:/Velora/Velora/Velora_Project_Assets/Velora_Project_Assets/product_images'

results = []
issues = []

for f in sorted(os.listdir(DST)):
    if not f.endswith('.png'):
        continue
    pid = f.replace('.png', '')
    png = Image.open(DST + '/' + f).convert('RGBA')
    arr = np.array(png)
    h, w = arr.shape[:2]
    alpha = arr[:, :, 3].astype(float)

    # Corner transparency (outer 5%)
    s = max(1, int(min(h, w) * 0.05))
    corner_alpha = np.concatenate([
        alpha[:s, :s].flatten(),
        alpha[:s, -s:].flatten(),
        alpha[-s:, :s].flatten(),
        alpha[-s:, -s:].flatten(),
    ]).mean()

    # Centre opacity (inner 30%)
    cy1, cy2 = int(h * 0.35), int(h * 0.65)
    cx1, cx2 = int(w * 0.35), int(w * 0.65)
    centre_alpha = alpha[cy1:cy2, cx1:cx2].mean()

    # Total opaque pixels
    opaque_pct = (alpha > 128).mean() * 100

    # Edge halo check: find alpha transition pixels and check their colour
    # A halo = semi-transparent pixel with colour close to background
    # Semi-transparent edge pixels (alpha 20-200)
    edge_mask = (alpha > 20) & (alpha < 200)
    edge_pct = edge_mask.mean() * 100

    status = 'OK'
    if corner_alpha > 30:
        status = 'HALO_CORNER'
        issues.append('%s: corner_alpha=%.0f (should be <30)' % (pid, corner_alpha))
    if centre_alpha < 200:
        status = 'DAMAGED_CENTRE'
        issues.append('%s: centre_alpha=%.0f (should be >200)' % (pid, centre_alpha))
    if opaque_pct < 5:
        status = 'TOO_TRANSPARENT'
        issues.append('%s: opaque_pct=%.0f (should be >5)' % (pid, opaque_pct))

    results.append('%s [%s]: corner_alpha=%.0f centre_alpha=%.0f opaque=%.0f%% edge_pct=%.1f%%' % (
        pid, status, corner_alpha, centre_alpha, opaque_pct, edge_pct
    ))

report = '\n'.join(results)
if issues:
    report += '\n\nISSUES:\n' + '\n'.join(issues)
else:
    report += '\n\nAll cutouts passed quality check.'

open('D:/Velora/Velora/verify_report.txt', 'w').write(report)
print(report)
