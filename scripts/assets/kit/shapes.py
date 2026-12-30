"""Shapes of the painted exteriors, built in Blender: smooth lofts, wings, tubes and boxes that carry their own flat charts
(in metres), packed into one texture. Leaves DIR/mesh.npz (geometry, charts, part names, contact shade) for paint.py.

Author frame: x = right, y = metres aft of the nose, z = up. Out: glTF nose -Z, up +Y, metres.
Exterior art for a game tutorial, read off public photographs and published sizes. Nothing here is engineering data.

Moving parts: `m.pivot('gear.nose', 'gear', at, axis, travel)` makes a hinge, and every part added while `m.on = 'gear.nose'`
hangs on it. The names, drives and signs are those src/render/jetRig.ts reads. Gear is drawn down; flaps, speedbrakes and
hook are drawn closed; a swing wing is drawn spread.
Materials (`mat=`): 'skin' and any word of your own share the one painted texture; 'glass' is drawn as tinted, mirroring glass;
'hot' is the inside of an exhaust, which glows with the burner.
"""
import json
import math
from math import cos, pi, sin
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def lerp(a, b, t): return a + (b - a) * t


def monotone(xs, ys, x):
    """Cubic through the points that never bulges past them (Fritsch-Carlson). ys: (n, ...)."""
    xs, ys = np.asarray(xs, float), np.asarray(ys, float)
    h = np.diff(xs); d = np.diff(ys, axis=0) / h.reshape(-1, *[1] * (ys.ndim - 1))
    m = np.zeros_like(ys); m[0], m[-1] = d[0], d[-1]
    if len(xs) > 2:
        w1 = (2 * h[1:] + h[:-1]).reshape(-1, *[1] * (ys.ndim - 1)); w2 = (h[1:] + 2 * h[:-1]).reshape(-1, *[1] * (ys.ndim - 1))
        with np.errstate(divide='ignore', invalid='ignore'):
            k = (w1 + w2) / (w1 / d[:-1] + w2 / d[1:])
        m[1:-1] = np.where(d[:-1] * d[1:] > 0, k, 0)
    i = np.clip(np.searchsorted(xs, x, 'right') - 1, 0, len(xs) - 2); x = np.asarray(x, float)
    s = lambda v: v.reshape(-1, *[1] * (ys.ndim - 1))
    t = s((x - xs[i]) / h[i]); hh = s(h[i])
    return (2 * t ** 3 - 3 * t ** 2 + 1) * ys[i] + (t ** 3 - 2 * t ** 2 + t) * hh * m[i] + (-2 * t ** 3 + 3 * t ** 2) * ys[i + 1] + (t ** 3 - t ** 2) * hh * m[i + 1]


def ellipse(y, w, zb, zt, zm=None, up=1.0, dn=1.0, n=9):
    """Half section as n knots from the top centre round to the bottom centre. up / dn < 1: boxier."""
    zm = (zb + zt) / 2 if zm is None else zm
    out = []
    for k in range(n):
        a = pi / 2 - pi * k / (n - 1); p = up if a >= 0 else dn
        s, c = math.copysign(abs(sin(a)) ** p, sin(a)), abs(cos(a)) ** p
        out.append((w * c, zm + ((zt - zm) if a >= 0 else (zm - zb)) * s))
    return y, out


class Model:
    def __init__(self, key, length):
        self.key, self.length = key, length
        self.parts = []            # (name, material, verts author frame, faces, uv per corner, smooth angle)
        self.solids = set(); self.share = None; self.on = None; self.pivots = {}   # parts added while this is set to one word share one place in the texture
        bpy.ops.wm.read_factory_settings(use_empty=True)

    def add(self, name, verts, faces, uvs, mat='skin', angle=38.0, solid=True, flip=None):
        """uvs: one (u, v) in metres per face corner. solid: closed enough to hide what lies inside it."""
        if self.share is not None: self.slot = getattr(self, 'slot', 0) + 1
        self.parts.append(dict(slot=getattr(self, 'slot', 0), name=name, mat=mat, v=[tuple(map(float, p)) for p in verts], f=[tuple(f) for f in faces], uv=uvs, angle=angle, solid=solid, flip=flip, share=self.share, on=self.on))

    def pivot(self, name, drive, at, axis, travel, down=False, on=None, stays=False):
        """A hinge at `at` (author frame) turning about `axis` by `travel` radians. down=True picks the sign that drops what lies
        behind the hinge (flaps). on: the hinge that carries this one. stays: a stowed wheel still seen half out of its pod."""
        a = Vector(axis).normalized(); g = Vector((a.x, a.z, a.y))      # right, aft, up to glTF right, up, aft
        if down and travel * g.cross(Vector((0, 0, 1))).y > 0: travel = -travel
        self.pivots[name] = dict(drive=drive, at=[float(v) for v in at], axis=[round(v, 5) for v in g], travel=round(float(travel), 5), on=on, stays=bool(stays))

    # ------------------------------------------------------------------ grids

    def grid(self, name, rows, closed, mat='skin', angle=38.0, solid=True, seam=0, outside=None, caps=(None, None), mirror_uv=False):
        """Skin over rows of points. closed: rings (first point not repeated). Chart: arc length round the row, metres along."""
        P = np.array(rows, float); R, C = P.shape[:2]
        ring = np.concatenate([P, P[:, :1]], 1) if closed else P
        along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ring.mean(1), axis=0), axis=1))])
        # Metres along each column, so slanted ends keep their texel size.
        col = np.concatenate([np.zeros((1, ring.shape[1])), np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=2), 0)])
        v = np.where(col[-1:] > 1e-6, col, along[:, None])
        arc = np.concatenate([np.zeros((R, 1)), np.cumsum(np.linalg.norm(np.diff(ring, axis=1), axis=2), 1)], 1); mid = arc[:, -1:] / 2
        U = arc - mid; n = ring.shape[1] - 1
        # Average the row width a little toward the widest one, so a pointed nose does not pinch its texels away.
        U = U * np.maximum(1, .12 * mid.max() / np.maximum(mid, 1e-6))
        idx = lambda i, j: i * C + (j % C if closed else j)
        faces, uv = [], []
        for i in range(R - 1):
            for j in range(n):
                faces.append((idx(i, j), idx(i, j + 1), idx(i + 1, j + 1), idx(i + 1, j)))
                uv.append([(U[i, j], v[i, j]), (U[i, j + 1], v[i, j + 1]), (U[i + 1, j + 1], v[i + 1, j + 1]), (U[i + 1, j], v[i + 1, j])])
        if outside in ('axis', 'inward'):                 # away from (or toward) the middle of the nearest ring
            mid_ = P.mean(1); way = -1 if outside == 'inward' else 1
            if not closed: mid_ = (P.min(1) + P.max(1)) / 2
            def outside(p, mid_=mid_, way=way): q = mid_[np.argmin(np.abs(mid_[:, 1] - p[1]))]; return (way * (p[0] - q[0]), 0, way * (p[2] - q[2]))
        verts = [tuple(p) for r in P for p in r]
        self.add(name, verts, faces, uv, mat, angle, solid, outside)
        for which, row in ((0, P[0]), (1, P[-1])):
            if caps[which]: self.cap(name + (' front' if which == 0 else ' back'), row, caps[which], (0, -1, 0) if which == 0 else (0, 1, 0))

    def cap(self, name, ring, mat='skin', out=(0, 1, 0)):
        ring = [tuple(map(float, p)) for p in ring]; c = np.mean(ring, 0); n = Vector(out).normalized()
        a = n.orthogonal().normalized(); b = n.cross(a); flat = [((Vector(p) - Vector(c)).dot(a), (Vector(p) - Vector(c)).dot(b)) for p in ring]
        self.add(name, ring + [tuple(c)], [(i, (i + 1) % len(ring), len(ring)) for i in range(len(ring))],
                 [[flat[i], flat[(i + 1) % len(ring)], (0, 0)] for i in range(len(ring))], mat, 20, True, lambda p, o=out: o)

    def body(self, name, stations, around=6, step=.12, sharp=None, mat='skin', caps=(None, None), angle=38.0, at=None):
        """Loft through half sections [(y, [(x, z), ...])], every section with the same number of knots, mirrored about x = 0.
        sharp: {knot: [(y, 0..1), ...]} how much of a corner the skin makes at that knot along the body."""
        ys = [s[0] for s in stations]; K = np.array([s[1] for s in stations], float); m = K.shape[1]
        rows_y = []
        for a, b in zip(ys, ys[1:]):
            n = max(1, round((b - a) / step)); rows_y += [a + (b - a) * i / n for i in range(n)]
        rows_y.append(ys[-1]); rows_y = np.array(at if at is not None else rows_y)
        knots = monotone(ys, K, rows_y); rows = []
        for y, k in zip(rows_y, knots):
            half = []
            for i in range(m - 1):
                p0, p1 = k[i], k[i + 1]
                def tangent(j):
                    if j == 0: return np.array([k[1][0] - k[0][0], 0.0]) * 1.0
                    if j == m - 1: return np.array([k[m - 1][0] - k[m - 2][0], 0.0]) * 1.0
                    return (k[j + 1] - k[j - 1]) / 2
                L = np.linalg.norm(p1 - p0)
                def fit(t): n = np.linalg.norm(t); return t * (min(n, 1.15 * L) / n) if n > 1e-9 else t
                w0, w1 = (float(np.interp(y, *zip(*sharp[j]))) if sharp and j in sharp else 0.0 for j in (i, i + 1))
                t0 = lerp(fit(tangent(i)), p1 - p0, w0); t1 = lerp(fit(tangent(i + 1)), p1 - p0, w1)
                for s in range(around):
                    t = s / around
                    half.append((2 * t ** 3 - 3 * t ** 2 + 1) * p0 + (t ** 3 - 2 * t ** 2 + t) * t0 + (-2 * t ** 3 + 3 * t ** 2) * p1 + (t ** 3 - t ** 2) * t1)
            half.append(k[-1])
            half = [(max(0.0, float(p[0])), float(p[1])) for p in half]
            # Chart seam under the belly: start at the bottom centre, over the top, back to the bottom.
            ring = [(-x, y, z) for x, z in reversed(half)] + [(x, y, z) for x, z in half[1:]]
            rows.append(ring)
        self.grid(name, rows, False, mat, angle, True, caps=caps, outside='axis')
        return rows

    def tube(self, name, rows, seg=24, mat='skin', caps=(None, None), angle=38.0, x=0.0, z=0.0, squash_=1.0, solid=True, inward=False, turn=0.0):
        """Body of revolution along y: rows (y, radius) round the axis (x, z)."""
        ring = lambda y, r: [(x + r * cos(2 * pi * j / seg - pi / 2 + turn), y, z + r * squash_ * sin(2 * pi * j / seg - pi / 2 + turn)) for j in range(seg)]
        self.grid(name, [ring(y, r) for y, r in rows], True, mat, angle, solid, caps=caps, outside='inward' if inward else 'axis')

    def rod(self, name, a, b, r0, r1=None, seg=10, mat='skin', caps=True):
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); r1 = r0 if r1 is None else r1
        ring = lambda c, r: [tuple(c + (u * cos(2 * pi * j / seg) + w * sin(2 * pi * j / seg)) * r) for j in range(seg)]
        R = [ring(a, r0), ring(b, r1)]; self.grid(name, R, True, mat, 40, True, outside='centre')
        if caps: self.cap(name + ' end a', R[0], mat, tuple(-d)); self.cap(name + ' end b', R[1], mat, tuple(d))

    def foil(self, name, stations, side=1, upright=False, mat='skin', gap=.22, profile=None, cut=None, tilt=0.0, close=True):
        """Lifting surface: stations (span, leading y, trailing y, z, half thickness at the thickest). Two charts, upper and lower.
        cut=(u0, u1): only that share of the chord (for separate flaps)."""
        prof = profile or [(0, 0), (.004, .16), (.012, .29), (.03, .45), (.07, .66), (.14, .86), (.25, .98), (.38, 1), (.52, .92), (.66, .74), (.79, .50), (.90, .26), (1, .045)]
        if cut:
            f = lambda u: float(np.interp(u, [p[0] for p in prof], [p[1] for p in prof]))
            us = [cut[0]] + [p[0] for p in prof if cut[0] + .004 < p[0] < cut[1] - .004] + [cut[1]]; prof = [(u, f(u)) for u in us]
        rows = []
        for a, b in zip(stations, stations[1:]):
            n = max(1, round(abs(b[0] - a[0]) / gap)); rows += [tuple(lerp(p, q, i / n) for p, q in zip(a, b)) for i in range(n)]
        rows.append(stations[-1])
        def pt(r, u, t):
            s, lead, trail, base, half = r; y = lead + (trail - lead) * u
            return (side * (base + half * t), y, s) if upright else (side * s, y, base + half * t)
        for way, word in ((1, 'upper'), (-1, 'lower')):
            verts = [pt(r, u, way * t) for r in rows for u, t in prof]; n = len(prof)
            faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(rows) - 1) for j in range(n - 1)]
            flat = [(r[0], r[1] + (r[2] - r[1]) * u) for r in rows for u, _ in prof]
            out = ((side * way, 0, 0) if upright else (0, 0, way))
            self.add(f'{name} {word}', verts, faces, [[flat[k] for k in f] for f in faces], mat, 40, False, lambda p, o=out: o)
        if close:
            for r, o in ((rows[0], -1), (rows[-1], 1)):
                ring = [pt(r, u, t) for u, t in prof] + [pt(r, u, -t) for u, t in reversed(prof[1:])]
                self.strip(name + ' end', ring, mat, (0, 0, o) if upright else (side * o, 0, 0))
            back = [[pt(r, prof[-1][0], prof[-1][1]), pt(r, prof[-1][0], -prof[-1][1])] for r in rows]
            self.grid(name + ' edge', back, False, mat, 30, False, outside=lambda p: (0, 1, 0))
            if cut and cut[0] > 0:
                front = [[pt(r, prof[0][0], prof[0][1]), pt(r, prof[0][0], -prof[0][1])] for r in rows]
                self.grid(name + ' face', front, False, mat, 30, False, outside=lambda p: (0, -1, 0))

    def strip(self, name, ring, mat, out):
        """A flat closing face given by its outline."""
        ring = [tuple(map(float, p)) for p in ring]; n = Vector(out).normalized(); a = Vector((0, 1, 0)) if abs(n.y) < .9 else Vector((1, 0, 0)); b = n.cross(a)
        flat = [(Vector(p).dot(a), Vector(p).dot(b)) for p in ring]
        self.add(name, ring, [tuple(range(len(ring)))], [flat], mat, 20, False, lambda p, o=out: o)

    def plate(self, name, outline, thick, normal, mat='skin', bevel=0.0, solid=True):
        """Flat plate: outline in space, thickness along normal, optional chamfered rim."""
        n = Vector(normal).normalized(); c = sum((Vector(p) for p in outline), Vector()) / len(outline)
        rim = lambda k, h: [tuple(c + (Vector(p) - c) * k + n * h) for p in outline]
        far = max((Vector(p) - c).length for p in outline); k = 1 - bevel / far if bevel else 1
        loops = [rim(k, thick / 2)] + ([rim(1, thick / 2 - bevel), rim(1, -thick / 2 + bevel)] if bevel else []) + [rim(k, -thick / 2)]
        self.strip(name + ' top', loops[0], mat, tuple(n)); self.strip(name + ' under', loops[-1], mat, tuple(-n))
        self.grid(name + ' rim', loops, True, mat, 25, solid, outside='centre')

    def box(self, name, centre, size, mat='skin', bevel=0.0, rot=None):
        """Box with chamfered edges: one chart round its longest axis and two ends. size (x, y, z); rot: a 3 x 3 matrix."""
        h = np.array(size, float) / 2; c = np.array(centre, float); M = np.array(rot, float) if rot is not None else np.eye(3); b = min(bevel, *(h * .9)) if bevel else 0
        ax = int(np.argmax(h)); u, w = (ax + 1) % 3, (ax + 2) % 3
        def ring(t, inset):
            pts = []
            for su, sw in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
                hu, hw = h[u] - inset, h[w] - inset
                for q in (((hu, hw - (b - inset if b else 0)), (hu - (b - inset if b else 0), hw)) if su * sw > 0 else ((hu - (b - inset if b else 0), hw), (hu, hw - (b - inset if b else 0)))) if b and inset < b else (((hu, hw),) if not b else ((hu, hw), (hu, hw))):
                    p = np.zeros(3); p[ax] = t; p[u] = su * q[0]; p[w] = sw * q[1]; pts.append(tuple(M @ p + c))
            return pts
        rows = [ring(-h[ax] + b, 0), ring(h[ax] - b, 0)]
        if b: rows = [ring(-h[ax], b)] + rows + [ring(h[ax], b)]
        self.grid(name, rows, True, mat, 30, False, outside='centre')
        for s, r in ((-1, rows[0]), (1, rows[-1])):
            o = np.zeros(3); o[ax] = s
            self.strip(name + ' end', r if not b else [p for i, p in enumerate(r) if i % 2 == 0], mat, tuple(M @ o))
        self.parts[-3]['solid'] = True

    # ------------------------------------------------------------------ out

    def finish(self, out, texels=4096, margin=.0025, ao=2048, ao_dist=1.2, ground=False, cull=True, hide=(), far=2500):
        """Orient, drop buried faces, pack the charts, trace the contact shade, save. hide: names never dropped as buried.
        far: triangles of the one-piece copy the app draws when the model is small on screen (0: none)."""
        out = Path(out); out.mkdir(parents=True, exist_ok=True); L = self.length
        to = lambda p: Vector((p[0], p[1] - L / 2, p[2]))      # Blender scene: x right, y aft, z up (a mirrored frame, winding fixed below)
        meshes, trees, spot, across = [], {}, {}, 0.0
        for part in self.parts:
            q = np.array([p for f in part['uv'] for p in f]); lo, hi = q.min(0), q.max(0)
            key = id(part) if part['share'] is None else (part['share'], part['slot'])
            if key not in spot: spot[key] = across - lo[0]; across += hi[0] - lo[0] + .05
            d = spot[key]; part['uv'] = [[(a + d, b_ - lo[1]) for a, b_ in f] for f in part['uv']]
        for k, part in enumerate(self.parts):
            bm = bmesh.new(); uvl = bm.loops.layers.uv.new('chart'); vs = [bm.verts.new(to(p)) for p in part['v']]
            for f, uv in zip(part['f'], part['uv']):
                keep = [i for i in range(len(f)) if (vs[f[i]].co - vs[f[i - 1]].co).length > 1e-6]
                if len(keep) < 3 or len({f[i] for i in keep}) < 3: continue
                try: face = bm.faces.new([vs[f[i]] for i in keep])
                except ValueError: continue
                for l, i in zip(face.loops, keep): l[uvl].uv = uv[i]
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.normal_update()
            how = part['flip']; pts = np.array([v.co for v in bm.verts])
            lo, hi = pts.min(0), pts.max(0)
            ys = np.round(pts[:, 1], 3); centre = pts.mean(0)
            order = np.argsort(pts[:, 1]); py, pp = pts[order, 1], pts[order]
            def axis(y):
                a, b = np.searchsorted(py, y - .12), np.searchsorted(py, y + .12); s = pp[a:max(b, a + 1)]; return (s.min(0) + s.max(0)) / 2
            # Every skin is wound one way throughout, so its faces vote and turn together: folds like an intake lip stay whole.
            vote = 0.0
            for f in bm.faces:
                c = np.array(f.calc_center_median())
                if callable(how): d = np.array(how((c[0], c[1] + L / 2, c[2])), float)
                elif how == 'centre' or how is None: d = c - centre
                else: q = axis(c[1]); d = np.array([c[0] - q[0], 0, c[2] - q[2]]) * (-1 if how == 'inward' else 1)
                n_ = np.linalg.norm(d); vote += f.normal.dot(Vector(d / n_)) * f.calc_area() if n_ > 1e-9 else 0
            if vote < 0:
                for f in bm.faces: f.normal_flip()
            me = bpy.data.meshes.new('GEO-' + part['name']); bm.to_mesh(me); bm.free(); me.set_sharp_from_angle(angle=math.radians(part['angle']))
            meshes.append(me)
            if part['solid'] and not part['on']: trees[k] = BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices for p in me.polygons])
        # Faces buried in another closed body cost texture and draw nothing.
        if cull:
            gone = 0
            boxes = {k: np.array([v.co[:] for v in meshes[k].vertices]) for k in trees}
            boxes = {k: (v.min(0), v.max(0)) for k, v in boxes.items()}
            for k, me in enumerate(meshes):
                if self.parts[k]['name'] in hide or self.parts[k]['share'] or self.parts[k]['on']: continue
                dead = []
                v = np.array([v.co[:] for v in me.vertices]); low, high = v.min(0), v.max(0)
                possible = [j for j, (a,b) in boxes.items() if (a < high).all() and (b > low).all()]
                for p in me.polygons:
                    pts = [me.vertices[i].co for i in p.vertices] + [p.center]
                    for j in possible:
                        t = trees[j]
                        if j == k or self.parts[j]['mat'] == 'glass': continue
                        ok = True
                        for q in pts:
                            hit, n, _, dist = t.find_nearest(q)
                            if hit is None or (q - hit).dot(n) > -.006: ok = False; break
                        if ok and all(self.crossings(t, pts[-1], d) % 2 for d in (Vector((.31, .17, .93)), Vector((-.71, .43, -.55)))): dead.append(p.index); break
                if dead:
                    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.faces[i] for i in dead], context='FACES'); bm.to_mesh(me); bm.free(); gone += len(dead)
            print('buried faces removed', gone, flush=True)
        obs = []
        for k, me in enumerate(meshes):
            if not len(me.polygons): continue
            a = me.attributes.new('part', 'INT', 'FACE'); a.data.foreach_set('value', [k] * len(me.polygons))
            o = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(o); obs.append(o)
        for o in obs: o.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); ob = bpy.context.object; ob.name = self.key; me = ob.data
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
        area0 = self.uv_area(ob)
        bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, rotate_method='CARDINAL', scale=True, merge_overlap=True, margin_method='FRACTION', margin=margin, shape_method='AABB')
        bpy.ops.object.mode_set(mode='OBJECT')
        scale = math.sqrt(area0 / self.uv_area(ob)); print(self.key, 'metres across the texture', round(scale, 3), 'texel mm', round(scale / texels * 1000, 2), 'filled', round(self.uv_area(ob), 3), flush=True)
        # Contact shade, traced on the graphics card.
        img = bpy.data.images.new('ao', ao, ao, float_buffer=True, is_data=True); m = bpy.data.materials.new('bake'); m.use_nodes = True; tn = m.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = img; m.node_tree.nodes.active = tn
        me.materials.clear(); me.materials.append(m); me.polygons.foreach_set('material_index', [0] * len(me.polygons))
        # Glass throws no contact shade; lowered gear must not shade the belly of a jet that flies with it up. Both step aside.
        sc = bpy.context.scene; sc.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
        for d in pr.devices: d.use = d.type == 'OPTIX'
        sc.cycles.device = 'GPU' if any(d.use for d in pr.devices) else 'CPU'; sc.cycles.samples = 32; w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = ao_dist
        if ground: bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0)); bpy.context.object.select_set(False); ob.select_set(True); bpy.context.view_layer.objects.active = ob
        gl = np.zeros(len(me.polygons), int); me.attributes['part'].data.foreach_get('value', gl)
        glass = {k for k, p in enumerate(self.parts) if p['mat'] == 'glass'}; geared = {k for k, p in enumerate(self.parts) if p['on'] and self.pivots[p['on']]['drive'] in ('gear', 'hook')}
        def bake(away):
            hid = {i for f in np.nonzero(np.isin(gl, list(away)))[0] for i in me.polygons[f].vertices}; save = {i: me.vertices[i].co.copy() for i in hid}
            for i in hid: me.vertices[i].co.z += 500
            bpy.ops.object.bake(type='AO', margin=6, use_clear=True)
            for i, c in save.items(): me.vertices[i].co = c
            result = np.empty(ao*ao*4, np.float32)
            img.pixels.foreach_get(result)
            return result.reshape(ao, ao, 4)[::-1, :, 0].copy()
        shade = bake(glass | geared); shade_gear = bake(glass) if geared else shade
        me.calc_loop_triangles(); T = len(me.loop_triangles); tri = np.zeros(T * 3, int); me.loop_triangles.foreach_get('loops', tri)
        lv = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', lv); co = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        nr = np.zeros(len(me.loops) * 3); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
        uv = np.zeros(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        pid = np.zeros(len(me.polygons), int); me.attributes['part'].data.foreach_get('value', pid); tp = np.zeros(T, int); me.loop_triangles.foreach_get('polygon_index', tp)
        A = co[lv[tri]] + [0, L / 2, 0]
        extra = self.far_copy(ob, far, geared) if far else {}
        np.savez(out / 'mesh.npz', pos=A.astype('f4'), nor=nr[tri].astype('f4'), uv=uv[tri].astype('f4'), part=pid[tp].astype('i4'), names=np.array([p['name'] for p in self.parts]), mats=np.array([p['mat'] for p in self.parts]),
                 on=np.array([p['on'] or '' for p in self.parts]), pivots=json.dumps(self.pivots), ao=shade.astype('f4'), ao_gear=shade_gear.astype('f4'), scale=scale, length=L, **extra)
        print(self.key, 'triangles', T, 'bounds', A.min(0).round(2), A.max(0).round(2), 'hinges', list(self.pivots), flush=True)

    def far_copy(self, ob, target, drop):
        """The whole model as one light mesh with the same charts: gear and small fittings gone, the rest thinned."""
        bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.duplicate(); o = bpy.context.object; me = o.data
        bm = bmesh.new(); bm.from_mesh(me); lay = bm.faces.layers.int.get('part'); size = {}
        for f in bm.faces: k = f[lay]; size[k] = size.get(k, 0) + f.calc_area()
        whole = sum(size.values()); small = {k for k, a in size.items() if a < whole * .0004}
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[lay] in drop or f[lay] in small or self.parts[f[lay]]['mat'] in ('pit',)], context='FACES'); bm.to_mesh(me); bm.free()
        me.calc_loop_triangles(); n = len(me.loop_triangles)
        if n > target: mod = o.modifiers.new('thin', 'DECIMATE'); mod.ratio = target / n; mod.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='thin')
        me = o.data; me.calc_loop_triangles(); T = len(me.loop_triangles); tri = np.zeros(T * 3, int); me.loop_triangles.foreach_get('loops', tri); lv = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', lv)
        co = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); nr = np.zeros(len(me.loops) * 3); me.corner_normals.foreach_get('vector', nr); uv = np.zeros(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv)
        out = dict(far_pos=(co[lv[tri]] + [0, self.length / 2, 0]).astype('f4'), far_nor=nr.reshape(-1, 3)[tri].astype('f4'), far_uv=uv.reshape(-1, 2)[tri].astype('f4'))
        bpy.data.objects.remove(o); ob.select_set(True); bpy.context.view_layer.objects.active = ob; print(self.key, 'far copy', T, 'triangles', flush=True); return out

    @staticmethod
    def crossings(t, p, d):
        n, q = 0, p
        for _ in range(24):
            hit, _, _, dist = t.ray_cast(q, d)
            if hit is None: return n
            n += 1; q = hit + d * 1e-4
        return n

    @staticmethod
    def uv_area(ob):
        was = ob.mode
        if was != 'OBJECT': bpy.ops.object.mode_set(mode='OBJECT')
        me = ob.data; me.calc_loop_triangles(); uv = np.zeros(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        t = np.zeros(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', t); q = uv[t].reshape(-1, 3, 2); a, b = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
        s = float(np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum() / 2)
        if was != 'OBJECT': bpy.ops.object.mode_set(mode=was)
        return s

    def preview(self, path, views, size=900):
        """Clay pictures of the finished mesh: views = [(azimuth, elevation, distance, (x, y, z) looked at, field)]."""
        sc = bpy.context.scene; ob = bpy.data.objects[self.key]; m = bpy.data.materials.new('clay'); m.use_nodes = True
        b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (.42, .44, .46, 1); b.inputs['Roughness'].default_value = .45
        ob.data.materials.clear(); ob.data.materials.append(m)
        gm = bpy.data.materials.new('dark'); gm.use_nodes = True; next(n for n in gm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (.02, .03, .04, 1); ob.data.materials.append(gm)
        pid = np.zeros(len(ob.data.polygons), int); ob.data.attributes['part'].data.foreach_get('value', pid); dark = [k for k, p in enumerate(self.parts) if p['mat'] in ('glass', 'dark')]
        ob.data.polygons.foreach_set('material_index', np.isin(pid, dark).astype(int).tolist())
        w = sc.world; w.use_nodes = True
        for n in w.node_tree.nodes:
            if n.type == 'BACKGROUND': n.inputs[0].default_value = (.55, .65, .8, 1); n.inputs[1].default_value = .7
        l = bpy.data.lights.new('sun', 'SUN'); l.energy = 3.5; lo = bpy.data.objects.new('sun', l); lo.rotation_euler = (.7, .35, .5); sc.collection.objects.link(lo)
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; sc.cycles.samples = 40; sc.cycles.use_denoising = True
        sc.render.resolution_x, sc.render.resolution_y = size, int(size * .62)
        for i, (az, el, d, at, fov) in enumerate(views):
            a, e = math.radians(az), math.radians(el); t = Vector((at[0], at[1] - self.length / 2, at[2])); cam.location = t + Vector((sin(a) * cos(e), cos(a) * cos(e), sin(e))) * d
            cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.angle = math.radians(fov); cam.data.clip_end = 500
            sc.render.filepath = f'{path}-{i}.png'; bpy.ops.render.render(write_still=True)
