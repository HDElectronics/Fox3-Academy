"""Orthographic drawing check on the shape pass. No reference art goes into paint or the GLB."""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np


# One grid interval is 2% of the model's fixed nose-to-tail length, in all three views.
LENGTH = 1000
GRID = 20
VIEWS = {'side': (1, 2, 1), 'top': (0, 1, 1), 'front': (0, 2, -1)}


def project(triangles, scale, view):
    horizontal, vertical, sign = VIEWS[view]
    xy = triangles[:, :, [horizontal, vertical]].copy()
    xy *= [sign * scale, (1 if view == 'top' else -1) * scale]
    xy -= xy.min(axis=(0, 1))
    xy = np.rint(xy).astype(np.int32) + GRID * 2
    shape = xy.max(axis=(0, 1))[::-1] + GRID * 2 + 1
    mask = np.zeros(shape, np.uint8)
    for tri in xy:
        cv2.fillConvexPoly(mask, tri, 255)
    return mask


def outline(mask):
    # Gaps inside the shape (e.g. between wheels) aren't part of the outside profile.
    edges, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    return cv2.drawContours(np.zeros_like(mask), edges, -1, 1).astype(bool)


def measure(mask, reference, preview):
    if reference.shape != mask.shape or not reference.any() or reference.all():
        raise ValueError('Use a white silhouette on black, same canvas as the generated mask')
    worst = 0
    for a, b, colour in [(reference, mask, (52, 170, 255)), (mask, reference, (244, 155, 40))]:
        edge = outline(a)
        dist = cv2.distanceTransform((~outline(b)).astype(np.uint8), cv2.DIST_L2, cv2.DIST_MASK_PRECISE)
        worst = max(worst, float(dist[edge].max()))
        preview[edge] = colour
        preview[edge & (dist > GRID)] = (40, 40, 245)
    return worst * 100 / LENGTH


def check(folder, out, refs=None, gear=False):
    with np.load(folder / 'mesh.npz') as d:
        pivots = json.loads(str(d['pivots']))
        moving = np.array([pivots.get(name, {}).get('drive') in ('gear', 'hook') for name in d['on']])
        tris = d['pos'].reshape(-1, 3, 3)
        fixed = tris[~moving[d['part']]]
    scale = LENGTH / np.ptp(fixed[:, :, 1])
    out.mkdir(exist_ok=True, parents=True)
    failed = False
    print(f'{folder.name}: each grid interval is 2% of nose-to-tail length')
    for view in VIEWS:
        mask = project(tris if gear else fixed, scale, view)
        preview = cv2.cvtColor(mask, cv2.COLOR_GRAY2BGR)
        preview[::GRID, :] = preview[:, ::GRID] = (140, 135, 120)
        preview[outline(mask)] = (244, 155, 40)
        if refs:
            path = refs / f'{view}.png'
            ref = cv2.imread(str(path), cv2.IMREAD_GRAYSCALE)
            if ref is None:
                raise FileNotFoundError(path)
            error = measure(mask, (ref > 127).astype(np.uint8), preview)
            print(f'{view}: maximum outline gap {error:.2f}% of length')
            failed |= error > 2
        for suffix, data in [('mask', mask), ('grid', preview)]:
            if not cv2.imwrite(str(out / f'{view}-{suffix}.png'), data):
                raise OSError(f'Cannot write {view}-{suffix} in {out}')
    if not refs:
        print('Preview only; no reference comparison.')
    return failed


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path, help='shape directory containing mesh.npz')
    parser.add_argument('out', type=Path, help='review directory')
    parser.add_argument('--refs', type=Path, help='independent side.png, top.png and front.png masks')
    parser.add_argument('--gear', action='store_true', help='show the gear and hook as authored')
    args = parser.parse_args()
    cv2.setNumThreads(2)
    raise SystemExit(check(args.folder, args.out, args.refs, args.gear))
