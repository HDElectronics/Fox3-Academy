"""Shared helpers for the rebuilt jet exteriors: lofted bodies, crisp lifting surfaces with real flap cuts, raked
intakes, canopy with a pilot's outline, exhausts, landing gear, flush markings, and paint baked into vertex colours.

Author frame: x = right, y = metres aft of the nose tip, z = up. Export: glTF nose -Z, up +Y, metres.
Recognition-level exterior art only: outlines are read off public three-views, nothing here is engineering data.

Moving parts hang on empties that carry custom properties, kept through prepare_models.py and read by
src/render/jetRig.ts: fox3_drive (gear, flaps, speedbrake, hook), fox3_axis (glTF axis) and fox3_travel (radians).
Gear is authored down (stowed = turned by travel and hidden, unless fox3_stays is set); flaps, speedbrake and hook are
authored closed.
"""
import json
import math
import sys
from math import cos, pi, radians, sin
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

# prepare_models.py thins an aircraft above about 18900 triangles; stay under it so the authored sections survive.
TRIANGLE_BUDGET = 18000


def sec(y, w, zb, zt, zm=None, up=1.0, dn=1.0, x=0.0, lean=0.0):
    """Body cross-section at y: half width w, from zb to zt, widest at zm. up / dn shape the upper and lower half:
    1 is an ellipse, smaller is boxier. lean pushes the bottom aft of the top by that many metres (raked faces)."""
    return (y, w, zb, zt, (zb + zt) / 2 if zm is None else zm, up, dn, x, lean)


def squash(v, power):
    return math.copysign(abs(v) ** power, v)


def spline(stations, steps):
    """Catmull-Rom rows through the stations, every value clamped to its span so nothing bulges past the drawing."""
    rows, last = [], len(stations) - 1
    for i in range(last):
        a, b, c, d = stations[max(0, i - 1)], stations[i], stations[i + 1], stations[min(last, i + 2)]
        for j in range(steps):
            t = j / steps
            row = [b[0] + (c[0] - b[0]) * t]
            for k in range(1, len(b)):
                v = .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t
                          + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)
                row.append(min(max(v, min(b[k], c[k])), max(b[k], c[k])))
            rows.append(tuple(row))
    return rows + [tuple(stations[-1])]


# Artist section for wings and fins: (share of the chord, share of the half thickness). Not an aerofoil.
CHORD = [(0, 0), (.012, .34), (.05, .66), (.14, .92), (.27, .99), (.41, .98), (.55, .86), (.68, .69), (.81, .46), (1, .06)]


def thickness(u):
    for (a, ta), (b, tb) in zip(CHORD, CHORD[1:]):
        if u <= b:
            return ta + (tb - ta) * (u - a) / (b - a)
    return CHORD[-1][1]


class Jet:
    """One aircraft under construction. Methods add meshes; finish() paints, checks, exports and writes the manifest."""

    def __init__(self, key, name, length, span, paint, tones, references, caveats, metal=(.17, .165, .16), rise=0.0):
        self.key, self.name, self.length, self.span, self.rise = key, name, length, span, rise   # rise lifts the drawing's z = 0
        self.tones, self.references, self.caveats = tones, references, caveats
        self.objects, self.pivots, self.mats, self.ground = [], {}, {}, False
        self.labels = []   # part names kept in the shipped file (scene extras partNames)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.collection = bpy.data.collections.new(name + ' exterior')
        bpy.context.scene.collection.children.link(self.collection)
        # Names decide what the app may tint (src/render/assets.ts): canopy, dark, nozzle and stencil parts keep their colour.
        self.material('paint', name + ' airframe paint', paint, .06, .50)
        self.material('metal', 'nozzle metal', metal, .72, .42)
        self.material('dark', 'dark recess', (.012, .014, .016), 0, .8)
        self.material('glass', 'canopy glass', (.020, .030, .036), .25, .07, alpha=.52)
        self.material('gear', 'gear stencil white', (.62, .64, .65), .05, .5)
        self.material('mark', 'stencil marking', (.9, .9, .9), 0, .6)
        self.material('side', 'side marking', paint, .06, .50)

    def material(self, tag, name, colour, metal=0.0, rough=.5, alpha=1.0):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        m.use_backface_culling = True
        m.diffuse_color = (*colour, alpha)
        shader = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        shader.inputs['Base Color'].default_value = (*colour, 1)
        shader.inputs['Metallic'].default_value = metal
        shader.inputs['Roughness'].default_value = rough
        shader.inputs['Alpha'].default_value = alpha
        if alpha < 1:
            m.surface_render_method = 'BLENDED'
        self.mats[tag] = m

    # -------------------------------------------------------------------------------------- meshes

    def to_blender(self, v):
        return Vector((v[0], self.length / 2 - v[1], v[2] + self.rise))

    def to_author(self, v):
        return (v.x, self.length / 2 - v.y, v.z - self.rise)

    def mesh(self, name, verts, faces, mat='paint', tone='skin', facing=None, pivot=None):
        """One object from author-frame vertices. Closed shells find their own outside; an open surface passes
        facing(centre) -> direction its faces must look along (author frame)."""
        data = bpy.data.meshes.new(name)
        data.from_pydata([self.to_blender(v) for v in verts], [], faces)
        data.validate()
        bm = bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
        if facing is None:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        else:
            bm.normal_update()
            for f in list(bm.faces):
                c = f.calc_center_median()
                d = facing(self.to_author(c))
                if f.normal.dot(Vector((d[0], -d[1], d[2]))) < 0:
                    f.normal_flip()
        bm.to_mesh(data)
        bm.free()
        data.materials.append(self.mats[mat])
        data.polygons.foreach_set('use_smooth', [True] * len(data.polygons))
        ob = bpy.data.objects.new(name, data)
        ob['tone'] = list(tone) if isinstance(tone, tuple) else tone
        ob['pivot'] = pivot or ''
        self.collection.objects.link(ob)
        self.objects.append(ob)
        return ob

    def ring(self, row, seg):
        y, w, zb, zt, zm, up, dn, x, lean = row
        out = []
        for j in range(seg):
            a = 2 * pi * j / seg
            top = sin(a) >= 0
            p = up if top else dn
            z = zm + ((zt - zm) if top else (zm - zb)) * squash(sin(a), p)
            out.append((x + w * squash(cos(a), p), y + lean * (zt - z) / max(.01, zt - zb), z))
        return out

    def loft(self, name, sections, mat='paint', tone='skin', steps=3, seg=32, front=True, back=True, pivot=None):
        rows = spline(sections, steps)
        verts = [p for r in rows for p in self.ring(r, seg)]
        faces = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j)
                 for i in range(len(rows) - 1) for j in range(seg)]
        if front:
            faces.append(tuple(range(seg)))
        if back:
            faces.append(tuple((len(rows) - 1) * seg + j for j in range(seg)))
        if front and back:
            return self.mesh(name, verts, faces, mat, tone, pivot=pivot)
        axis = [(r[7], r[0], r[4]) for r in rows]

        def outward(c):
            near = min(axis, key=lambda p: abs(p[1] - c[1]))
            return (c[0] - near[0], 0, c[2] - near[2]) if abs(c[1] - rows[-1][0]) > 1e-4 or not back else (0, 1, 0)
        return self.mesh(name, verts, faces, mat, tone, outward, pivot)

    def intake(self, name, sections, lip=.05, depth=1.3, seg=32, steps=3, back=True):
        """A duct with an open, raked mouth: outer skin, a thin bright lip, dark walls running in, a dark end."""
        self.loft(name, sections, steps=steps, seg=seg, front=False, back=back)
        mouth = self.ring(sections[0], seg)
        cx, cz = sum(p[0] for p in mouth) / seg, sum(p[2] for p in mouth) / seg
        w, h = sections[0][1], (sections[0][3] - sections[0][2]) / 2
        inner = [(cx + (p[0] - cx) * (1 - lip / w), p[1] + .015, cz + (p[2] - cz) * (1 - lip / h)) for p in mouth]
        deep = [(cx + (p[0] - cx) * .86, p[1] + depth, cz + (p[2] - cz) * .86) for p in mouth]
        quad = [(j, (j + 1) % seg, (j + 1) % seg + seg, j + seg) for j in range(seg)]
        self.mesh(name + ' lip', mouth + inner, quad, 'paint', 'lip', lambda c: (0, -1, 0))
        self.mesh(name + ' throat', inner + deep, quad + [tuple(range(seg, 2 * seg))], 'dark', '',
                  lambda c: (cx - c[0], -.3, cz - c[2]))

    def foil(self, name, stations, side=1, upright=False, mat='paint', tone='skin', cut=None, part='all', gap=.35, pivot=None):
        """A wing, tailplane or fin through stations given exactly (corners stay crisp).
        Flat: (span, leading y, trailing y, z, half thickness). Upright: (height z, leading y, trailing y, x, half thickness).
        cut=share of the chord: part='main' stops there with a blunt face, part='flap' is the piece behind it, 'upper' and
        'lower' are that piece split along its middle."""
        rows = []
        for a, b in zip(stations, stations[1:]):
            n = max(1, round(math.hypot(b[0] - a[0], (b[1] - a[1]) * .5) / gap / 2))
            rows += [tuple(a[k] + (b[k] - a[k]) * j / n for k in range(5)) for j in range(n)]
        rows.append(stations[-1])
        us = [u for u, _ in CHORD]
        if part == 'main':
            us = [u for u in us if u < cut - .02] + [cut]
        elif part != 'all':
            us = [cut, cut + .012, cut + .05] + [u for u in us if u > cut + .06]
        profile = [(u, thickness(u) * (.35 if part == 'flap' and i == 0 else 1)) for i, u in enumerate(us)]
        closed = profile[0][1] == 0
        loop = [(u, t) for u, t in profile] + [(u, -t) for u, t in reversed(profile[1:] if closed else profile)]
        if part in ('upper', 'lower'):
            way = 1 if part == 'upper' else -1
            loop = [(u, way * t) for u, t in profile] + [(1, way * .01), (cut, way * .01)]
        verts = []
        for s, lead, trail, base, half in rows:
            for u, t in loop:
                y = lead + (trail - lead) * u
                verts.append((side * (base + half * t), y, s) if upright else (side * s, y, base + half * t))
        n = len(loop)
        faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)
                 for i in range(len(rows) - 1) for j in range(n)]
        faces += [tuple(range(n)), tuple((len(rows) - 1) * n + j for j in range(n))]
        return self.mesh(name, verts, faces, mat, tone, pivot=pivot)

    @staticmethod
    def station_at(stations, s):
        for a, b in zip(stations, stations[1:]):
            if a[0] <= s <= b[0]:
                t = (s - a[0]) / (b[0] - a[0])
                return tuple(a[k] + (b[k] - a[k]) * t for k in range(5))
        raise ValueError(s)

    def between(self, stations, s0, s1):
        """The stations from span s0 to s1, cut exactly at both ends."""
        inside = [s for s in stations if s0 + 1e-6 < s[0] < s1 - 1e-6]
        return [self.station_at(stations, s0), *inside, self.station_at(stations, s1)]

    def wing(self, name, stations, flap, cut=.78, droop=35, gap=.35, swing=None, outer=None, split=None):
        """Both wings with a trailing-edge flap between two spans that really hinges. swing=(x, y, z) hangs each wing on a
        vertical pivot named wing.swing.port / starboard, which the app turns with speed. outer: a second flap further out;
        split: a span whose rear part opens up and down as the speedbrake (the A-10's split ailerons)."""
        spans = [('flap', *flap)] + ([('outer flap', *outer)] if outer else []) + ([('split', *split)] if split else [])
        for side, word in ((-1, 'port'), (1, 'starboard')):
            on = None
            if swing:
                on = 'wing.swing.' + word
                self.pivot(on, 'sweep', (side * swing[0], *swing[1:]), (0, 0, 1), radians(48))
            done = stations[0][0]
            for what, s0, s1 in spans:
                if s0 > done + 1e-6:
                    self.foil(f'{name} {"root" if done == stations[0][0] else "rib " + what} {word}', self.between(stations, done, s0), side, gap=gap, pivot=on)
                middle, done = self.between(stations, s0, s1), s1
                self.foil(f'{name} {what} bay {word}', middle, side, cut=cut, part='main', gap=gap, pivot=on)
                hinge = [(side * s[0], s[1] + (s[2] - s[1]) * cut, s[3]) for s in (middle[0], middle[-1])]
                axis = tuple(b - a for a, b in zip(*hinge))
                if what == 'split':
                    for part, travel in (('upper', -1), ('lower', 1)):
                        node = f'deceleron.{word}.{part}'
                        # The mirrored side runs its hinge line the other way.
                        self.pivot(node, 'speedbrake', hinge[0], axis, travel * side * radians(55), on=on)
                        self.foil(f'{name} split {part} {word}', middle, side, cut=cut, part=part, gap=gap, pivot=node)
                    continue
                node = ('flap.' if what == 'flap' else 'flap.outer.') + word
                self.pivot(node, 'flaps', hinge[0], axis, radians(droop), down=True, on=on)
                self.foil(f'{name} {what} {word}', middle, side, cut=cut, part='flap', pivot=node)
            self.foil(name + ' tip ' + word, self.between(stations, done, stations[-1][0]), side, gap=gap, pivot=on)

    def slab(self, name, outline, thick, mat='paint', tone='skin', pivot=None, normal=(1, 0, 0)):
        """A flat plate: outline points in space, thickness along normal."""
        n = Vector(normal).normalized() * thick / 2
        m = len(outline)
        verts = [tuple(Vector(p) - n) for p in outline] + [tuple(Vector(p) + n) for p in outline]
        faces = [tuple(range(m)), tuple(range(m, 2 * m))] + [(j, (j + 1) % m, (j + 1) % m + m, j + m) for j in range(m)]
        return self.mesh(name, verts, faces, mat, tone, pivot=pivot)

    def tube(self, name, points, radius, mat='paint', tone='skin', seg=8, pivot=None, end=None):
        """A round bar through points; `end` tapers the last ring."""
        verts, n = [], len(points)
        for i, p in enumerate(points):
            d = (Vector(points[min(n - 1, i + 1)]) - Vector(points[max(0, i - 1)])).normalized()
            u = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized()
            w = d.cross(u)
            r = end if end is not None and i == n - 1 else radius
            verts += [tuple(Vector(p) + (u * cos(2 * pi * j / seg) + w * sin(2 * pi * j / seg)) * r) for j in range(seg)]
        faces = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(n - 1) for j in range(seg)]
        faces += [tuple(range(seg)), tuple((n - 1) * seg + j for j in range(seg))]
        return self.mesh(name, verts, faces, mat, tone, pivot=pivot)

    def ball(self, name, centre, size, mat, tone='', seg=10, rows=6):
        verts = [(centre[0] + size[0] * sin(pi * i / rows) * cos(2 * pi * j / seg), centre[1] + size[1] * sin(pi * i / rows) * sin(2 * pi * j / seg),
                  centre[2] + size[2] * cos(pi * i / rows)) for i in range(rows + 1) for j in range(seg)]
        faces = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(rows) for j in range(seg)]
        return self.mesh(name, verts, faces, mat, tone)

    # -------------------------------------------------------------------------------------- features

    def canopy(self, stations, bows, pilot, sill=-.10, seg=20, steps=4, frame=.05):
        """Glazed shell over a dark tub with a seat and a pilot. Stations: (y, half width, height, sill z).
        bows: (y, lean): a frame arch at y whose top sits `lean` metres aft of its foot. pilot: head y, one per seat."""
        rows = spline(stations, steps)
        n = seg + 1
        arc = lambda r, grow=0.0: [((r[1] + grow) * cos(pi * j / seg), r[0], r[3] + (r[2] + grow) * sin(pi * j / seg)) for j in range(n)]
        verts = [p for r in rows for p in arc(r)]
        faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(rows) - 1) for j in range(seg)]
        self.mesh('Canopy glass', verts, faces, 'glass', '', lambda c: (c[0], 0, c[2] - stations[0][3] + .25))
        # The tub the glass closes over: a dark floor a little below the sill.
        edge = [(r[1] * 1.0, r[0], r[3] + .004) for r in rows] + [(-r[1] * 1.0, r[0], r[3] + .004) for r in reversed(rows)]
        self.mesh('Cockpit floor', edge, [tuple(range(len(edge)))], 'dark', '', lambda c: (0, 0, 1))
        at = lambda y: min(rows, key=lambda r: abs(r[0] - y))
        for y, lean in bows:
            foot = at(y)
            pts = []
            for j in range(n):
                k = sin(pi * j / seg)
                r = at(y + lean * k)
                pts.append((r[1] * cos(pi * j / seg), y + lean * k, r[3] + r[2] * k))
            self.ribbon('Canopy bow %.2f' % y, pts, frame * 2, lambda p, f=foot: (p[0], 0, p[2] - f[3] + .2), lift=.012, tone='frame')
        for s in (-1, 1):
            self.ribbon('Canopy sill %d' % s, [(s * r[1], r[0], r[3]) for r in rows], frame * 1.6, lambda p, s=s: (s, 0, .25), lift=.014, tone='frame')
            # A skirt below the sill closes the gap where the body falls away under the glass.
            skirt = [(s * r[1], r[0], r[3]) for r in rows] + [(s * r[1] * .97, r[0], r[3] - .20) for r in rows]
            m = len(rows)
            self.mesh('Canopy skirt %d' % s, skirt, [(i, i + 1, i + 1 + m, i + m) for i in range(m - 1)], 'paint', 'skin', lambda p, s=s: (s, 0, .1))
        for y in pilot:
            r = at(y)
            top = r[3] + r[2]
            head = top - .30
            self.slab('Ejection seat', [(0, y + .16, r[3] - .1), (0, y + .30, head + .16), (0, y + .44, head + .16), (0, y + .46, r[3] - .1)], .44, 'dark', '')
            self.ball('Pilot helmet', (0, y, head), (.135, .15, .15), 'gear', 'helmet')
            self.loft('Pilot shoulders', [sec(y - .10, .12, r[3] - .1, head - .16), sec(y + .02, .25, r[3] - .1, head - .10, up=.7), sec(y + .16, .22, r[3] - .1, head - .12, up=.7)],
                      'gear', 'suit', steps=1, seg=12)
            front = at(y - .75)
            self.slab('Glare shield', [(0, y - 1.05, front[3] + .02), (0, y - .62, front[3] + front[2] * .42), (0, y - .50, front[3] + .02)], front[1] * 1.3, 'dark', '')

    def nozzle(self, name, x, z, y0, y1, r0, r1, petals=16, bend=.55):
        """Petalled exhaust: metal outside, dark inside. y0 / r0 where it leaves the airframe, y1 / r1 at the lip."""
        seg = petals * 2
        rows = [(y0, r0), (y0 + (y1 - y0) * bend, r0 * .97), (y1, r1)]
        circle = lambda y, r: [(x + r * cos(2 * pi * j / seg), y, z + r * sin(2 * pi * j / seg)) for j in range(seg)]
        quads = lambda k: [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(k) for j in range(seg)]
        self.mesh(name + ' petals', [p for y, r in rows for p in circle(y, r)], quads(2), 'metal', 'petal', lambda c: (c[0] - x, 0, c[2] - z))
        inside = [(y1, r1), (y1 - .02, r1 * .93), (y1 - (y1 - y0) * .8, r1 * .72)]
        self.mesh(name + ' lip', [p for y, r in inside[:2] for p in circle(y, r)], quads(1), 'metal', 'burnt', lambda c: (0, 1, 0))
        self.mesh(name + ' throat', [p for y, r in inside[1:] for p in circle(y, r)], quads(1) + [tuple(range(seg, 2 * seg))], 'dark', '', lambda c: (x - c[0], .4, z - c[2]))

    def ribbon(self, name, points, width, facing, lift=.006, mat='paint', tone='seam', pivot=None):
        """A flush strip along points already on the surface; facing(point) is the surface direction there."""
        verts, n = [], len(points)
        for i, p in enumerate(points):
            d = Vector(points[min(n - 1, i + 1)]) - Vector(points[max(0, i - 1)])
            up = Vector(facing(p)).normalized()
            across = d.cross(up).normalized() * width / 2
            q = Vector(p) + up * lift
            verts += [tuple(q - across), tuple(q + across)]
        faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n - 1)]
        return self.mesh(name, verts, faces, mat, tone, facing, pivot)

    def drape(self, host, name, points, look, width=.022, lift=.006, mat='paint', tone='seam', every=.35, pivot=None):
        """Lay a panel line on host meshes: points are shot along `look` (author frame) onto the first surface hit."""
        path = []
        for a, b in zip(points, points[1:]):
            n = max(1, round((Vector(b) - Vector(a)).length / every))
            path += [tuple(Vector(a) + (Vector(b) - Vector(a)) * j / n) for j in range(n)]
        hits = self.shoot(host, path + [points[-1]], look)
        if len(hits) > 1:
            normals = {p: n for p, n in hits}
            self.ribbon(name, [p for p, _ in hits], width, lambda q: normals.get(q) or min(hits, key=lambda h: (Vector(h[0]) - Vector(q)).length)[1], lift, mat, tone, pivot)

    def shoot(self, host, points, look):
        """Points thrown along look onto the named meshes: [(surface point, outward normal)] in the author frame."""
        trees = [BVHTree.FromPolygons([v.co for v in o.data.vertices], [p.vertices for p in o.data.polygons]) for o in self.objects if o.name.startswith(host)]
        assert trees, 'No mesh named ' + host
        d = Vector((look[0], -look[1], look[2])).normalized()
        out = []
        for p in points:
            start = self.to_blender(p) - d * 12
            best = None
            for t in trees:
                hit, normal, _, dist = t.ray_cast(start, d)
                if hit and (best is None or dist < best[2]):
                    best = (hit, normal if normal.dot(d) < 0 else -normal, dist)
            if best:
                out.append((self.to_author(best[0]), (best[1].x, -best[1].y, best[1].z)))
        return out

    def decal(self, name, host, centre, look, up, shapes, lift=.009, pivot=None, step=.004):
        """Flat marking shapes [(colour, [(right, up) metres, ...])] thrown onto a host surface."""
        look, up = Vector(look).normalized(), Vector(up).normalized()
        right = up.cross(look)   # the author frame is left-handed
        n = -look
        placed, bulge = [], 0.0
        for colour, outline in shapes:
            pts = [Vector(centre) + right * a + up * b for a, b in outline]
            middles = [(p + q) / 2 for p, q in zip(pts, pts[1:] + pts[:1])]
            hits = [Vector(p) for p, _ in self.shoot(host, [tuple(p) for p in pts + middles], look)]
            if len(hits) != 2 * len(pts):
                raise AssertionError(f'{self.key}: marking {name} misses {host}')
            at = hits[:len(pts)]
            # Flat shapes would sink into a skin that swells between their corners: raise the whole marking by the most it does.
            bulge = max(bulge, *((m - (p + q) / 2).dot(n) for m, p, q in zip(hits[len(pts):], at, at[1:] + at[:1])))
            placed.append((colour, at))
        level, last = -1, None   # each new colour lies one step higher; strokes of one colour share a level
        for i, (colour, at) in enumerate(placed):
            level, last = level + (colour != last), colour
            verts = [tuple(p + n * (lift + bulge + step * level)) for p in at]
            self.mesh(f'{name} {i}', verts, [tuple(range(len(verts)))], 'mark', colour, lambda c: tuple(n), pivot)

    def tip_missile(self, word, x, y, z):
        """A short-range missile outline on a wingtip rail, nose at y."""
        row = lambda d, r: sec(y + d, r, z - r, z + r, x=x)
        self.loft('Tip missile ' + word, [row(0, .01), row(.08, .045), row(.22, .0635), row(2.84, .0635)], 'gear', 'white', steps=1, seg=12)
        for y0, y1, y2, r in ((.47, .65, .77, .20), (2.27, 2.52, 2.82, .32)):
            for ux, uz in ((.707, .707), (.707, -.707), (-.707, .707), (-.707, -.707)):
                self.slab('Tip missile fin ' + word, [(x + ux * .05, y + y0, z + uz * .05), (x + ux * r, y + y1, z + uz * r), (x + ux * r, y + y2, z + uz * r), (x + ux * .05, y + y2, z + uz * .05)],
                          .012, 'gear', 'white', normal=(uz, 0, -ux))

    # -------------------------------------------------------------------------------------- moving parts

    def pivot(self, name, drive, at, axis, travel, down=False, on=None):
        """An empty at a hinge. axis in the author frame; `down=True` picks the sign that drops the part behind the hinge;
        on names the pivot that carries this one (flaps on a swing wing)."""
        a = Vector(axis).normalized()
        # Author frame (right, aft, up) to glTF (right, up, aft): a handed swap, so turns change sign.
        g = Vector((a.x, a.z, a.y))
        if down:
            # A point just behind the hinge must move down (glTF -y): d = g x (0, 0, 1).
            if travel * g.cross(Vector((0, 0, 1))).y > 0:
                travel = -travel
        node = bpy.data.objects.new(name, None)
        node.location = self.to_blender(at)
        node['fox3_drive'], node['fox3_axis'], node['fox3_travel'] = drive, [round(v, 5) for v in g], round(travel, 5)
        node['on'] = on or ''
        self.collection.objects.link(node)
        self.pivots[name] = node

    def gear_leg(self, word, foot, top, wheel, width, fold, twin=False, drag=None, door=None, fork=0.0, stays=False):
        """A leg with wheel(s) and a door, standing on the ground line. foot: wheel centre; top: hinge on the airframe.
        fold: glTF x or z axis turn that stows it, e.g. ('x', 95) swings a nose leg forward. stays: the stowed wheel is
        still seen (half out of its pod), so the app must not hide the leg."""
        name = 'gear.' + word
        axis = {'x': (1, 0, 0), 'z': (0, 1, 0)}[fold[0]]
        self.pivot(name, 'gear', top, axis, radians(fold[1]))
        if stays:
            self.pivots[name]['fox3_stays'] = 1
        side = 0 if abs(foot[0]) < .05 else math.copysign(1, foot[0])
        axle_top = (foot[0] + fork * side, foot[1], foot[2] + wheel * 1.25)
        self.tube(name + ' strut', [top, tuple(Vector(top).lerp(Vector(axle_top), .55))], .075, 'gear', 'strut', 10, name)
        self.tube(name + ' piston', [tuple(Vector(top).lerp(Vector(axle_top), .5)), axle_top], .045, 'gear', 'chrome', 8, name)
        self.tube(name + ' fork', [axle_top, foot], .05, 'gear', 'strut', 8, name)
        if drag:
            self.tube(name + ' drag brace', [drag, tuple(Vector(top).lerp(Vector(axle_top), .5))], .038, 'gear', 'strut', 6, name)
        for dx in ((-.17, .17) if twin else (0,)):
            c = (foot[0] + dx, foot[1], foot[2])
            seg, verts, faces = 18, [], []
            for off, r in ((-.5, .55), (-.5, .82), (-.36, 1), (.36, 1), (.5, .82), (.5, .55)):
                verts += [(c[0] + off * width, c[1] + r * wheel * cos(2 * pi * j / seg), c[2] + r * wheel * sin(2 * pi * j / seg)) for j in range(seg)]
            faces = [(i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j) for i in range(5) for j in range(seg)]
            self.mesh(name + ' tyre', verts, faces, 'gear', 'tyre', lambda q, c=c: ((q[0] - c[0]) * 4, q[1] - c[1], q[2] - c[2]), name)
            for s in (-1, 1):
                rim = [(c[0] + s * width * .44, c[1] + .56 * wheel * cos(2 * pi * j / 12), c[2] + .56 * wheel * sin(2 * pi * j / 12)) for j in range(12)]
                self.mesh(name + ' rim', rim, [tuple(range(12))], 'gear', 'strut', lambda q, s=s: (s, 0, 0), name)
        if door:
            self.slab(name + ' door', door, .03, 'gear', 'door', name, normal=(1, 0, .15 * side))

    # -------------------------------------------------------------------------------------- paint and export

    def paint(self):
        """Colour = scheme tone x contact shade, one value per vertex and side: where a skin meets an end face each keeps its
        own, so the closing faces inside a wing joint cast no dark band on the skin. Works on the paint, metal and gear meshes."""
        solid = [o for o in self.objects if o.data.materials[0] is not self.mats['glass'] and not o['pivot']]
        still = lambda o: not o['pivot'] or o['pivot'].startswith('wing.swing')
        verts, polys = [], []
        if self.ground:
            # Vehicles stand on something: the ground shades their undersides and wheels.
            verts, polys = [Vector((x, y, self.rise - .01)) for x, y in ((-40, -40), (40, -40), (40, 40), (-40, 40))], [(0, 1, 2, 3)]
        for o in solid:
            base = len(verts)
            verts += [v.co.copy() for v in o.data.vertices]
            polys += [tuple(base + i for i in p.vertices) for p in o.data.polygons]
        tree = BVHTree.FromPolygons(verts, polys)
        rays = []
        for i in range(26):   # an even spread over the half sphere
            z = (i + .5) / 26
            a = i * 2.399963
            rays.append((math.sqrt(1 - z * z) * cos(a), math.sqrt(1 - z * z) * sin(a), z))
        for o in self.objects:
            mat = o.data.materials[0]
            if mat in (self.mats['glass'], self.mats['dark']):
                continue
            mesh = o.data
            sides, corner = [], [0] * len(mesh.loops)   # (vertex, normal) and which one each face corner uses
            around = [[] for _ in mesh.vertices]
            for f in mesh.polygons:
                for l in f.loop_indices:
                    around[mesh.loops[l].vertex_index].append((l, f))
            for i, faces in enumerate(around):
                groups = []
                for l, f in sorted(faces, key=lambda e: -e[1].area):
                    home = next((g for g in groups if g[0].normalized().dot(f.normal) > .5), None)
                    if not home:
                        home = [Vector(), []]
                        groups.append(home)
                    home[0] += f.normal * f.area
                    home[1].append(l)
                for n, loops in groups:
                    for l in loops:
                        corner[l] = len(sides)
                    sides.append((i, n.normalized() if n.length > 1e-12 else mesh.vertices[i].normal))
            shade = []
            for i, n in sides:
                u = n.orthogonal().normalized()
                w = n.cross(u)
                lit, inside = 0.0, 0
                for x, y, z in rays:
                    d = u * x + w * y + n * z
                    hit, normal, _, dist = tree.ray_cast(mesh.vertices[i].co + n * .012, d, 2.4)
                    if hit is None:
                        lit += 1
                    elif normal.dot(d) > 0:
                        inside += 1
                    else:
                        lit += min(1, dist / 2.4) ** .6
                shade.append(None if inside > 9 else lit / len(rays))
            # Points buried in another shell take the shade of the skin next to them, so no dark fringe creeps out of a joint.
            seen = [k for k, s in enumerate(shade) if s is not None]
            if seen:
                near = KDTree(len(seen))
                for k in seen:
                    near.insert(mesh.vertices[sides[k][0]].co, k)
                near.balance()
                shade = [s if s is not None else shade[near.find(mesh.vertices[sides[k][0]].co)[1]] for k, s in enumerate(shade)]
            colours = []
            for (i, n), s in zip(sides, shade):
                tone = self.tone(o['tone'], self.to_author(mesh.vertices[i].co), n, i)
                k = 1 if not still(o) or mat is self.mats['mark'] else .52 + .48 * (s if s is not None else 1)
                colours.append((*(min(1, max(0, c * k)) for c in tone), 1))
            layer = mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
            for l, k in enumerate(corner):
                layer.data[l].color = colours[k]
            mesh.color_attributes.active_color = layer

    def tone(self, kind, p, n, i):
        if not isinstance(kind, str):
            return tuple(kind)
        fixed = {'frame': .80, 'seam': .55, 'slot': .22, 'lip': .92, 'strut': .92, 'chrome': .70, 'door': .95, 'helmet': 1.0, 'white': .62}
        if kind == 'tyre':
            return (.035, .035, .037)
        if kind == 'suit':
            return (.12, .14, .10)
        if kind == 'petal':
            return (1, 1, 1) if i % 2 else (.58, .56, .55)
        if kind == 'burnt':
            return (.7, .62, .55)
        if kind in fixed:
            base = self.tones('skin', p, (n.x, -n.y, n.z)) if kind in ('frame', 'seam', 'lip', 'slot') else (1, 1, 1)
            return tuple(c * fixed[kind] for c in base)
        return self.tones(kind, p, (n.x, -n.y, n.z))

    def finish(self, out, script):
        """Paint, fit to the app's length and span, check the budget, export, write the review manifest."""
        out.mkdir(parents=True, exist_ok=True)
        fixed = [o for o in self.objects if not o['pivot'] or o['pivot'].startswith('wing.swing')]
        points = [v.co for o in fixed for v in o.data.vertices]
        low = [min(p[k] for p in points) for k in range(3)]
        high = [max(p[k] for p in points) for k in range(3)]
        sx, sy = self.span / (high[0] - low[0]), self.length / (high[1] - low[1])
        assert .97 < sx < 1.03 and .97 < sy < 1.03, f'{self.key}: drawn {high[0]-low[0]:.2f} x {high[1]-low[1]:.2f} m, wanted {self.span} x {self.length}'
        cy = (high[1] + low[1]) / 2
        self.paint()
        drop = low[2] if self.ground else 0
        move = lambda p: Vector((p.x * sx, (p.y - cy) * sy, p.z - drop))
        for o in self.objects:
            home = self.pivots[o['pivot']].location.copy() if o['pivot'] else None
            for v in o.data.vertices:
                v.co = move(v.co) - (move(home) if home else Vector())
            if home:
                o.parent = self.pivots[o['pivot']]
        for node in self.pivots.values():
            node.location = move(node.location)
        home = {name: node.location.copy() for name, node in self.pivots.items()}
        for name, node in self.pivots.items():
            if node['on']:
                node.parent, node.location = self.pivots[node['on']], home[name] - home[node['on']]
        root = bpy.data.objects.new(self.name + ' exterior root', None)
        self.collection.objects.link(root)
        root['scope'] = 'Original approximate exterior art for a game tutorial; no engineering or performance model.'
        for o in [*self.objects, *self.pivots.values()]:
            if not o.parent:
                o.parent = root
        triangles = 0
        for o in self.objects:
            o.data.calc_loop_triangles()
            triangles += len(o.data.loop_triangles)
        assert triangles <= TRIANGLE_BUDGET, f'{self.key}: {triangles} triangles, over the budget'
        for o in bpy.context.scene.objects:
            for key in ('tone', 'pivot', 'on'):
                if key in o:
                    del o[key]
        bpy.ops.object.select_all(action='SELECT')
        bpy.context.view_layer.objects.active = self.objects[0]
        path = out / 'model.glb'
        bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True, export_cameras=False,
                                  export_lights=False, export_extras=True, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=False)
        bpy.ops.wm.save_as_mainfile(filepath=str(out / 'model.blend'))
        size = [(high[0] - low[0]) * sx, (high[1] - low[1]) * sy, high[2] - low[2]]
        (out / 'manifest.json').write_text(json.dumps({
            'id': self.key, 'name': self.name, 'status': 'review', 'length_m': self.length, 'span_m': self.span,
            'dimensions_measured_m': {'span_x': size[0], 'length_z': size[1], 'height_y': size[2]},
            'axis': {'gltf': 'nose -Z, up +Y, right +X', 'units': 'metres', 'origin': 'centred lateral and longitudinal bounds'},
            'references': self.references, 'caveats': self.caveats,
            'geometry_provenance': 'Original scripted meshes; no downloaded meshes or external textures.', **({'category': 'ground'} if self.ground else {}),
            **({'part_names': self.labels} if self.labels else {}),
            'generator': script, 'blender_version': bpy.app.version_string,
            'stats': {'objects': len(self.objects), 'triangles': triangles, 'glb_bytes': path.stat().st_size}}, indent=2) + '\n')
        print('JET_COMPLETE', self.key, 'span/length/height', [round(v, 2) for v in size], 'triangles', triangles, flush=True)


# ------------------------------------------------------------------------------------------ paint schemes and marks

def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def mix(a, b, k):
    return tuple(x + (y - x) * k for x, y in zip(a, b))


def blobs(p, seed, size):
    """Smooth wandering value around 0 for sprayed camouflage edges: same place, same value on every build."""
    x, y, z = (v / size for v in p)
    return (sin(1.7 * x + 1.1 * y + seed) + sin(1.3 * y - 1.9 * x + 2.1 * z + seed * 2.3) + sin(2.3 * y + .7 * x - 1.4 * z + seed * .7)) / 3


def star(r, inner=.382, turn=0.0):
    return [((r if k % 2 == 0 else r * inner) * sin(pi * k / 5 + turn), (r if k % 2 == 0 else r * inner) * cos(pi * k / 5 + turn)) for k in range(10)]


def disc(r, n=20):
    return [(r * sin(2 * pi * k / n), r * cos(2 * pi * k / n)) for k in range(n)]


def bar(a0, b0, a1, b1):
    return [(a0, b0), (a1, b0), (a1, b1), (a0, b1)]


def insignia(r, dark=(.17, .19, .21), light=(.42, .45, .48)):
    """Low-visibility star and bar, r = disc radius in metres."""
    return [(dark, bar(-1.9 * r, -.36 * r, 1.9 * r, .36 * r)), (dark, disc(r, 18)), (light, star(r * .94))]


def FX(h, colour=(.15, .17, .19)):
    """The fictional tail code FX, h = letter height in metres."""
    a, b = h / 2, h * .18
    strokes = [bar(-.72 * h, -a, -.72 * h + b, a), bar(-.72 * h + b, a - b, -.12 * h, a), bar(-.72 * h + b, -.02 * h, -.22 * h, b - .02 * h)]
    strokes += [[(.08 * h, a), (.08 * h + b * 1.2, a), (.72 * h, -a), (.72 * h - b * 1.2, -a)], [(.72 * h - b * 1.2, a), (.72 * h, a), (.08 * h + b * 1.2, -a), (.08 * h, -a)]]
    return [(colour, s) for s in strokes]


def digits(text, h, colour):
    """Block numerals, h = height in metres, centred on the point."""
    w, b = h * .56, h * .17
    segments = {'a': bar(0, h - b, w, h), 'b': bar(w - b, h / 2, w, h), 'c': bar(w - b, 0, w, h / 2), 'd': bar(0, 0, w, b),
                'e': bar(0, 0, b, h / 2), 'f': bar(0, h / 2, b, h), 'g': bar(0, h / 2 - b / 2, w, h / 2 + b / 2)}
    use = {'0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg'}
    step, x0 = w + b * 1.1, -(len(text) * (w + b * 1.1) - b * 1.1) / 2
    return [(colour, [(x + x0 + i * step, y - h / 2) for x, y in segments[k]]) for i, d in enumerate(text) for k in use[d]]


def outlined(shapes, edge, colour):
    """Block shapes (bars, digits) with a border of another colour round every stroke."""
    grow = lambda s: [(a + (edge if a == max(q[0] for q in s) else -edge), b + (edge if b == max(q[1] for q in s) else -edge)) for a, b in s]
    return [(colour, grow(s)) for _, s in shapes] + shapes


def output_folder(ids):
    """--out DIRECTORY [--only ID ...], as every generator here takes them."""
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = Path(args[args.index('--out') + 1]).resolve()
    only = args[args.index('--only') + 1:] if '--only' in args else list(ids)
    assert only and set(only) <= set(ids), f'This generator makes {ids}'
    return out, only
