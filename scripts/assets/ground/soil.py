"""Tileable granular loam. Red stores grain and GB the local slope for glancing sunlight."""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

out = Path(__file__).resolve().parents[3] / 'src/assets/ground'
rng = np.random.default_rng(507)
cv2.setNumThreads(2)
n = 1024
grid = np.indices((n, n), np.float32) / n


def noise(cells):
    return map_coordinates(rng.standard_normal((cells, cells), dtype=np.float32), grid * cells,
                           mode='grid-wrap', order=1)


h = sum(.74**i * noise(8 << i) for i in range(7))
pebbles = np.zeros_like(h)
for _ in range(13500):
    r = max(1, int(rng.exponential(1.9)))
    x, y = rng.integers(0, n, 2)
    cv2.ellipse(pebbles, (x, y), (r, round(.7*r)), rng.integers(0, 180).item(), 0, 360, rng.uniform(.15, .75), -1)
pebbles = cv2.GaussianBlur(pebbles, (5, 5), 1)
d = sum(.9**i * noise(70 << i) for i in range(4))
small = noise(n)
height = .24*h + .11*d + pebbles + .04*small
grain = np.stack([139 + 15*h + 16*d + 70*pebbles + 10*small,
                  128 + 125*(height - np.roll(height, 1, 0)),
                  128 + 125*(height - np.roll(height, 1, 1))], 2)
Image.fromarray(np.uint8(np.clip(grain, 0, 255))).save(out / 'loam.webp', quality=95)
