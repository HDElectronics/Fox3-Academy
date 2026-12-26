"""What the three tankers need on top of ../jetkit.py: windows, stripes and panel lines that follow a big round body,
engine nacelles, hose pods and the KC-135's boom. Same author frame: x = right, y = metres aft of the nose, z = up,
with z = 0 on the fuselage axis (the app places that axis, see TANKER_FIT in src/render/flightOps/tanker.ts).
Outside shape and paint only.
"""
import sys
from math import acos, asin, copysign, cos, floor, hypot, pi, sin
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import jetkit  # noqa: E402
from jetkit import Jet, sec, spline, squash  # noqa: E402,F401
from mathutils import Vector  # noqa: E402

# These wings are four times the size of a fighter's and the files must stay small: the same section with fewer points.
jetkit.CHORD[:] = [(0, 0), (.02, .42), (.09, .80), (.25, .99), (.46, .95), (.70, .66), (1, .06)]

GLASS = (.030, .040, .050)


class Tanker(Jet):
    """A Jet with a remembered main body, so that flat shapes can be laid on its skin by drawing coordinates."""

    def __init__(self, *args, **kw):
        super().__init__(*args, **kw)
        # The name keeps the app from tinting the panes; they are painted, not see-through.
        self.material('pane', 'flight deck glass', GLASS, .35, .16)

    def body(self, name, sections, seg=30, steps=1, **kw):
        self.rows = spline(sections, steps)
        self.seg = seg
        return self.loft(name, sections, steps=steps, seg=seg, **kw)

    def row(self, y, rows=None):
        rows = rows or self.rows
        for a, b in zip(rows, rows[1:]):
            if a[0] <= y <= b[0]:
                t = (y - a[0]) / max(1e-9, b[0] - a[0])
                return tuple(p + (q - p) * t for p, q in zip(a, b))
        raise ValueError(f'{self.key}: {y} m is not on the body')

    def skin(self, y, v, side):
        """Point of the body skin, its outward direction and the facet it lies on. side 1 / -1: v is the height z on that
        flank; 'belly' / 'top': v is the offset x from the centreline."""
        r = self.row(y)
        _, w, zb, zt, zm, up, dn, x, _ = r
        if side in (1, -1):
            half, p = (zt - zm, up) if v >= zm else (zm - zb, dn)
            k = min(1, abs(v - zm) / max(1e-6, half)) ** (1 / p)
            a = asin(k) if v >= zm else -asin(k)
            a = a if side > 0 else pi - a
        else:
            p = up if side == 'top' else dn
            a = acos(max(-1, min(1, copysign(abs((v - x) / max(1e-6, w)) ** (1 / p), v - x))))
            a = a if side == 'top' else -a
        step = 2 * pi / self.seg
        j = floor(a / step + 1e-9)
        ring = self.ring(r, self.seg)
        p0, p1 = Vector(ring[j % self.seg]), Vector(ring[(j + 1) % self.seg])
        axis = 2 if side in (1, -1) else 0
        span = p1[axis] - p0[axis]
        at = p0.lerp(p1, min(1, max(0, (v - p0[axis]) / span)) if abs(span) > 1e-6 else .5)
        # Outward: across the facet, leaning with the taper of the body.
        fore, back = self.row(max(self.rows[0][0], y - .3)), self.row(min(self.rows[-1][0], y + .3))
        q0, q1 = (Vector(self.ring(k, self.seg)[j % self.seg]) for k in (fore, back))
        n = (q1 - q0).cross(p1 - p0)
        n = n.normalized() if n.length > 1e-9 else Vector((0, 0, 1))
        out = at - Vector((x, y, zm))
        return at, n if n.dot(out) >= 0 else -n, (j, sum(k[0] <= y for k in self.rows))

    def patch(self, name, corners, side, mat='pane', tone=(1, 1, 1), n=(2, 3), lift=.024):
        """A painted four-corner shape on the body skin; corners (y, v) in order, split n[0] times
        from the first corner to the second and n[1] times from the second to the third."""
        a, b, c, d = corners
        verts, looks = [], []
        for i in range(n[0] + 1):
            for j in range(n[1] + 1):
                s, t = i / n[0], j / n[1]
                y, v = ((a[k] * (1 - s) + b[k] * s) * (1 - t) + (d[k] * (1 - s) + c[k] * s) * t for k in (0, 1))
                p, q, _ = self.skin(y, v, side)
                verts.append(tuple(p + q * lift))
                looks.append(q)
        w = n[1] + 1
        faces = [(i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j) for i in range(n[0]) for j in range(n[1])]
        out = sum(looks, Vector())
        return self.mesh(name, verts, faces, mat, tone, lambda _: out)

    def line(self, name, path, side, width=.04, tone='seam', lift=.012, mat='paint'):
        """A painted line on the body skin through drawing points (y, v), bent only where it crosses an edge of the mesh."""
        out, looks = [], {}
        for (y0, v0), (y1, v1) in zip(path, path[1:]):
            n = max(2, round(hypot(y1 - y0, v1 - v0) / .03))
            last = None
            for i in range(n + 1):
                p, q, facet = self.skin(y0 + (y1 - y0) * i / n, v0 + (v1 - v0) * i / n, side)
                if (i in (0, n) or facet != last) and (not out or (p - Vector(out[-1])).length > .02):
                    out.append(tuple(p))
                    looks[tuple(p)] = tuple(q)
                last = facet
        near = lambda c: looks.get(tuple(c)) or min(looks.items(), key=lambda k: (Vector(k[0]) - Vector(c)).length)[1]
        return self.ribbon(name, out, width, near, lift, mat, tone)

    def frame(self, y, tone='seam', width=.03, low=-.97, high=.97):
        """A panel joint round the body at y, both sides."""
        _, _, zb, zt, zm, *_ = self.row(y)
        for s in (-1, 1):
            self.line(f'Joint {y} {s}', [(y, zm + (zm - zb) * low), (y, zm + (zt - zm) * high)], s, width, tone)

    def porthole(self, name, y, z, side, r, lift=.022, seg=10):
        """A round window on a flank."""
        c, q, _ = self.skin(y, z, side)
        pts = [c + q * lift]
        for k in range(seg):
            p, n, _ = self.skin(y + r * cos(2 * pi * k / seg), z + r * sin(2 * pi * k / seg), side)
            pts.append(p + n * lift)
        self.mesh(name, [tuple(p) for p in pts], [(0, k + 1, (k + 1) % seg + 1) for k in range(seg)], 'pane', (1, 1, 1), lambda _: tuple(q))

    def cast(self, name, host, corners, look, mat='pane', tone=(1, 1, 1), n=(2, 2), lift=.02):
        """A painted four-corner shape thrown along `look` onto any other mesh (bulges, wings)."""
        a, b, c, d = (Vector(p) for p in corners)
        grid = [tuple(a.lerp(b, i / n[0]).lerp(d.lerp(c, i / n[0]), j / n[1])) for i in range(n[0] + 1) for j in range(n[1] + 1)]
        hits = self.shoot(host, grid, look)
        assert len(hits) == len(grid), f'{self.key}: {name} misses {host}'
        w = n[1] + 1
        faces = [(i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j) for i in range(n[0]) for j in range(n[1])]
        return self.mesh(name, [tuple(Vector(p) - Vector(look) * lift) for p, _ in hits], faces, mat, tone, lambda _: tuple(-q for q in look))

    def disc(self, name, centre, r, look, mat='dark', tone='', seg=16, pivot=None):
        """A flat round face looking along +-y."""
        pts = [(centre[0] + r * cos(2 * pi * k / seg), centre[1], centre[2] + r * sin(2 * pi * k / seg)) for k in range(seg)]
        return self.mesh(name, pts, [tuple(range(seg))], mat, tone, lambda _: (0, look, 0), pivot)

    def tunnel(self, name, x, y, z, r, inner, depth, tone='lip', seg=16, pivot=None, flat=1.0):
        """An open tail end: a ring face at y and dark walls running forward, seen from behind. flat squares the hole."""
        def hoop(q, at):
            return [(x + q * squash(cos(2 * pi * k / seg), flat), at, z + q * squash(sin(2 * pi * k / seg), flat)) for k in range(seg)]
        quad = [(k, (k + 1) % seg, (k + 1) % seg + seg, k + seg) for k in range(seg)]
        self.mesh(name + ' rim', hoop(r, y) + hoop(inner, y - .01), quad, 'paint', tone, lambda _: (0, 1, 0), pivot)
        self.mesh(name + ' tunnel', hoop(inner, y - .01) + hoop(inner * .9, y - depth), quad + [tuple(range(seg, 2 * seg))], 'dark', '',
                  lambda c: (x - c[0], .3, z - c[2]), pivot)

    def pylon(self, name, x, low, high, thick, side=1, pivot=None):
        """A swept strut between two heights, x metres out on one side. low / high: (z, leading y, trailing y)."""
        self.foil(name, [(*r, x, thick) for r in (low, high)], side, upright=True, gap=9, pivot=pivot)

    def band(self, name, x, z, rows, colour, seg=18, pivot=None):
        """A painted ring round a nacelle or a pod: (y, radius) rows a hair outside its skin."""
        self.loft(name, on_axis(rows, x, z), 'gear', colour, steps=1, seg=seg, front=False, back=False, pivot=pivot)

    def spinner(self, name, x, y, z, r, length, mat='metal', tone=(.8, .8, .8), seg=16, pivot=None):
        """A cone nose, or a pointed tail for a negative length."""
        steps = [(0, .06), (.3, .68), (1, 1)]
        rows = [(y + length * a, r * b) for a, b in steps]
        if length < 0:
            rows = rows[::-1]
        self.loft(name, [sec(q, w, z - w, z + w, x=x) for q, w in rows], mat, tone, steps=1, seg=seg, pivot=pivot)


def on_axis(rows, x, z):
    """Round sections from (y, radius) rows."""
    return [sec(y, r, z - r, z + r, x=x) for y, r in rows]
