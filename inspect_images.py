"""
Inspect product placement and background characteristics.
Find the actual product bounding box in each image.
"""
from PIL import Image
import numpy as np
import os

SRC = 'D:/Velora/Velora/Velora_Project_Assets/Velora_Project_Assets/product_images'

def sample_bg(arr):
    s = 8
    corners = np.concatenate([
        arr[:s, :s].reshape(-1, 3),
        arr[:s, -s:].reshape(-1, 3),
        arr[-s:, :s].reshape(-1, 3),
        arr[-s:, -s:].reshape(-1, 3),
    ])
    return corners.mean(axis=0), corners.std(axis=0).mean()

results = []
for f in sorted(os.listdir(SRC)):
    img = Image.open(SRC + '/' + f).convert('RGB')
    img_small = img.resize((256, 256), Image.LANCZOS)
    arr = np.array(img_small, dtype=np.float32)
    h, w = arr.shape[:2]
    
    bg_mean, bg_std = sample_bg(arr)
    
    # Distance from background for every pixel
    diff = arr - bg_mean
    dist = np.sqrt((diff**2).sum(axis=2))
    
    # Threshold: pixels more than 2*bg_std + 15 from bg are "product"
    thresh = max(bg_std * 2 + 15, 25)
    product_mask = dist > thresh
    
    # Find bounding box of product pixels
    rows = np.any(product_mask, axis=1)
    cols = np.any(product_mask, axis=0)
    if rows.any():
        rmin, rmax = np.where(rows)[0][[0, -1]]
        cmin, cmax = np.where(cols)[0][[0, -1]]
        product_pct = product_mask.mean() * 100
        # How centred is the product?
        cy = (rmin + rmax) / 2 / h
        cx = (cmin + cmax) / 2 / w
        height_pct = (rmax - rmin) / h * 100
        width_pct = (cmax - cmin) / w * 100
    else:
        product_pct = 0
        cy = cx = 0.5
        height_pct = width_pct = 0
    
    results.append('%s: bg=(%.0f,%.0f,%.0f) bg_std=%.1f thresh=%.1f prod_pct=%.0f bbox_h=%.0f%% bbox_w=%.0f%% centre=(%.2f,%.2f)' % (
        f, bg_mean[0], bg_mean[1], bg_mean[2], bg_std, thresh,
        product_pct, height_pct, width_pct, cy, cx
    ))

open('D:/Velora/Velora/inspect_report.txt', 'w').write('\n'.join(results))
print('\n'.join(results))
