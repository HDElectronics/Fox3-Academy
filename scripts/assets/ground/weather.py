"""Periodic billows: a stack of horizontal slices for the sky shader."""
from pathlib import Path
import numpy as np
from scipy.ndimage import map_coordinates
from PIL import Image

out = Path(__file__).resolve().parents[3] / 'src/assets/ground'
rng = np.random.default_rng(42)
size = 96
coords = np.indices((size,) * 3, np.float32) / size


def noise(n, order=1):
    lattice = rng.standard_normal((n,) * 3, dtype=np.float32)
    return map_coordinates(lattice, coords * n, mode='grid-wrap', order=order)


billow = sum(.56**i * noise(5 << i) for i in range(5))
rounds = noise(8, 3)
# Three independent scales: banks, rounded lobes and fine texture.
image = np.stack((billow, rounds, noise(32)), axis=-1)
Image.fromarray(np.uint8(np.clip(128 + 42 * image.reshape(size**2, size, 3), 0, 255))).save(out / 'eddy.png')
