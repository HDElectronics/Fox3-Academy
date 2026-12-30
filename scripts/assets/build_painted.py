#!/usr/bin/env python3
"""Builds the painted exteriors: shape in Blender, paint in Python, files into src/assets/models.
  python3 scripts/assets/build_painted.py --work DIR --only f16c [tank ...] [--size 2048] [--preview] [--step shape|paint] [--out DIR]
  python3 scripts/assets/build_painted.py --manifest        rewrites src/assets/models/manifest.json from the files and painted/notes/ID.json

painted/GROUP/NAME.py starts with IDS = [...] and runs as  blender -b --python NAME.py -- ID WORK/ID [preview]
painted/GROUP/NAME_paint.py runs as                        python3 NAME_paint.py ID WORK/ID OUT SIZE
Needs numpy, scipy, Pillow and OpenCV for the paint. BLENDER names the program (default: blender).
RUN prefixes Python paint commands. Blender may have its own job limiter."""
import argparse, hashlib, json, os, re, shlex, subprocess, sys
from pathlib import Path
here = Path(__file__).resolve().parent; root = here.parents[1]; models = root / 'src/assets/models'
BUDGET = {'aircraft': 2600, 'ground': 1600, 'missile': 240, 'store': 240}      # KB of one model, all full-size files together
SIZE = {'aircraft': 3072, 'ground': 2048, 'missile': 1024, 'store': 1024}

def generators():
    out = {}
    for f in sorted((here / 'painted').glob('*/*.py')):
        m = re.search(r'^IDS = (\[.*?\])', f.read_text(), re.M | re.S)
        if m and not f.stem.endswith('_paint'):
            for i in json.loads(m.group(1).replace("'", '"')): assert i not in out, f'{i} is made twice'; out[i] = f
    return out

def manifest(out, only):
    path = out / 'manifest.json'
    # Match prepare_models.py: replace in place and append new ids in catalogue order.
    rows = {r['id']: r for r in json.loads(path.read_text())} if path.exists() else {}
    made = generators()
    for c in json.loads((here / 'catalog.json').read_text()):
        i = c['id']
        note = here / f'painted/notes/{i}.json'
        if (only and i not in only) or not note.exists():
            continue
        n = json.loads(note.read_text())
        f = out / f'{i}.glb'
        files = [f] + [out / f'{i}-{k}.webp' for k in ('color', 'height', 'orm')]
        rows[i] = {
            'id': i, 'category': c['category'], 'name': c['name'],
            'source_sha256': hashlib.sha256(made[i].read_bytes()).hexdigest(),
            'sha256': hashlib.sha256(f.read_bytes()).hexdigest(),
            'bytes': sum(q.stat().st_size for q in files),
            'references': n['references'], 'source_caveats': n['caveats'],
            'authorship': 'Original Fox3 scripted exterior art; no third-party meshes or textures. Distributed under the repository MIT license.'
        }
    path.write_text(json.dumps(list(rows.values()), indent=2) + '\n')
    print(len(rows), 'rows')

p = argparse.ArgumentParser(); p.add_argument('--work', type=Path); p.add_argument('--only', nargs='*'); p.add_argument('--size', type=int); p.add_argument('--preview', action='store_true'); p.add_argument('--step', choices=['shape', 'paint']); p.add_argument('--out', type=Path, default=models); p.add_argument('--manifest', action='store_true'); a = p.parse_args()
if a.manifest: manifest(a.out, a.only); sys.exit()
if not a.work: p.error('--work is required for shape and paint')
made = generators(); kinds = {c['id']: c['category'] for c in json.loads((here / 'catalog.json').read_text())}; run = shlex.split(os.environ.get('RUN', '')); env = {**os.environ, 'PYTHONPATH': str(here / 'kit'), 'OPENBLAS_NUM_THREADS': '1', 'OMP_NUM_THREADS': '2'}
for i in a.only or made:
    assert i in made, f'No generator lists {i}. Known: {sorted(made)}'
    f, work = made[i], a.work.resolve() / i; work.mkdir(parents=True, exist_ok=True); size = a.size or SIZE[kinds[i]]
    if a.step != 'paint': subprocess.run([os.environ.get('BLENDER', 'blender'), '--factory-startup', '-b', '-t', '2', '--python-exit-code', '1', '--python', str(f), '--', i, str(work), *(['preview'] if a.preview else [])], check=True, env=env)
    if a.step != 'shape':
        a.out.mkdir(parents=True, exist_ok=True); subprocess.run([*run, sys.executable, str(f.with_name(f.stem + '_paint.py')), i, str(work), str(a.out.resolve()), str(size)], check=True, env=env)
        kb = sum((a.out / n).stat().st_size for n in (f'{i}.glb', f'{i}-color.webp', f'{i}-height.webp', f'{i}-orm.webp')) / 1000; print(i, f'{kb:.0f} KB of {BUDGET[kinds[i]]}', '' if kb <= BUDGET[kinds[i]] else 'OVER BUDGET', flush=True)
