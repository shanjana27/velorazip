from PIL import Image
import numpy as np
import os

base = 'D:/Velora/Velora/Velora_Project_Assets/Velora_Project_Assets/product_images'
out = open('bg_analysis.txt', 'w')

for f in sorted(os.listdir(base)):
    try:
        img = Image.open(base + '/' + f).convert('RGB')
        # Downsample to 256x256 to reduce memory
        img = img.resize((256, 256), Image.LANCZOS)
        arr = np.array(img, dtype=np.float32)
        h, w = arr.shape[:2]
        # 5px border
        border = np.concatenate([
            arr[:5, :].reshape(-1, 3),
            arr[-5:, :].reshape(-1, 3),
            arr[:, :5].reshape(-1, 3),
            arr[:, -5:].reshape(-1, 3),
        ])
        mbg = border.mean(axis=0)
        sbg = border.std(axis=0)
        diffs = np.abs(border - mbg).max(axis=1)
        unif = int((diffs < 25).mean() * 100)
        mc = arr[h//2-20:h//2+20, w//2-20:w//2+20].reshape(-1, 3).mean(axis=0)
        # Is background near-white (>220 all channels)?
        is_white = all(mbg[c] > 220 for c in range(3))
        # Is background warm/beige (R>G>B, all >180)?
        is_warm = mbg[0] > mbg[1] > mbg[2] and all(mbg[c] > 180 for c in range(3))
        line = '%s bg=(%d,%d,%d) std=(%.1f,%.1f,%.1f) unif=%d white=%s warm=%s ctr=(%d,%d,%d)' % (
            f, mbg[0], mbg[1], mbg[2], sbg[0], sbg[1], sbg[2], unif,
            'Y' if is_white else 'N', 'Y' if is_warm else 'N',
            mc[0], mc[1], mc[2]
        )
        out.write(line + '\n')
        out.flush()
    except Exception as e:
        out.write('%s ERROR: %s\n' % (f, str(e)))
        out.flush()

out.close()
print('done')
