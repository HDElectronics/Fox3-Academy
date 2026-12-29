"""Six metres of dry steppe seen from above: earth, cracks, stones, flattened grass. Tiles without a seam.
python3 scripts/assets/ground/soil.py src/assets/ground"""
import sys
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage
N, M = 2048, 6.0; rng = np.random.default_rng(12)
def waves(beta, lo=1, hi=N // 2, seed=0):
    r = np.random.default_rng(seed); f = np.fft.fftfreq(N) * N; q = np.hypot(*np.meshgrid(f, f)); a = np.where((q >= lo) & (q <= hi), np.maximum(q, 1.0) ** -beta, 0); s = np.fft.ifft2(np.fft.fft2(r.standard_normal((N, N))) * a).real; s -= s.mean(); return (s / s.std()).astype('f4')
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
big, mid, fine, dust = waves(1.8, 1, 60, 1), waves(1.5, 4, 300, 2), waves(1.0, 40, N // 2, 3), waves(.4, 200, N // 2, 4)
h = .010 * big + .004 * mid + .0016 * fine; hx = lambda s: np.array([int(s[i:i + 2], 16) / 255 for i in (1, 3, 5)], 'f4')
col = hx('#7d6b4c') * (1 + .10 * big + .07 * mid + .06 * dust)[..., None]; col += (hx('#5d4d35') - col) * sm(.2, 1.6, mid + .5 * big)[..., None] * .6
def wrap(img, x, y, r, fn):
    """Stamp a small picture at x, y with wrap-around."""
    R = int(np.ceil(r)); yy, xx = np.mgrid[-R:R + 1, -R:R + 1]; fn((np.round(y).astype(int) + yy) % N, (np.round(x).astype(int) + xx) % N, xx, yy)
# stones
for k in range(2600):
    r = 2 + 15 * rng.random() ** 6; x, y = rng.random(2) * N; a = rng.random() * 3.14; e = .6 + .4 * rng.random(); tone = hx(rng.choice(['#8f8674', '#6f675a', '#a39a86', '#7c6a52'])) * (.8 + .4 * rng.random()); bump = rng.random(4)
    def put(Y, X, xx, yy, r=r, a=a, e=e, tone=tone, b=bump):
        u, v = xx * np.cos(a) + yy * np.sin(a), (-xx * np.sin(a) + yy * np.cos(a)) / e; t = np.arctan2(v, u); q = np.hypot(u, v) / (r * (.82 + .10 * np.sin(3 * t + b[0] * 6) + .07 * np.sin(5 * t + b[1] * 6))); m = sm(1, .8, q)
        dome = np.sqrt(np.clip(1 - q * q, 0, 1)) * r * M / N * .75; h[Y, X] = np.maximum(h[Y, X], np.where(q < 1, h[Y, X] * .3 + dome, -9)); col[Y, X] = col[Y, X] * (1 - m[..., None]) + tone * (.75 + .35 * dust[Y, X, None] * .2 + .25 * dome[..., None] / (r * M / N)) * m[..., None]; ring = np.exp(-((q - 1.12) / .16) ** 2)[..., None] * .35; col[Y, X] *= 1 - ring
    wrap(None, x, y, r * 1.5 + 2, put)
# grass, laid over by wind, in clumps
clump = sm(-.35, .75, big * .6 + mid * .55); B = 3; H = np.zeros((N, N), 'f4'); G = np.zeros((N, N, 3), 'f4'); A = np.zeros((N, N), 'f4')
for k in range(52000):
    x, y = rng.random(2) * N
    if rng.random() > clump[int(y), int(x)] * .95 + .04: continue
    L = (18 + 48 * rng.random()) * 1.0; a = rng.normal(.7, .9) + (rng.random() < .25) * 3.14; bend = rng.normal(0, .5); n = 7; t = np.linspace(0, 1, n); X = x + np.cumsum(np.cos(a + bend * t)) * L / n; Y = y + np.cumsum(np.sin(a + bend * t)) * L / n
    dry = rng.random(); c = (hx('#8d8250') * dry + hx('#59652f') * (1 - dry)) * (.65 + .65 * rng.random()); z = .004 + .016 * rng.random(); w = 1 + int(rng.random() < .35)
    for ox in ((0, -N, N) if (X.min() < 4 or X.max() > N - 4) else (0,)):
        for oy in ((0, -N, N) if (Y.min() < 4 or Y.max() > N - 4) else (0,)):
            p = np.round(np.stack([X + ox, Y + oy], 1) * 8).astype('i4').reshape(-1, 1, 2)
            cv2.polylines(G, [p], False, c.tolist(), w + 1, cv2.LINE_AA, 3); cv2.polylines(A, [p], False, 1.0, w + 1, cv2.LINE_AA, 3); cv2.polylines(H, [p], False, float(z), w + 1, cv2.LINE_AA, 3)
A = np.clip(A, 0, 1); under = cv2.GaussianBlur(np.pad(A, 40, mode='wrap'), (0, 0), 5)[40:-40, 40:-40]; col *= (1 - .38 * under)[..., None]; col = col * (1 - A[..., None]) + np.minimum(G, 1) * A[..., None]; h = h + H + .003 * under
soft = cv2.GaussianBlur(np.pad(h, 60, mode='wrap'), (0, 0), 14)[60:-60, 60:-60]; ao = np.clip((h - soft) / .012, -1, 1); col *= (1 + .24 * ao)[..., None]
for a in (col, h[..., None]):                           # even out broad patches: they are what the eye sees repeating
    low = np.dstack([cv2.GaussianBlur(np.pad(a[..., k], 600, mode='wrap'), (0, 0), 190)[600:-600, 600:-600] for k in range(a.shape[2])])
    if a.shape[2] == 3: a *= 1 + .85 * (low.reshape(-1, 3).mean(0) / low - 1)
    else: a -= .85 * (low - low.mean())
h -= np.percentile(h, .2); q = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype('u1'); mean = (np.clip(col, 0, 1) ** 2.2).reshape(-1, 3).mean(0)
Image.fromarray(q(col)).resize((N // 2, N // 2), Image.LANCZOS).save(sys.argv[1] + '/soil-color.webp', quality=82, method=6); Image.fromarray(q(h / .05)).resize((N // 2, N // 2), Image.LANCZOS).save(sys.argv[1] + '/soil-height.webp', quality=80, method=6)
print('mean colour (linear)', (np.clip(col, 0, 1) ** 2.2).reshape(-1, 3).mean(0).round(3), 'height', h.max().round(3))
