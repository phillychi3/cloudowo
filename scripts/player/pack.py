import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

src = Path(sys.argv[1])
dst = Path(__file__).resolve().parents[2] / 'src/lib/town/player'
dst.mkdir(parents=True, exist_ok=True)
meta = json.loads((src / 'meta.json').read_text())
W, H, COLS = meta['w'], meta['h'], 10
count = len(meta['hand'])
rows = -(-count // COLS)


def bleed(rgb, alpha, steps=10):
    """把邊緣顏色往透明處推，縮小取樣時才不會混進黑邊"""
    rgb = rgb.astype(np.float32)
    known = alpha > 40
    rgb[~known] = 0
    for _ in range(steps):
        total = np.zeros_like(rgb)
        n = np.zeros(known.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            k = np.roll(known, (dy, dx), (0, 1))
            total += np.roll(rgb, (dy, dx), (0, 1)) * k[..., None]
            n += k
        fresh = ~known & (n > 0)
        rgb[fresh] = total[fresh] / n[fresh][:, None]
        known |= fresh
    rgb[~known] = 128
    return rgb.round().astype(np.uint8)


def crisp(rgb):
    """加強局部對比；最後只會顯示成幾十個像素高"""
    img = Image.fromarray(rgb)
    img = img.filter(ImageFilter.UnsharpMask(radius=4, percent=55, threshold=2))
    return np.asarray(img.filter(ImageFilter.UnsharpMask(radius=1.4, percent=60, threshold=2)))


color = Image.new('RGBA', (W * COLS, H * rows))
normal = Image.new('RGB', (W * COLS, H * rows), (128, 128, 128))
for i in range(count):
    at = (i % COLS * W, i // COLS * H)
    c = np.asarray(Image.open(src / f'{i:03d}c.png').convert('RGBA'))
    n = np.asarray(Image.open(src / f'{i:03d}n.png').convert('RGBA'))
    a = c[..., 3]
    edge = np.concatenate([a[:, 0], a[:, -1], a[0]])
    if edge.max() > 40:
        print('frame touches the cell edge:', i)
    color.paste(Image.fromarray(np.dstack([crisp(bleed(c[..., :3], a)), a])), at)
    normal.paste(Image.fromarray(bleed(n[..., :3], n[..., 3])), at)
color.save(dst / 'color.webp', quality=80, method=6, exact=True)
normal.save(dst / 'normal.webp', quality=86, method=6)
meta['cols'], meta['rows'] = COLS, rows
(dst / 'meta.json').write_text(json.dumps(meta) + '\n')
print(color.size, [(p.name, p.stat().st_size // 1024) for p in dst.iterdir()])
