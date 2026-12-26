"""Shared helpers for missiles, bombs, rockets and pods: turned bodies with painted bands, fins that thin out to an edge,
lattice fins, hangers, long fairings and small stencils, with the paint baked into vertex colours.

Author frame: x = right, y = metres aft of the nose tip, z = up. Export: glTF nose -Z, up +Y, metres.
Outside shapes and paint only, read off public photographs and overall sizes: closed shells with nothing inside.
"""
import json
import math
import sys
from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

sys.path.insert(0, str(Path(__file__).resolve().parent / 'aircraft'))
from jetkit import blobs, mix, output_folder, smooth  # noqa: E402,F401

TRIANGLE_BUDGET = 1800
# Fin directions, degrees clockwise from the top seen from behind. X is how most of these hang on a jet.
X, PLUS = (45, 135, 225, 315), (0, 90, 180, 270)
BLACK, DARK_GREY, BROWN, YELLOW, RED = (.016, .016, .018), (.05, .055, .06), (.10, .042, .020), (.60, .36, .015), (.36, .022, .014)
COMMON = 'Outside shape and paint are artist approximations from public photographs and published overall sizes; nothing inside, no engineering data.'
STILL = 'One static shape with the fins open: no folding, launch or damage state. Markings are generic, not a real round.'


def ogive(length, radius, tip=0.0, n=7, y=0.0, full=1.0):
    """Rows for a nose that swells from a tip radius into the body without a corner; full below 1 makes it plumper."""
    k = (radius ** 2 + length ** 2) / (2 * radius)
    curve = lambda d: max(0, (math.sqrt(k * k - (length - d) ** 2) - k + radius) / radius) ** full
    ds = [length * (i / n) ** 1.45 for i in range(n + 1)]
    return [(y + d, tip + (radius - tip) * curve(d)) for d in ds]


def dome(depth, radius, n=4, y=0.0, start=.12):
    """Rows for a rounded front: depth along the axis, radius at its rim."""
    angles = [pi / 2 * (start + (1 - start) * i / n) for i in range(n + 1)]
    return [(y + depth * (1 - cos(a)) - depth * (1 - cos(angles[0])), radius * sin(a)) for a in angles]


class Weapon:
    """One store under construction. Methods add shells; finish() paints, checks and exports it."""

    def __init__(self, key, name, length, paint, references, caveats=(), gloss=.48):
        self.key, self.name, self.length = key, name, length
        self.references, self.caveats = list(references), [*caveats, COMMON, STILL]
        self.parts, self.rows, self.mats, self.base, self.labels = [], [], {}, {}, []
        bpy.ops.wm.read_factory_settings(use_empty=True)
        # Names decide what the app may tint (src/render/assets.ts): window, dark and stencil parts keep their own colour.
        self.material('paint', name + ' paint', paint, .04, gloss)
        self.material('metal', 'bare metal', (.40, .39, .37), .62, .40)
        self.material('mark', 'stencil paint', (.90, .90, .88), 0, .55)
        self.material('glass', 'window glass', (.030, .036, .042), .30, .08)
        self.material('dark', 'dark end', (.014, .014, .015), 0, .85)

    def material(self, tag, name, colour, metal, rough):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        m.use_backface_culling = True
        shader = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        shader.inputs['Base Color'].default_value = (*colour, 1)
        shader.inputs['Metallic'].default_value = metal
        shader.inputs['Roughness'].default_value = rough
        self.mats[tag], self.base[tag] = m, colour

    # -------------------------------------------------------------------------------------------- shells

    def shell(self, name, verts, faces, mat='paint', colours=None, mats=None, outward=None, label=False):
        """One closed shell, or an open strip with outward(point) -> direction. colours / mats: one per face (None = plain).
        A colour lighter than the store's own paint moves to the stencil material, whose base is nearly white."""
        flip = 0.0
        for f in faces:
            a = Vector(verts[f[0]])
            for i in range(1, len(f) - 1):
                b, c = Vector(verts[f[i]]), Vector(verts[f[i + 1]])
                n = (b - a).cross(c - a)
                flip += n.dot(Vector(outward((a + b + c) / 3))) if outward else n.dot(a - Vector(verts[0]))
        # The author frame is left-handed, Blender's is not, so an outward face keeps its order when the sum is negative.
        if flip > 0:
            faces = [tuple(reversed(f)) for f in faces]
        groups = {}
        for i, f in enumerate(faces):
            f = tuple(p for k, p in enumerate(f) if verts[p] != verts[f[k - 1]])
            if len(f) < 3:
                continue
            tag, colour = (mats[i] if mats and mats[i] else mat), colours[i] if colours else None
            if colour and any(c > b for c, b in zip(colour, self.base[tag])):
                tag = 'mark'
            tone = tuple(c / b for c, b in zip(colour, self.base[tag])) if colour else (1, 1, 1)
            groups.setdefault(tag, []).append((f, tone))
        for tag, items in groups.items():
            used = sorted({p for f, _ in items for p in f})
            at = {p: k for k, p in enumerate(used)}
            data = bpy.data.meshes.new(name)
            data.from_pydata([(verts[p][0], self.length / 2 - verts[p][1], verts[p][2]) for p in used], [], [tuple(at[p] for p in f) for f, _ in items])
            data.update()
            data.materials.append(self.mats[tag])
            data.polygons.foreach_set('use_smooth', [True] * len(items))
            ob = bpy.data.objects.new(name, data)
            bpy.context.scene.collection.objects.link(ob)
            self.parts.append((ob, tag, [t for _, t in items]))
        if label:
            self.labels.append(name)

    def turn(self, name, rows, seg=24, centre=(0, 0), bands=(), end=None, mat='paint', colour_all=None, label=False):
        """A turned body: rows (y, radius) from front to back, closed at both ends. bands: (y0, y1, colour, material) painted
        exactly between two stations. end=(radius, depth) sinks a dark round recess into the back."""
        rows = [tuple(r) for r in rows]
        edges = {y for b in bands for y in b[:2]}
        for y in sorted(edges):
            for i, (a, b) in enumerate(zip(rows, rows[1:])):
                if a[0] + 5e-4 < y < b[0] - 5e-4:
                    rows.insert(i + 1, (y, a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0])))
                    break
        zone = lambda y: next(((b[2], b[3] if len(b) > 3 else None) for b in reversed(bands) if b[0] - 6e-4 <= y <= b[1] + 6e-4), (colour_all, None))
        look = [zone((a[0] + b[0]) / 2) for a, b in zip(rows, rows[1:])]
        first, last = zone(rows[0][0]), (None, 'dark')
        if end:
            y = rows[-1][0]
            rows += [(y, end[0]), (y - end[1], end[0] * .86)]
            look += [(None, 'metal'), (None, 'dark')]
        x, z = centre
        verts = [(x + r * sin(2 * pi * (j + .5) / seg), y, z + r * cos(2 * pi * (j + .5) / seg)) for y, r in rows for j in range(seg)]
        faces, colours, mats = [tuple(range(seg))], [first[0]], [first[1]]
        for i, (c, m) in enumerate(look):
            faces += [(i * seg + j, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg) for j in range(seg)]
            colours += [c] * seg
            mats += [m] * seg
        faces.append(tuple(reversed(range((len(rows) - 1) * seg, len(rows) * seg))))
        self.shell(name, verts, faces, mat, colours + [last[0]], mats + [last[1]], label=label)

    def ring(self, name, y0, y1, outer, inner, seg=24, mat='paint', colour=None, lip=0.0):
        """An open band round the axis (ring tails, tube rims): four sides, nothing across the middle. lip rounds its front."""
        rows = [(y0, inner), (y0 + lip, outer), (y1, outer), (y1, inner)]
        verts = [(r * sin(2 * pi * (j + .5) / seg), y, r * cos(2 * pi * (j + .5) / seg)) for y, r in rows for j in range(seg)]
        faces = [(i * seg + j, (i + 1) % 4 * seg + j, (i + 1) % 4 * seg + (j + 1) % seg, i * seg + (j + 1) % seg) for i in range(4) for j in range(seg)]
        self.shell(name, verts, faces, mat, [colour] * len(faces))

    def body(self, rows, seg=24, bands=(), joints=(), end=(.62, .05), name='Body'):
        """The main body on the axis; other parts sit on it through radius(y). joints: section lines, painted as thin dark rings."""
        self.rows, self.seg = rows, seg
        lines = [(y - .0035, y + .0035, tuple(c * .34 for c in self.base['paint'])) for y in joints]
        back = rows[-1][1]
        self.turn(name, rows, seg, bands=[*bands, *lines], end=(back * end[0], end[1]) if end else None)

    def radius(self, y):
        for a, b in zip(self.rows, self.rows[1:]):
            if a[0] <= y <= b[0] and b[0] > a[0]:
                return a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0])
        return self.rows[-1][1]

    def skin(self, y, angle):
        """Distance from the axis to the flat facet of the body at this station and direction."""
        facet = 360 / self.seg
        off = (angle + facet / 2) % facet - facet / 2
        return self.radius(y) * cos(pi / self.seg) / cos(math.radians(off))

    @staticmethod
    def frame(angle):
        """Unit vectors (outward, sideways) for a direction in degrees clockwise from the top."""
        a = math.radians(angle)
        return (sin(a), cos(a)), (cos(a), -sin(a))

    def fins(self, name, outline, angles=X, thick=.007, tip=.42, bevel=(.24, .34), colour=None, mat='paint', most=.07, axis=(0, 0), label=False):
        """The same fin at each angle. outline: (distance from the axis, leading y, trailing y) from root to tip; the root sits
        inside the body. The section is a flat plate whose long bevels meet in sharp edges, thinner toward the tip."""
        r0, r1 = outline[0][0], outline[-1][0]
        for angle in angles:
            (ox, oz), (sx, sz) = self.frame(angle)
            verts = []
            for r, lead, trail in outline:
                half = thick / 2 * (1 + (tip - 1) * (r - r0) / (r1 - r0))
                chord = trail - lead
                f, b = min(bevel[0] * chord, most), min(bevel[1] * chord, most)
                for y, h in ((lead, 0), (lead + f, half), (trail - b, half), (trail, 0), (trail - b, -half), (lead + f, -half)):
                    verts.append((axis[0] + ox * r + sx * h, y, axis[1] + oz * r + sz * h))
            m = len(outline)
            faces = [tuple(range(6)), tuple(range(6 * m - 6, 6 * m))[::-1]]
            faces += [(i * 6 + j, (i + 1) * 6 + j, (i + 1) * 6 + (j + 1) % 6, i * 6 + (j + 1) % 6) for i in range(m - 1) for j in range(6)]
            self.shell(name, verts, faces, mat, [colour] * len(faces), label=label)

    def bar(self, name, y0, y1, r0, r1, side, half, angle, mat='paint', colour=None, slope=0.0, back=None, wide=None, ends=''):
        """A block standing on the body: along y0..y1, from r0 to r1 above the axis, side = its offset across, half = its half
        width. slope pulls the top in at the front, back at the rear, wide sets another half width at the top. ends names
        the pairs of faces that are buried in a neighbour and left out: 'r' bottom and top, 'side' both flanks."""
        (ox, oz), (sx, sz) = self.frame(angle)
        back = slope if back is None else back
        verts = [(ox * r + sx * (side + s * w), y, oz * r + sz * (side + s * w))
                 for r, w, a, b in ((r0, half, y0, y1), (r1, half if wide is None else wide, y0 + slope, y1 - back))
                 for s, y in ((-1, a), (1, a), (1, b), (-1, b))]
        faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        faces = [f for i, f in enumerate(faces) if not (ends == 'r' and i < 2 or ends == 'side' and i in (3, 5))]
        self.shell(name, verts, faces, mat, [colour] * len(faces))

    def hanger(self, y, length=.09, height=.022, half=.016, angle=0, mat='metal', colour=None):
        """A rail shoe or lug: a low bevelled block seated in the skin."""
        r = self.radius(y)
        self.bar('Hanger', y - length / 2, y + length / 2, r * .97, r + height, 0, half, angle, mat, colour, slope=min(height * .8, length * .3), wide=half * .72)

    def eye(self, y, angle=0, wide=.045, tall=.045, bar=.012, mat='metal', colour=None):
        """A suspension lug: a small upright loop on the back of a bomb."""
        r = self.radius(y)
        for s in (-1, 1):
            self.bar('Lug', y + s * wide / 2 - bar / 2, y + s * wide / 2 + bar / 2, r * .96, r + tall, 0, bar * .6, angle, mat, colour, ends='')
        self.bar('Lug', y - wide / 2 - bar / 2, y + wide / 2 + bar / 2, r + tall - bar, r + tall, 0, bar * .6, angle, mat, colour, slope=bar * .5)

    def fairing(self, name, y0, y1, angle, half, height, mat='paint', colour=None, ramp=.06, back=None, seat=.93):
        """A long rounded cover along the skin (cable cover, spine): five-sided section, ramped at both ends."""
        (ox, oz), (sx, sz) = self.frame(angle)
        back = ramp if back is None else back
        verts, n = [], 6
        for y, k in ((y0, .05), (y0 + ramp, 1), (y1 - back, 1), (y1, .05)):
            r = self.radius(y)
            low = math.sqrt(max(0, r * r - half * half)) * seat
            top = r + height * k
            for s, h in ((-1, 0), (-.94, .55), (-.55, 1), (.55, 1), (.94, .55), (1, 0)):
                d = low + (top - low) * h
                verts.append((ox * d + sx * half * s, y, oz * d + sz * half * s))
        faces = [tuple(range(n)), tuple(range(3 * n, 4 * n))[::-1]]
        faces += [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(3) for j in range(n)]
        self.shell(name, verts, faces, mat, [colour] * len(faces))

    def patch(self, name, y0, y1, a0, a1, colour, lift=.0012, mat='mark'):
        """A piece of paint or a small window lying on the skin between two stations and two angles."""
        a0, a1 = min(a0, a1), max(a0, a1)
        facet = 360 / self.seg
        # Corners fall on the edges between the facets of the body, so the paint never dips below the skin.
        inner = [facet * (k + .5) for k in range(math.floor(a0 / facet) - 1, math.ceil(a1 / facet) + 1)]
        angles = [a0, *(a for a in inner if a0 + .5 < a < a1 - .5), a1]
        verts, n = [], len(angles) - 1
        for a in angles:
            (ox, oz), _ = self.frame(a)
            for y in (y0, y1):
                r = self.skin(y, a) + lift
                verts.append((ox * r, y, oz * r))
        faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)]
        self.shell(name, verts, faces, mat, [colour] * n, outward=lambda p: (p[0], 0, p[2]))

    def oval(self, name, y, long, angle, wide, colour, lift=.002, mat='mark'):
        """A dark or coloured oval on the skin: long = half its length in metres, wide = half its width in degrees."""
        half = 180 / self.seg
        inner = [half * k for k in range(math.ceil((angle - wide) / half), math.floor((angle + wide) / half) + 1)]
        angles = sorted({angle - wide * .94, angle + wide * .94, *(a for a in inner if abs(a - angle) < wide * .9)})
        cuts = [r[0] for r in self.rows if y - long < r[0] < y + long]
        verts, faces = [], []
        for a in angles:
            reach = long * math.sqrt(1 - ((a - angle) / wide) ** 2)
            (ox, oz), _ = self.frame(a)
            for at in (y - reach, *(min(max(c, y - reach), y + reach) for c in cuts), y + reach):
                r = self.skin(at, a) + lift
                verts.append((ox * r, at, oz * r))
        n = len(cuts) + 2
        faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(angles) - 1) for j in range(n - 1)]
        self.shell(name, verts, faces, mat, [colour] * len(faces), outward=lambda p: (p[0], 0, p[2]))

    def stencil(self, y, angles=(90, 270), rows=((.16,), (.10, .05), (.07, .03, .05)), tall=.010, colour=BLACK, gap=.55, big=1.7):
        """Lines of small dashes that read as stencilled lettering from a few metres: the first row is the large one."""
        for angle in angles:
            r = self.radius(y)
            step = math.degrees(tall / r)
            a = angle + (len(rows) * step * (1 + gap)) / 2 * (1 if angle < 180 else -1) * -1
            for i, row in enumerate(rows):
                h = step * (big if i == 0 else 1)
                s = 1 if angle < 180 else -1
                x = y
                # Large lettering is cut into characters; the small print stays in strokes.
                wide = tall * big * .55
                for w in row:
                    if i == 0 and tall >= .013:
                        for k in range(max(1, round(w / wide / 1.45))):
                            self.patch('Stencil', x, x + wide, a, a + s * h, colour)
                            x += wide * 1.45
                        continue
                    self.patch('Stencil', x, x + w, a, a + s * h, colour)
                    x += w + tall * .8
                a += s * h * (1 + gap)

    def lattice(self, name, y, deep, r0, r1, half, angles=X, rungs=5, rails=1, wall=.005, colour=None, mat='metal'):
        """An open grid fin seen in photographs of the R-77: a frame standing across the flow, r0..r1 out and 2 x half wide."""
        for angle in angles:
            self.bar(name + ' arm', y - .035, y + deep + .02, self.radius(y) * .9, r0 + .012, 0, .030, angle, mat, colour, wide=.045)
            for s in (-1, 1):
                self.bar(name + ' side', y, y + deep, r0, r1, s * half, wall / 2, angle, mat, colour)
            for i in range(rails):
                self.bar(name + ' rail', y + .003, y + deep - .003, r0, r1, half * (2 * (i + 1) / (rails + 1) - 1), wall / 2.6, angle, mat, colour, ends='r')
            for i in range(rungs + 1):
                r = r0 + (r1 - r0) * i / rungs
                thin = wall / (2 if i in (0, rungs) else 2.6)
                inset = 0 if i in (0, rungs) else .003
                self.bar(name + ' rung', y + inset + .0005, y + deep - inset - .0005, r - thin, r + thin, 0, half, angle, mat, colour, ends='side')

    # -------------------------------------------------------------------------------------------- paint and export

    def tone(self, p, tag):
        """Quiet wear: a little uneven, dustier along the bottom, stained by heat just ahead of the tail."""
        k = 1 + .035 * blobs(p, 3.7, .42) + .025 * blobs(p, 8.1, .13)
        k *= 1 - .07 * smooth(.02, -.12, p[2]) if tag != 'mark' else 1
        return k * (1 - .16 * smooth(self.length - .16, self.length, p[1]))

    def finish(self, out, script):
        out.mkdir(parents=True, exist_ok=True)
        points = [v.co for ob, _, _ in self.parts for v in ob.data.vertices]
        low = [min(p[k] for p in points) for k in range(3)]
        high = [max(p[k] for p in points) for k in range(3)]
        assert abs(high[1] - low[1] - self.length) < .004 * self.length, f'{self.key}: drawn {high[1] - low[1]:.3f} m long, wanted {self.length}'
        shift = (high[1] + low[1]) / 2
        self.shade(max(high[0] - low[0], high[2] - low[2]))
        triangles = 0
        for ob, *_ in self.parts:
            for v in ob.data.vertices:
                v.co.y -= shift
            triangles += sum(len(p.vertices) - 2 for p in ob.data.polygons)
        assert triangles <= TRIANGLE_BUDGET, f'{self.key}: {triangles} triangles, over the budget'
        bpy.ops.object.select_all(action='SELECT')
        bpy.context.view_layer.objects.active = self.parts[0][0]
        path = out / 'model.glb'
        bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_yup=True, export_cameras=False,
                                  export_lights=False, export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=False)
        size = [round(high[k] - low[k], 3) for k in (0, 1, 2)]
        (out / 'manifest.json').write_text(json.dumps({
            'id': self.key, 'name': self.name, 'length_m': self.length,
            'dimensions_measured_m': {'width_x': size[0], 'length_z': size[1], 'height_y': size[2]},
            'axis': {'gltf': 'nose -Z, up +Y, right +X', 'units': 'metres', 'origin': 'middle of the length, on the body axis'},
            'references': self.references, 'caveats': self.caveats,
            'geometry_provenance': 'Original scripted meshes; no downloaded meshes or external textures.',
            'generator': script, 'blender_version': bpy.app.version_string,
            **({'part_names': self.labels} if self.labels else {}),
            'stats': {'triangles': triangles, 'glb_bytes': path.stat().st_size}}, indent=2) + '\n')
        print('STORE_COMPLETE', self.key, 'width/length/height', size, 'triangles', triangles, flush=True)

    def shade(self, width):
        """Paint per face corner, so bands stay crisp without extra rings: tone x wear x contact shade."""
        verts, polys = [], []
        for ob, _, _ in self.parts:
            base = len(verts)
            verts += [v.co.copy() for v in ob.data.vertices]
            polys += [tuple(base + i for i in p.vertices) for p in ob.data.polygons]
        tree = BVHTree.FromPolygons(verts, polys)
        rays = []
        for i in range(22):   # an even spread over the half sphere
            z = (i + .5) / 22
            a = i * 2.399963
            rays.append((math.sqrt(1 - z * z) * cos(a), math.sqrt(1 - z * z) * sin(a), z))
        reach = width * .55
        seen, tones = KDTree(len(verts)), []
        for k, (ob, tag, _) in enumerate(self.parts):
            row = []
            for v in ob.data.vertices:
                n = v.normal
                u = n.orthogonal().normalized()
                w = n.cross(u)
                lit, inside = 0.0, 0
                for x, y, z in rays:
                    d = u * x + w * y + n * z
                    hit, normal, _, dist = tree.ray_cast(v.co + n * .0025, d, reach)
                    if hit is None:
                        lit += 1
                    elif normal.dot(d) > 0:
                        inside += 1
                    else:
                        lit += min(1, dist / reach) ** .6
                row.append(None if inside > 7 else lit / len(rays))
                if row[-1] is not None:
                    seen.insert(v.co, len(tones))
                    tones.append(row[-1])
            self.parts[k] = (*self.parts[k], row)
        seen.balance()
        for ob, tag, colours, shades in self.parts:
            data = ob.data
            layer = data.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
            for poly, colour in zip(data.polygons, colours):
                for i in poly.loop_indices:
                    v = data.vertices[data.loops[i].vertex_index]
                    # A corner buried in another shell takes the shade of the skin next to it.
                    s = shades[v.index]
                    s = tones[seen.find(v.co)[1]] if s is None else s
                    k = self.tone((v.co.x, self.length / 2 - v.co.y, v.co.z), tag) * (.58 + .42 * s)
                    layer.data[i].color = (*(min(1, max(0, c * k)) for c in colour), 1)
            data.color_attributes.active_color = layer
