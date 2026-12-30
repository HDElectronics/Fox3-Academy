"""Run with python3 -m unittest discover -s scripts/assets/kit."""
import tempfile
import unittest
from pathlib import Path

import numpy as np
from PIL import Image

from paint import small_color


class LowPaint(unittest.TestCase):
    def test_preserves_thin_strokes_on_both_sides_of_a_tile_boundary(self):
        with tempfile.TemporaryDirectory() as directory:
            stem = Path(directory) / 'test'
            rgb = np.full((1024, 1024, 3), 190, 'u1')
            # Two-pixel stems and crossbars, too narrow for the four-to-one base.
            for x in range(296, 344, 8):
                rgb[300:316, x:x+2] = 20
                rgb[300:302, x:x+6] = 20
                rgb[307:309, x:x+5] = 20
            Image.fromarray(rgb).save(f'{stem}-color.webp', lossless=True)
            Image.new('L', (1024, 1024), 128).save(f'{stem}-height.webp')
            Image.new('RGB', (512, 512), (255, 125, 0)).save(f'{stem}-orm.webp')
            small_color(stem)
            image = np.asarray(Image.open(stem.parent / 'small/test-color.webp'))
            self.assertEqual(image[0, 0, 3], 255)  # unmarked paint needs no detail fetch
            for x in [9, 10]:
                page = int(image[9, x, 3])
                self.assertTrue(0 < page < 255)
                row, col = divmod(page - 1, image.shape[1] // 32)
                u, v = col * 32 + 4, 256 + 8 + row * 32 + 4
                detail = image[v:v+24, u:u+24, 0]
                # Below the crossbars, distinguish the stems nearest the boundary
                # from clear paint three source pixels to their right.
                stem_x = 18 if x == 9 else 0
                self.assertLess(detail[18, stem_x], 80)
                self.assertGreater(detail[18, stem_x + 2], 150)

    def test_shipping_atlases_fit_the_download_and_per_model_memory_budgets(self):
        folder = Path(__file__).resolve().parents[3] / 'src/assets/models/small'
        self.assertLessEqual(sum(f.stat().st_size for f in folder.glob('*.webp')), 3_478_158 + 2_500_000)
        for f in folder.glob('*-color.webp'):
            with self.subTest(file=f.name):
                atlas = np.asarray(Image.open(f))
                h, w, channels = atlas.shape
                self.assertEqual(channels, 4)
                self.assertLessEqual(h, 1.5 * w)  # ORM stays square, so at most 25% extra in total
                pages = atlas[:w//8, :w//8, 3]
                used = sorted(pages[pages != 255].tolist())
                self.assertTrue(used)
                self.assertEqual(used, list(range(1, len(used) + 1)))
                self.assertLessEqual(len(used), (w // 32) * ((h - w - 8) // 32))
