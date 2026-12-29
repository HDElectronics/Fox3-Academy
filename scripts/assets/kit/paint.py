"""Paints a finished mesh.npz (shapes.py): every texel knows its place on the real thing, so lines, rivets, dirt and markings
are drawn in metres on the surface and run across chart edges without a seam. Out, for the app (src/render/skin.ts):
  ID.glb            shapes, hinges, a light far copy; no picture inside
  ID-color.webp     paint                       ID-height.webp  relief, grey, lo..hi metres (extras.heightM)
  ID-orm.webp       contact shade, roughness, metal at half size
  small/ID-color.webp, small/ID-orm.webp        quarter size plus detail tiles, for Low and the offline build"""
import json, struct, io
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage
from markings import text, star_bar


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def hexc(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], 'f4')


def _hash(i, j, k, s):
    h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffff).astype('f4') / 65535


def noise(P, freq, seed=0):
    """Smooth value noise 0..1; freq per metre, one number or one per axis."""
    Q = P * np.asarray(freq, 'f4') + 1000; I = np.floor(Q).astype('i8'); F = (Q - I).astype('f4'); F = F * F * (3 - 2 * F); out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (F[..., 0] if a else 1 - F[..., 0]) * (F[..., 1] if b else 1 - F[..., 1]) * (F[..., 2] if c else 1 - F[..., 2])
                out = out + w * _hash(I[..., 0] + a, I[..., 1] + b, I[..., 2] + c, seed)
    return out


def fbm(P, freq, octaves=4, seed=0, gain=.5):
    s, a, t = 0, 1.0, 0; f = np.asarray(freq, 'f4')
    for o in range(octaves): s = s + a * noise(P, f * 2 ** o, seed + o * 17); t += a; a *= gain
    return s / t


def sample(im, x, y, w=4096):
    """Bilinear picture values at many points (OpenCV takes at most 32767 in a row)."""
    n = len(x); pad = -n % w; f = lambda a: np.pad(a.astype('f4'), (0, pad), constant_values=-9).reshape(-1, w)
    return cv2.remap(im, f(x), f(y), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT).ravel()[:n]


def ink_score(rgb, height, orm):
    """Find contrasting strokes on flat paint. Panel joints also contrast, but have relief;
    chart boundaries usually change material and long straight edges aren't letters."""
    def span(a, k):
        box = np.ones((k, k), np.uint8)
        return (cv2.dilate(a, box) - cv2.erode(a, box)).astype('f4')

    grey = cv2.GaussianBlur(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY), (3, 3), .7)
    surface = span(orm[..., 0], 3) + .6 * span(orm[..., 1], 3) + .8 * span(orm[..., 2], 3)
    contrast = np.clip(span(grey, 5) - 30, 0, 90) / (1 + .1 * span(height, 5) + .07 * cv2.resize(surface, grey.shape))
    corners = cv2.cornerMinEigenVal(grey, 9)
    return contrast * np.minimum(1, np.sqrt(np.maximum(corners, 0)) * 15)


def store_labels(rgb, score):
    """Give a rolled legend more height, only on uninterrupted paint.
    The paired name and fine print are wider than an isolated caution or joint."""
    ink = cv2.dilate((score > 10).astype('u1'), np.ones((7, 7), 'u1'))
    _, _, boxes, _ = cv2.connectedComponentsWithStats(ink)
    for x, y, w, h, area in boxes[1:]:
        short, long = sorted((w, h))
        if not (22 <= short <= 52 and max(40, 1.6 * short) <= long <= 160 and area > .72 * w * h): continue
        if score[y:y+h, x:x+w].mean() < 10: continue
        # Stretch along the short axis. Check both margins and the ends of the line.
        image, rank = (rgb, score) if h > w else (rgb.swapaxes(0, 1), score.T)
        if w >= h: x, y, w, h = y, x, h, w
        margin = w // 3
        if x < margin or x+w+margin > len(image): continue
        rect = np.s_[y:y+h, x-margin:x+w+margin]
        patch = image[rect]
        border = [patch[:, :margin], patch[:, -margin:]]
        if y > 0: border.append(patch[:2])
        if y+h < len(image): border.append(patch[-2:])
        if np.ptp(np.concatenate([a.reshape(-1, 3) for a in border]), axis=0).max() > 44: continue
        patch[:] = cv2.resize(image[y:y+h, x:x+w], (w+margin*2, h), interpolation=cv2.INTER_CUBIC)
        # Prefer a name with its second line over the many smaller, single-line warnings.
        rank[rect] = max(20, (short - 20) * 8)


def small_color(stem):
    """Build only the Low colour file, from the three final WebPs (no mesh or Blender needed)."""
    rgb, height, orm = [np.asarray(Image.open(f'{stem}-{kind}.webp').convert(mode))
                        for kind, mode in [('color', 'RGB'), ('height', 'L'), ('orm', 'RGB')]]
    size = max(256, len(rgb) // 4)
    small = stem.parent / 'small'
    small.mkdir(parents=True, exist_ok=True)
    if len(rgb) != 4 * size or size % 8:
        # Non-standard preview sizes need not divide into complete blocks.
        Image.fromarray(rgb).resize((size, size), Image.LANCZOS).save(small / f'{stem.name}-color.webp', quality=84, method=6)
        return
    score = ink_score(rgb, height, orm)
    if len(rgb) == 1024:
        rgb = rgb.copy()
        store_labels(rgb, score)
    # Each 8x8 base block may point to a 24x24 detail tile, with four texels of
    # neighbouring paint on every side for filtering. Alpha is lossless in WebP.
    cols, rows = size // 32, (size // 2 - 8) // 32
    rank = cv2.blur(score, (36, 36))[16::32, 16::32]
    order = np.argsort(-rank.ravel(), kind='stable')[:min(254, cols * rows)]
    order = order[rank.ravel()[order] > .9]
    rows = (len(order) + cols - 1) // cols
    base = np.asarray(Image.fromarray(rgb).resize((size, size), Image.LANCZOS))
    base = cv2.addWeighted(base, 1.45, cv2.GaussianBlur(base, (0, 0), .9), -.45, 0)
    atlas = np.full((size + 8 + 32 * rows, size, 4), 255, 'u1')
    atlas[:size, :, :3] = base
    atlas[size:size+8, :, :3] = base[-1:]
    atlas[size+8:, :, :3] = base[-1, -1]
    sharp = np.asarray(Image.fromarray(rgb).resize((size*3, size*3), Image.LANCZOS))
    sharp = cv2.addWeighted(sharp, 1.7, cv2.GaussianBlur(sharp, (0, 0), 1.2), -.7, 0)
    padded = cv2.copyMakeBorder(sharp, 4, 4, 4, 4, cv2.BORDER_REPLICATE)
    for i, block in enumerate(order):
        y, x = divmod(int(block), rank.shape[1])
        atlas[y, x, 3] = i + 1
        dest_y, dest_x = size + 8 + i // cols * 32, i % cols * 32
        atlas[dest_y:dest_y + 32, dest_x:dest_x + 32, :3] = padded[y*24:y*24 + 32, x*24:x*24 + 32]
    Image.fromarray(atlas).save(small / f'{stem.name}-color.webp', quality=86, method=6)


class Canvas:
    def __init__(self, folder, size, glass=('glass',)):
        d = np.load(folder + '/mesh.npz'); self.d, self.S = d, size; self.names, self.mats = d['names'], d['mats']; self.scale = float(d['scale']); self.texel = self.scale / size
        S, T = size, len(d['part']); uv = d['uv'] * S - .5; uv[:, 1] = S - 1 - uv[:, 1] - 0
        idx = np.zeros((S, S), 'i4') - 1; bary = np.zeros((S, S, 2), 'f4')
        for t in range(T):                                 # plain rasteriser, a little generous at the edges
            a, b, c = uv[3 * t:3 * t + 3]; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
            x0, y0, x1, y1 = max(0, x0), max(0, y0), min(S - 1, x1), min(S - 1, y1)
            den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(den) < 1e-9 or x1 < x0 or y1 < y0: continue
            X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
            l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den; l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den; l2 = 1 - l0 - l1
            h = abs(den); e = .75 / np.array([h / max(1e-6, np.hypot(*(b - c))), h / max(1e-6, np.hypot(*(c - a))), h / max(1e-6, np.hypot(*(a - b)))])
            inside = (l0 >= -e[0]) & (l1 >= -e[1]) & (l2 >= -e[2]); firm = (l0 >= 0) & (l1 >= 0) & (l2 >= 0); cur = idx[y0:y1 + 1, x0:x1 + 1]
            put = firm | (inside & (cur < 0)); cur[put] = t; bary[y0:y1 + 1, x0:x1 + 1][put] = np.stack([l0, l1], -1)[put]
        self.cover = idx >= 0; self.at = np.nonzero(self.cover); t = idx[self.at]; b = bary[self.at]; w = np.stack([b[:, 0], b[:, 1], 1 - b[:, 0] - b[:, 1]], -1)
        tri = t[:, None] * 3 + np.arange(3); self.P = np.einsum('ij,ijk->ik', w, d['pos'][tri]).astype('f4'); n = np.einsum('ij,ijk->ik', w, d['nor'][tri]); self.N = (n / np.maximum(1e-9, np.linalg.norm(n, axis=1, keepdims=True))).astype('f4')
        self.part = d['part'][t]; self.n = len(t); shade = lambda k: np.clip(cv2.resize(d[k], (S, S), interpolation=cv2.INTER_CUBIC)[self.at], 0, 1)
        self.ao = shade('ao'); hinges = json.loads(str(d['pivots'])) if 'pivots' in d else {}; geared = np.array([bool(o) and hinges[o]['drive'] in ('gear', 'hook') for o in d['on']]) if 'on' in d else np.zeros(len(self.names), bool)
        if geared.any(): g = geared[self.part]; self.ao[g] = shade('ao_gear')[g]          # lowered gear is shaded with the belly above it
        self.near = ndimage.distance_transform_edt(~self.cover, return_distances=False, return_indices=True)
        self.col = np.ones((self.n, 3), 'f4') * .5; self.rough = np.full(self.n, .55, 'f4'); self.metal = np.zeros(self.n, 'f4'); self.h = np.zeros(self.n, 'f4'); self.line = np.zeros(self.n, 'f4'); self.wear = np.zeros(self.n, 'f4')
        print('texels', self.n, 'mm per texel', round(self.texel * 1000, 2), flush=True)

    def on(self, *words, mat=None):
        ok = np.array([any(n.startswith(w) for w in words) if words else True for n in self.names]) & (np.array([m == mat for m in self.mats]) if mat else True); return ok[self.part]

    def full(self, a, blur=0.0):
        """A per-texel value laid out as a picture, chart gutters filled from the nearest skin."""
        out = np.zeros((self.S, self.S, *a.shape[1:]), 'f4'); out[self.at] = a; out = out[self.near[0], self.near[1]]
        return cv2.GaussianBlur(out, (0, 0), blur) if blur else out

    def soft(self, a, metres):
        """Blur in metres on the surface, inside each chart."""
        s = metres / self.texel; m = self.cover.astype('f4'); f = np.zeros((self.S, self.S), 'f4'); f[self.at] = a
        return (cv2.GaussianBlur(f, (0, 0), s) / np.maximum(1e-4, cv2.GaussianBlur(m, (0, 0), s)))[self.at]

    def field(self, fn, down=2):
        """Slow noise made on a coarser picture of the surface."""
        P = self.full(self.P)[::down, ::down]
        v = np.empty(P.shape[:2], np.float32)
        for i in range(0, len(P), 64):
            rows = P[i:i+64]
            v[i:i+64] = fn(rows.reshape(-1, 3)).reshape(rows.shape[:2])
        return cv2.resize(v, (self.S, self.S), interpolation=cv2.INTER_LINEAR)[self.at]

    # ------------------------------------------------------------------ marks on the surface

    def seg(self, m, axes, pts, closed=False, width=.0045, depth=1.0, rivets=0.0, offset=.014, both=True, tint=.55, size=.0030):
        """A panel joint along a path drawn in a flat view (axes, e.g. (1, 2) = seen from the side), m = texels it may fall on.
        rivets: spacing in metres of the fastener rows beside it."""
        pts = np.array(pts, float); pairs = list(zip(pts, np.roll(pts, -1, 0) if closed else pts[1:]))[:None if closed else len(pts) - 1]
        idx = np.nonzero(m)[0]; q = self.P[idx][:, axes]; nn = self.N[idx][:, axes]
        lo, hi = pts.min(0) - .05, pts.max(0) + .05; k = np.all((q > lo) & (q < hi), 1); idx, q, nn = idx[k], q[k], nn[k]
        if not len(idx): return
        best = np.full(len(idx), 9.0, 'f4'); riv = np.zeros(len(idx), 'f4')
        for a, b in pairs:
            d = b - a; L = np.hypot(*d)
            if L < 1e-6: continue
            d = d / L; g = np.array([-d[1], d[0]]); r = q - a; t = r @ d; s = r @ g; stretch = np.sqrt(np.maximum(.04, 1 - (nn @ g) ** 2)); over = np.maximum(0, np.maximum(-t, t - L)); e = np.hypot(np.abs(s) / stretch, over); best = np.minimum(best, e)
            if rivets:
                n = max(1, round(L / rivets)); sp = L / n; dt = np.abs((t / sp) % 1 - .5) * sp; inside = (t > 0) & (t < L)
                for o in ((offset, -offset) if both else (offset,)):
                    rr = np.hypot(dt, s / stretch - o); riv = np.maximum(riv, np.where(inside, np.exp(-(rr / size) ** 2), 0))
        w = max(width, self.texel * .8); l = np.exp(-(best / (w * .62)) ** 2)
        self.line[idx] = np.maximum(self.line[idx], l * depth); self.h[idx] -= l * depth * .0016
        if rivets: self.h[idx] += riv * .0007; self.wear[idx] = np.maximum(self.wear[idx], riv * .8); self.col[idx] *= (1 - .16 * riv)[:, None]
        self.col[idx] *= (1 - tint * l * min(1, depth))[:, None]

    def rows(self, m, axes, pts, spacing=.03, size=.0030, strength=1.0):
        """A row of flush fasteners without a joint."""
        pts = np.array(pts, float); idx = np.nonzero(m)[0]; q = self.P[idx][:, axes]; k = np.all((q > pts.min(0) - .03) & (q < pts.max(0) + .03), 1); idx, q = idx[k], q[k]
        for a, b in zip(pts, pts[1:]):
            d = b - a; L = np.hypot(*d); d = d / L; r = q - a; t = r @ d; s = r @ np.array([-d[1], d[0]]); n = max(1, round(L / spacing)); sp = L / n
            v = np.where((t > 0) & (t < L), np.exp(-(np.hypot(np.abs((t / sp) % 1 - .5) * sp, s) / size) ** 2), 0) * strength
            self.h[idx] += v * .0005; self.col[idx] *= (1 - .15 * v)[:, None]; self.wear[idx] = np.maximum(self.wear[idx], v * .5)

    def frame(self, m, y, depth=1.0, rivets=.03, axis=1, offset=.014, tint=.55, centre_z=.1):
        """A joint around a body at y. Set centre_z to the axis of a round shell."""
        idx = np.nonzero(m & (np.abs(self.P[:, axis] - y) < .05))[0]; s = (self.P[idx, axis] - y) / np.sqrt(np.maximum(.04, 1 - self.N[idx, axis] ** 2)); l = np.exp(-(s / (max(.0045, self.texel * .8) * .62)) ** 2)
        self.line[idx] = np.maximum(self.line[idx], l * depth); self.h[idx] -= l * depth * .0016; self.col[idx] *= (1 - tint * l * min(1, depth))[:, None]
        if rivets:
            a = np.arctan2(self.P[idx, 2] - centre_z, self.P[idx, 0]) * np.hypot(self.P[idx, 2] - centre_z, self.P[idx, 0]) if axis == 1 else self.P[idx, 1]
            dt = np.abs((a / rivets) % 1 - .5) * rivets
            for o in (offset, -offset): v = np.exp(-(np.hypot(dt, s - o) / .0030) ** 2); self.h[idx] += v * .0007; self.col[idx] *= (1 - .15 * v)[:, None]; self.wear[idx] = np.maximum(self.wear[idx], v * .6)

    def panel(self, m, axes, x0, y0, x1, y1, r=.03, screws=.05, depth=.9, tone=0.0, fill=None):
        """An access door with round corners; tone lightens or darkens it."""
        idx = np.nonzero(m)[0]; q = self.P[idx][:, axes]; k = (q[:, 0] > x0 - .04) & (q[:, 0] < x1 + .04) & (q[:, 1] > y0 - .04) & (q[:, 1] < y1 + .04); idx, q = idx[k], q[k]
        if not len(idx): return
        c = np.array([(x0 + x1) / 2, (y0 + y1) / 2]); hs = np.array([(x1 - x0) / 2, (y1 - y0) / 2]); r = min(r, *(hs * .95)); a = np.abs(q - c) - hs + r; sd = np.hypot(*np.maximum(a, 0).T) + np.minimum(a.max(1), 0) - r
        l = np.exp(-(sd / (max(.0045, self.texel * .8) * .62)) ** 2); inside = smooth(.004, -.004, sd)
        if fill is not None: self.col[idx] = self.col[idx] * (1 - inside[:, None]) + np.asarray(fill, 'f4') * inside[:, None]
        self.col[idx] *= (1 + tone * inside)[:, None]; self.col[idx] *= (1 - .55 * l * depth)[:, None]; self.line[idx] = np.maximum(self.line[idx], l * depth); self.h[idx] -= l * depth * .0016
        if screws:
            ang = np.where(a[:, 0] > a[:, 1], q[:, 1], q[:, 0]); dt = np.abs((ang / screws) % 1 - .5) * screws; v = np.exp(-(np.hypot(dt, sd + .016) / .0034) ** 2); self.h[idx] -= v * .0005; self.col[idx] *= (1 - .3 * v)[:, None]; self.wear[idx] = np.maximum(self.wear[idx], v)

    def stamp(self, m, axes, centre, size, image, colour=None, alpha=1.0, flip=False, turn=0.0, rough=None):
        """Throw a picture on the surface. image: PIL 'L' (a mask, painted in colour) or 'RGBA'. size: width, height in metres; axes: (right, up)."""
        idx = np.nonzero(m)[0]; q = self.P[idx][:, axes] - np.array(centre)
        if turn: c, s = np.cos(turn), np.sin(turn); q = q @ np.array([[c, -s], [s, c]])
        if flip: q = q * [-1, 1]
        k = (np.abs(q[:, 0]) < size[0] / 2) & (np.abs(q[:, 1]) < size[1] / 2); idx, q = idx[k], q[k]
        if not len(idx): return
        im = np.asarray(image, 'f4') / 255; H, W = im.shape[:2]; im = cv2.GaussianBlur(im, (0, 0), max(.3, self.texel / (size[0] / W) * .45)); x, y = (q[:, 0] / size[0] + .5) * W - .5, (.5 - q[:, 1] / size[1]) * H - .5
        v = np.stack([sample(im[..., c] if im.ndim == 3 else im, x, y) for c in range(im.shape[2] if im.ndim == 3 else 1)], -1)
        a = (v[:, 3] if v.shape[1] == 4 else v[:, 0]) * alpha; c = v[:, :3] if v.shape[1] == 4 else np.asarray(colour, 'f4')[None]
        worn = .82 + .18 * smooth(.25, .5, noise(self.P[idx], 45, 5)); a = a * worn; self.col[idx] = self.col[idx] * (1 - a[:, None]) + c * a[:, None]
        if rough is not None: self.rough[idx] = self.rough[idx] * (1 - a) + rough * a

    # ------------------------------------------------------------------ out

    def save(self, stem, lo=-.004, hi=.002, q=88, qh=90, qo=84):
        """Write the pictures of model STEM (.../ID). lo, hi: relief range in metres; return them to save_model."""
        S = self.S; q8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype('u1'); stem = Path(stem); small = stem.parent / 'small'; small.mkdir(parents=True, exist_ok=True)
        col = Image.fromarray(q8(self.full(np.clip(self.col, 0, 1)))); col.save(f'{stem}-color.webp', quality=q, method=6)
        Image.fromarray(q8((self.full(self.h) - lo) / (hi - lo))).save(f'{stem}-height.webp', quality=qh, method=6)
        orm = Image.fromarray(q8(self.full(np.stack([np.clip(self.ao, 0, 1), np.clip(self.rough, .04, 1), np.clip(self.metal, 0, 1)], -1)))).resize((S // 2, S // 2), Image.LANCZOS); orm.save(f'{stem}-orm.webp', quality=qo, method=6)
        s4 = max(256, S // 4); orm.resize((s4, s4), Image.LANCZOS).save(small / f'{stem.name}-orm.webp', quality=78, method=6)
        small_color(stem)
        return lo, hi


def save_model(path, d, heights, length, span=None, lift=0.0, ground=False, nozzles=(), labels=()):
    """ID.glb for the app: nose -Z, up +Y, metres, centred on the airframe's bounds (exclude gear, hook and boom).
    length: true length, fits the drawing; span: checked within 2 %. lift: added height of the drawing's z = 0 (keep the old
    file's, so wheels stay on the runway); ground=True puts the lowest point at y = 0. heights: what Canvas.save returned.
    nozzles: [(x, y, z, r)] author frame, the aft rims the burner flames start from. labels: part names kept for the app and tests."""
    L = float(d['length']); names, mats, on = d['names'], d['mats'], d['on']; hinges = json.loads(str(d['pivots'])); part = d['part']; P = d['pos']
    fixed = ~np.array([bool(o) and hinges[o]['drive'] in ('gear', 'hook', 'boom', 'boom.inner') for o in on])[part]
    q = P[np.repeat(fixed, 3)]; lo, hi = q.min(0), q.max(0); fit = length / (hi[1] - lo[1]); mid = (lo + hi) / 2
    assert .94 < fit < 1.06, f'drawn {hi[1] - lo[1]:.2f} m long, wanted {length}'
    if span: assert abs((hi[0] - lo[0]) * fit / span - 1) < .02, f'span {(hi[0] - lo[0]) * fit:.2f} m, wanted {span}'
    if ground: lift = -lo[2] * fit
    place = lambda p: np.stack([(p[..., 0] - mid[0]) * fit, p[..., 2] * fit + lift, (p[..., 1] - mid[1]) * fit], -1); turn = lambda n: np.stack([n[..., 0], n[..., 2], n[..., 1]], -1)
    blob = io.BytesIO(); views, acc, meshes, nodes, used = [], [], [], [], []; roles = {'skin': 'painted skin', 'glass': 'canopy glass', 'hot': 'nozzle inside'}
    def put(b, target, stride=None):
        while blob.tell() % 4: blob.write(b'\0')
        views.append({'buffer': 0, 'byteOffset': blob.tell(), 'byteLength': len(b), 'target': target, **({'byteStride': stride} if stride else {})}); blob.write(b); return len(views) - 1
    def mesh(name, role, p, n, uv, origin):
        p, n, uv = place(p) - origin, turn(n), np.stack([uv[:, 0], 1 - uv[:, 1]], -1); low, high = p.min(0), p.max(0); c, half = (low + high) / 2, max(float((high - low).max()) / 2, 1e-6)
        key = np.concatenate([np.round((p - c) / half * 32767), np.round(n * 100), np.round(uv * 65535)], 1).astype('i8'); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1, 3); inv = inv[(inv[:, 0] != inv[:, 1]) & (inv[:, 1] != inv[:, 2]) & (inv[:, 0] != inv[:, 2])]
        a = p[first][inv]; face = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); wrong = (face * n[first][inv].sum(1)).sum(1) < 0; inv[wrong] = inv[wrong][:, ::-1]
        inv = inv[np.lexsort((inv.max(1), inv.min(1)))]; v = np.zeros(len(first), [('p', '<i2', 4), ('n', 'i1', 4), ('t', '<u2', 2)]); v['p'][:, :3] = np.round((p[first] - c) / half * 32767); m = n[first] / np.maximum(1e-9, np.linalg.norm(n[first], axis=1, keepdims=True)); v['n'][:, :3] = np.round(m * 127); v['t'] = np.round(np.clip(uv[first], 0, 1) * 65535)
        b = put(v.tobytes(), 34962, 16); i3 = v['p'][:, :3]; k = len(acc); acc.extend([{'bufferView': b, 'componentType': 5122, 'normalized': True, 'count': len(v), 'type': 'VEC3', 'min': [int(x) for x in i3.min(0)], 'max': [int(x) for x in i3.max(0)]}, {'bufferView': b, 'byteOffset': 8, 'componentType': 5120, 'normalized': True, 'count': len(v), 'type': 'VEC3'}, {'bufferView': b, 'byteOffset': 12, 'componentType': 5123, 'normalized': True, 'count': len(v), 'type': 'VEC2'}])
        wide = len(v) > 65535; acc.append({'bufferView': put(inv.ravel().astype('<u4' if wide else '<u2').tobytes(), 34963), 'componentType': 5125 if wide else 5123, 'count': inv.size, 'type': 'SCALAR'})
        if role not in used: used.append(role)
        meshes.append({'name': name, 'primitives': [{'attributes': {'POSITION': k, 'NORMAL': k + 1, 'TEXCOORD_0': k + 2}, 'indices': k + 3, 'material': used.index(role)}]}); nodes.append({'name': name, 'mesh': len(meshes) - 1, 'translation': [float(x) for x in c], 'scale': [half] * 3}); return len(nodes) - 1, len(inv)
    total, tops, at = {}, [], {}
    for h, o in hinges.items():
        at[h] = place(np.array(o['at'])[None])[0]; base = at[o['on']] if o['on'] else np.zeros(3)
        nodes.append({'name': h, 'translation': [float(x) for x in at[h] - base], 'extras': {'fox3_drive': o['drive'], 'fox3_axis': o['axis'], 'fox3_travel': o['travel'], **({'fox3_stays': 1} if o['stays'] else {})}, 'children': []})
    ids = {h: i for i, h in enumerate(hinges)}
    for h, o in hinges.items(): (nodes[ids[o['on']]]['children'] if o['on'] else tops).append(ids[h])
    role = np.array(['glass' if m == 'glass' else 'hot' if m == 'hot' else 'skin' for m in mats])
    for h in ['', *hinges]:
        for r in roles:
            t = np.nonzero(((on == h) & (role == r))[part])[0]
            if not len(t): continue
            i = (t[:, None] * 3 + np.arange(3)).ravel(); k, n = mesh((h + ' ' + r).strip(), r, P[i], d['nor'][i], d['uv'][i], at.get(h, np.zeros(3))); total[(h + ' ' + r).strip()] = n; (nodes[ids[h]]['children'] if h else tops).append(k)
    if 'far_pos' in d and len(d['far_pos']): k, n = mesh('far', 'skin', d['far_pos'], d['far_nor'], d['far_uv'], np.zeros(3)); total['far'] = n; tops.append(k)
    for n in nodes:
        if n.get('children') == []: del n['children']
    nz = [dict(zip('xyzr', (float(v) for v in (*place(np.array(q[:3], float)[None])[0], q[3] * fit)))) for q in nozzles]
    look = {'skin': ([.8, .8, .8, 1], 0, .6), 'glass': ([.4, .4, .35, .5], 0, .05), 'hot': ([.2, .17, .15, 1], .3, .7)}
    g = {'asset': {'version': '2.0', 'generator': 'Fox3 Academy scripts/assets/kit'}, 'scene': 0, 'scenes': [{'nodes': tops, 'extras': {'painted': 1, 'heightM': list(heights), 'textureM': float(d['scale']) * fit, **({'nozzles': nz} if nz else {}), **({'partNames': list(labels)} if labels else {})}}], 'nodes': nodes, 'meshes': meshes, 'accessors': acc, 'bufferViews': views,
         'materials': [{'name': roles[r], **({'alphaMode': 'BLEND'} if r == 'glass' else {}), 'pbrMetallicRoughness': {'baseColorFactor': look[r][0], 'metallicFactor': look[r][1], 'roughnessFactor': look[r][2]}} for r in used], 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization']}
    while blob.tell() % 4: blob.write(b'\0')
    # build_painted.py puts kit/ on PYTHONPATH; the standalone packer lives one level above it.
    import sys
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from pack_glb import order_painted
    sys.path.pop(0)
    g['buffers'] = [{'byteLength': blob.tell()}]; j = json.dumps(g, separators=(',', ':'), default=float).encode(); j += b' ' * (-len(j) % 4); b = order_painted(g, blob.getvalue())
    Path(path).write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(b)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(b), 0x004E4942) + b)
    print(Path(path).name, round((28 + len(j) + len(b)) / 1024), 'KB', total, 'bounds', [round(float(v), 3) for v in (*place(q).min(0), *place(q).max(0))], flush=True)


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description='Rebuild Low colour maps from existing full-size paint.')
    parser.add_argument('--only', nargs='+', help='File ids, e.g. su33 fa18c (default: all painted models)')
    args = parser.parse_args()
    folder = Path(__file__).resolve().parents[3] / 'src/assets/models'
    ids = args.only or sorted(p.name.removesuffix('-color.webp') for p in folder.glob('*-color.webp'))
    for model in ids:
        small_color(folder / model)
