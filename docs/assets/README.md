# Building painted exteriors

Fox3 ships 70 original game illustrations: 12 jets, three tankers, 38 weapons and stores, and 17 ground vehicles or structures.
The editable source is Python, licensed with the repository under [MIT](../../LICENSE). Draw your own exterior. Use public
three-views and photographs for observation only. Never include a downloaded mesh, texture, badge, photograph or drawing.
Keep paint lightly worn, use fictional markings (FX for US jets), and leave side colours to the labels and markers.
The art changes no gameplay data. [A-10/CAS](a10c.md) documents the earlier vertex-colour art.

## Start one model

1. Look up the **file id**, category and existing references in [catalog.json](../../scripts/assets/catalog.json) and
   [manifest.json](../../src/assets/models/manifest.json). Check its consumers and tests before editing. Maverick D/H/L use
   `agm65`, and `apkws` is a carriage pod. Preserve the old pivots and named parts. For an existing model no catalogue or
   registry change is needed. For a new file add the catalogue row, register its id in `assetRegistry.ts` and update coverage.
2. In [painted/](../../scripts/assets/painted) start `GROUP/name.py` and `GROUP/name_paint.py` beside the example of the
   right kind. Use a literal `IDS = ['yourid']` in the shape script only; a family can share a pair if the shape **and** paint
   distinguish its variants. Do not list an id twice. Record references and approximations in `painted/notes/yourid.json`
   (`references: [{url, use}]`, `caveats: [string]`). List only what you actually used. The manifest comes from the script.
3. Draw in **metres**, **x right, y aft from the nose, z up**. Use the same origin for both passes. Pick stations off the public
   views at the major silhouette breaks. Compare side/top/front at equal scale; aim for about 2% of overall size or closer.
   Check span including tip stores, tail height and ground contact separately. Review both ends and the underside.
4. Generate in Blender 5.2 and paint in normal Python 3 (NumPy, SciPy, Pillow, OpenCV, DejaVu Sans Condensed). On the shared
   build host `blender` already runs under `heavy`; `RUN=heavy` wraps only the Python painter. Never wrap the whole command
   again. On an ordinary workstation omit `RUN=heavy` and use `BLENDER=/path/to/blender` if necessary. One model at a time.

```sh
# Example ids: f16c, tank, aim120c. Shape writes .work/art/ID/mesh.npz, reused for every paint pass.
RUN=heavy python3 scripts/assets/build_painted.py --work .work/art --only f16c --step shape
RUN=heavy python3 scripts/assets/build_painted.py --work .work/art --only f16c --step paint --size 1536 --out .work/check
# Final pass into src/assets/models (omit --step to do both)
RUN=heavy python3 scripts/assets/build_painted.py --work .work/art --only f16c --step paint
python3 scripts/assets/build_painted.py --manifest
```

The two scripts receive `ID WORK/ID` after Blender's `--`, then `ID WORK/ID OUT SIZE` for paint. `build_painted.py`
adds `kit/` to Python's path; Blender scripts add `Path(__file__).resolve().parents[2] / 'kit'` themselves. `rebuild_models.py`
uses painted recipes with notes in preference to old `source/` recipes. Keep old source for unmigrated files. Rebuild the
manifest **after** final exports; a coordinator can run it once after collecting several branches. Leave review files out of Git.

## Check the outline before painting

```sh
heavy python3 scripts/assets/check_views.py .work/art/f16c .work/views/f16c
# After preparing independent black-and-white reference masks:
heavy python3 scripts/assets/check_views.py .work/art/f16c .work/views/f16c --refs .work/refs/f16c
```

The first command projects `mesh.npz` onto three grids, one square per 2% of fixed length. Nose left in side view,
nose up in plan, aircraft right on the viewer's left in front view. Add `--gear` for gear and hook down. The output
`*-mask.png` files give the required canvas sizes. For a measured check, draw independent **white silhouettes on black**
from a public three-view, **not** from the model masks. Save them as `side.png`, `top.png`, `front.png` in the references
directory. Use 1000 pixels per nose-to-tail length in all directions; don't stretch the views to fit. Align the nose,
centreline and baseline and match the gear, tip stores, antennas and other projecting parts. Keep references local.

The second command marks outer edges blue (model) and orange (reference), with red wherever the nearest opposite edge
is over one square away. It prints the worst gap in either direction and exits nonzero above 2%. Open all three grids:
alignment errors and thin fittings can dominate. The preview alone cannot establish a match to a drawing.

## Build the shape

[shapes.py](../../scripts/assets/kit/shapes.py) provides `Model(id, length)` and named parts. `body` lofts mirrored half
sections from dorsal to ventral centre; every row needs the same knot count. `tube` takes `(aft,radius)` rings; `rod` joins
arbitrary points. `foil` stations are `(span, leading y, trailing y, base z, half thickness)`; upright fins swap span and
base. `grid` builds custom surfaces. Use `outside='axis'` on aft-running tubes, `'centre'` on closed shapes or a callable
returning the **outward** direction. Cap open ends. Slightly overlap adjacent solids. Front faces only are drawn; inspect
from both sides. Keep bevels below half the plate thickness. End with `m.finish(work, texels=..., ao=..., far=...)`.

- **Aircraft:** follow [f16c.py](../../scripts/assets/painted/jets/f16c.py). Use [flying.py](../../scripts/assets/kit/flying.py)
  `canopy` (aft, width **radius**, arch height, sill z), `cockpit` positioned by helmet centre, `pylon` and `nozzle`.
  Supply each nozzle's returned `(x,y,z,r)` to `save_model(nozzles=...)`. `mat='hot'` is the glowing opening, `glass` the
  transparent shell. Recess the body under the pilot. `running.gear` includes wheels, braces and a four-corner door.
  Gear is authored **down**, every other surface closed. `m.pivot(name, drive, at, axis, travel)` takes an author-frame axis
  and **radians**; travel has glTF sign after swapping up and aft. Set `m.on = name` before adding its parts and reset it
  afterwards. Use `on=parentName` on the pivot for carried flaps. Drives are `gear`, `flaps`, `speedbrake`, `hook`; preserve
  `wing.swing.port/starboard` on the F-14 and `stays=True` on the A-10 main legs. Cut the moving part out of the wing with
  `foil(cut=(u0,u1))`. Align tyres to `-groundClearanceM - lift` in the drawing. Pass `length`, `span`, `lift` from the
  existing model contract; check `JET_DIMENSIONS`, `jets.ts`, `jetAssetRig.test.ts` and tanker tests, as applicable.
  More shared parts: [airframe.py](../../scripts/assets/kit/airframe.py) (forebody with cockpit tub, swept intakes, hinged flaps, carrier gear) with
  [livery.py](../../scripts/assets/kit/livery.py) paint, and [lofts.py](../../scripts/assets/kit/lofts.py) (offset shells, wings with flaps, flight decks) with
  [sprays.py](../../scripts/assets/kit/sprays.py) camouflage. The Western jets use the first pair, the Eastern jets and tankers the second.
- **Vehicles:** follow [tank.py](../../scripts/assets/painted/ground/tank.py). `running.tracks` takes **one** belt's signed x,
  road wheel stations, radius, width, and raised front/rear `(aft, up, radius)` triples. For trucks call `running.wheel` for
  each tyre. Repeated identical parts can share a chart: reset `m.share, m.slot = 'link', 0` for each copy and clear
  `m.share` afterwards. Shared charts repeat paint and contact shade too. Use `ground=True` in **both** passes. Put HARM
  antennas under the existing named `turn` pivots so the visible head follows its beam. The app chars the paint on wrecks.
- **Stores:** follow [amraam.py](../../scripts/assets/painted/weapons/amraam.py). Use short adjacent `tube` charts for sharp
  lettering. `flying.fins` takes `(radius, fore, aft)` rows and a thickness; angles start at +x and go toward +z. Use the
  game's overall dimensions and keep the centreline straight. Preserve any named exterior details the tests check.

`finish` packs the UV charts, bakes contact shade with and without lowered gear, and makes a decimated, single-draw `far`
copy. Detail consumes charts as well as triangles. Use `cull=False` for mostly open surfaces or many small parts. Lower
`around`, `seg`, and span subdivisions first when over budget. Leave enough margin for mipmaps; `.002` at 3072 or `.004`
at 1024 is a starting point. Inspect `setFar(true)` enlarged: decimation can open holes in disconnected
tracks. For these vehicles use `finish(..., far=0)` and [distant.py](../../scripts/assets/kit/distant.py): build a closed
`Distant(c)` silhouette in author coordinates, then pass `proxy.apply()` instead of `c.d` to `save_model` as in tank paint.
Each primitive takes its paint from a named part. Keep the same footprint, barrel, wheels and major roof shapes. Folds and very narrow charts can bleed; check the small copy as well as the full paint.

## Paint and export

1. Start `c = Canvas(work, int(size))` from [paint.py](../../scripts/assets/kit/paint.py). `x,y,z = c.P.T` and
   `nx,ny,nz = c.N.T` describe covered texels in the **drawing** frame. `c.on('Wing', 'Tail')` matches name prefixes;
   `c.on(mat='metal')` selects a material tag. Set `c.col` (sRGB floats, use `hexc`), `c.rough`, `c.metal`, `c.h` (relief
   in metres) and `c.ao` (baked contact shade). `stains.materials(c)` colours the shared parts; call after base colours.
2. Use `frame` for circumferential seams, `seg` for panel lines and rivet rows, `panel` for access doors. Project in
   `(1,2)` for side and `(0,1)` for plan; mask by normal and side to avoid printing through the model. `markings.stencil`,
   `star_bar` and `c.stamp` project original text or masks. Check direction from **both** sides. Add `stains.weather` once for
   streaks, wash and chipped fasteners, supplying a soft `edges` mask where bare metal should show through. For vehicles,
   vary paint by part and add dust near the ground. Avoid white highlights painted into the albedo.
3. Use float32 fields and `c.field(lambda p: fbm(p, ...))` for noise in slices. Keep the default sizes on a 5 GB machine;
   avoid whole-image float64 expressions. `height` is a grey picture, **not** a normal map. Write `heights = c.save(stem)`
   then `save_model(stem+'.glb', c.d, heights, length=...)`. It centres, swaps to glTF axes (+Y up, −Z nose), checks fit,
   and writes KHR_mesh_quantization directly (16-bit position and UV, 8-bit normals). `save_model` calls
   `pack_glb.order_painted` to order the vertices and triangles for delivery. Check the output triangle breakdown and KB.

To bring an existing painted GLB into this order without repainting (including after merging another artist's change):

```sh
python3 scripts/assets/pack_glb.py src/assets/models/su33.glb src/assets/models/fa18c.glb
python3 scripts/assets/build_painted.py --manifest
```

One path also works. Repeating the first command gives identical bytes. The file stays a normal GLB for Blender,
the audits and development. Whole vertices move together, including UV seams and normals; triangle winding, transparent
face order, pivots, names and the far copy are preserved. Both production builds apply the reversible delivery filter
in `vite.config.ts` automatically. Do not check in a second set of compressed files.

| Category | Full KB, decimal | Near triangles | Far triangles | Default colour/height | Small colour base/ORM |
|---|---:|---:|---:|---:|---:|
| Aircraft | 2600 | 48000 | 3000 | 3072 | 768 |
| Ground | 1600 | 34000 | 2400 | 2048 | 512 |
| Missile, bomb, pod or other store | 240 | 3400 | 400 | 1024 | 256 |

Maximum 18 near meshes; store/missile GLB below 80 KiB. Full KB includes `ID.glb` and `ID-{color,height,orm}.webp`.
Keep the two extra `small/ID-{color,orm}.webp` files too. Low and offline share this set without relief. The web build
fetches pictures on demand. Do not duplicate the GLB for Low. Lower `q`, `qh`, `qo` on `Canvas.save` or reduce `--size`
if needed. Ensure stencils survive compression. The runtime and ownership contract is in [render.md](../api/render.md#exterior-assets-assetregistryts-assetsts).

## Rebuild Low paint

`Canvas.save` builds the Low colour map from the **saved** full-size colour, relief and ORM files. After a repaint
or a merge, regenerate just the small colour maps from the repository root without running Blender or writing GLBs:

```sh
heavy python3 scripts/assets/kit/paint.py --only su33 fa18c
```

Pass one file id for a single model. Omit `--only` and the ids for all painted models. Omit `heavy` on an ordinary
workstation. Use the same Python image libraries as the paint pass for byte-identical WebPs.

The dimensions above are for the square base. A strip below it holds high-contrast markings at 3× the base density.
The painter favours groups of short strokes on flat paint over seams, material boundaries and wear. It gives small
store legends more height where there is clear paint on both sides. The shader reads tile numbers from the WebP's
alpha channel, so do not strip alpha, premultiply or resize the result. Check the near and opening views in the app.

## Check before committing

```sh
heavy npx tsc --noEmit -p .
heavy npx vitest run src/render src/app src/pages
heavy npm run check
npx vite --port 5402 --host 127.0.0.1
```

Use your assigned port. Open `/?gfx=high#/models?id=f16c` then `/?gfx=low#/models?id=f16c`, check `&view=side|top|front`,
`&shade=clay|wire` and `&compare=...`. Inspect small and close views in the relevant lessons too: hangar, flight-ops with
gear, a missile in flight, a vehicle in CAS and in the pod view. Check burnt state and replay reset. Look for floating
fittings, mirrored words, lost outlines or colours, shimmer, browser errors and failed WebP requests. Tests load the GLBs
and check dimensions, budgets, pivots and file presence; they cannot check the drawing or judge the paint. Stage only the
reviewed final six files, scripts and note per model, plus the generated manifest when coordinating the collection.
