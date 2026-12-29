"""Seamless crop mosaic, lanes, hedges, small settlements and stands of trees."""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

out = Path(__file__).resolve().parents[3] / 'src/assets/ground'
rng = np.random.default_rng(932)
cv2.setNumThreads(2)
n = 2048
y, x = np.indices((n, n), np.float32)


def fbm(start, gain, octaves):
    result = np.zeros_like(x)
    for i in range(octaves):
        cells = start << i
        lattice = rng.standard_normal((cells, cells), dtype=np.float32)
        result += gain**i * map_coordinates(lattice, (y * (cells / n), x * (cells / n)), mode='grid-wrap', order=1)
    return result


palette = np.float32([[138, 125, 80], [110, 115, 71], [94, 100, 61], [120, 112, 73], [82, 97, 62],
                      [162, 145, 101], [91, 109, 63], [117, 129, 79], [108, 96, 76]])
land = np.zeros((n, n, 3), np.float32)


def split(a, c, w, h):
    if w * h > rng.uniform(370, 2450):
        if w > h * rng.uniform(.6, 1.4):
            k = int(w * rng.uniform(.29, .71))
            split(a, c, k, h)
            split(a + k, c, w - k, h)
        else:
            k = int(h * rng.uniform(.29, .71))
            split(a, c, w, k)
            split(a, c + k, w, h - k)
        return
    field = land[c:c + h, a:a + w]
    field[:] = palette[rng.integers(len(palette))] * rng.uniform(.9, 1.1)
    field[::rng.integers(2, 8)] *= .91
    field[0] *= .6
    field[:, 0] *= .68
    if rng.random() < .15:
        field[:2] = [47, 65, 45]
    if rng.random() < .075:
        field[:] = [75, 87, 56]
        # Access streets with small groups of roofs and their shadows.
        for u in range(3, w, 9):
            field[:, u] = [136, 134, 116]
            for v in range(1, h, 4):
                if rng.random() > .75:
                    continue
                j = u + rng.choice([-3, 1])
                field[v:v + 3, j:j + 3] *= .5
                field[v:v + 2, j:j + 2] = rng.choice([95, 140, 185])


for row in range(0, n, 128):
    for col in range(0, n, 128):
        split(col, row, 128, 128)
land[::128] = [152, 141, 114]
land[:, ::256] = [155, 150, 131]
dx, dy = (fbm(3, .36, 5) * 41 for _ in range(2))
land = cv2.remap(land, x + dx, y + dy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
woods = fbm(6, .68, 8)
stands = fbm(16, .67, 7)
crowns = fbm(270, .95, 3)
land += (4 * stands + 4 * crowns + 3 * woods)[:, :, None]
mask = woods + .2 * crowns + .17 * stands > .54
land[mask] = np.float32([52, 70, 47]) + (7 * crowns + 6 * stands + 4 * woods)[mask, None]
Image.fromarray(np.uint8(np.clip(land, 0, 255))).save(out / 'valley.webp', quality=89)
