"""Original stencil masks. Stamp in metres on the finished mesh."""
from PIL import Image, ImageDraw, ImageFont
import numpy as np


def font(size, bold=True, name=None): return ImageFont.truetype(name or ('/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf' if bold else '/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed.ttf'), size)


def text(s, px=96, pad=.1, spacing=0, name=None):
    """Words as a mask, returned with their width / height."""
    f = font(px, True, name); w = sum(f.getlength(c) + spacing for c in s); im = Image.new('L', (int(w + 2 * pad * px), int(px * 1.24)), 0); d = ImageDraw.Draw(im); x = pad * px
    for c in s: d.text((x, 0), c, 255, f); x += f.getlength(c) + spacing
    box = im.getbbox(); im = im.crop(box); return im, im.width / im.height


def star_bar(px=512, dark=(70, 76, 82), light=(150, 156, 160)):
    """Low-visibility star and bars."""
    W, H = px * 2, px; im = Image.new('RGBA', (W * 2, H * 2), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = (W, H); r = H * .92
    d.rectangle((c[0] - 1.95 * r, c[1] - .52 * r + r * .02, c[0] + 1.95 * r, c[1] + .02 * r), fill=dark + (255,)); d.ellipse((c[0] - r, c[1] - r, c[0] + r, c[1] + r), fill=dark + (255,))
    b = r * .09
    for s in (-1, 1): d.rectangle(sorted_box(c[0] + s * 1.03 * r, c[1] - .52 * r + b, c[0] + s * (1.95 * r - b), c[1] + .02 * r - b), fill=light + (255,))
    q = r * .90; pts = [(c[0] + (q if k % 2 == 0 else q * .382) * np.sin(np.pi * k / 5), c[1] - (q if k % 2 == 0 else q * .382) * np.cos(np.pi * k / 5)) for k in range(10)]; d.polygon(pts, fill=light + (255,))
    return im.resize((W, H), Image.LANCZOS)


def sorted_box(a, b, c, d): return (min(a, c), min(b, d), max(a, c), max(b, d))


def stencil(c, mask, axes, centre, words, height, colour, width=None, font_path=None, **options):
    im, ratio = text(words, px=96, spacing=5, name=font_path)
    c.stamp(mask, axes, centre, (width or ratio*height, height), im, colour, **options)
