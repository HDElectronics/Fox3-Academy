# Original exterior asset library

Fox3 ships 70 original Blender-authored exterior models under the repository's [MIT license](../../LICENSE):
12 jets, 3 tankers, 17 air-to-air missiles, 21 other stores/SAM missiles, and 17 ground vehicles or structures.
No third-party meshes, game extractions or image textures are included. Public photographs and drawings
were visual references only; per-model reference links and variant caveats are in
[`manifest.json`](../../src/assets/models/manifest.json).

The models are artist approximations for a game tutorial. Panel lines, markings, small fittings and some
family variants are simplified. They are not engineering models or a claim of exact DCS model parity.
R-60 is available in the library for future loadout
visuals; the current simulation has no R-60 in-flight entity. The Litening pod and APKWS carriage pod are loadout assets; the APKWS in-flight rocket remains procedural.
Maverick D/H/L share one exterior file. See [A-10/CAS exterior art](a10c.md). This integration does not change gameplay data or weapon behavior.

## Preferred source and rebuild

Editable, original source is in [`scripts/assets/source`](../../scripts/assets/source). The Blender Python
generators create editable `.blend` scenes and review GLBs. All twelve jets, the three tankers and all ground units are
built on `source/aircraft/jetkit.py`: outlines read off public three-views (named per model in the manifest), paint and
contact shade baked into vertex colours, markings that are generic on purpose, and hinges for gear, flaps, brakes and
hook. To correct a shape, edit the stations in that model's `create_*.py`, rebuild it, and lay the flat views of the 3D
models page over the drawing. The A-10C and the stores it carries are described in [A-10/CAS exterior art](a10c.md).
Missiles (`source/missiles/create_missiles.py`) and bombs, rockets and pods (`source/stores/create_stores.py`) share
`source/weaponkit.py`: turned bodies with painted bands, fins that thin out to an edge, lattice fins, hangers, covers
and stencils, all under 1800 triangles and 45 KB. To correct one, edit its stations in metres from the nose and lay the
side view over the drawing named in the manifest. OpenVSP is
optional and was not used for these models. Blender 5.2.2 generated the integration exports. Rebuild:

```sh
python3 scripts/assets/rebuild_models.py --blender /path/to/blender --work /tmp/fox3-models
# Rebuild one asset while retaining the other manifest entries:
python3 scripts/assets/rebuild_models.py --blender /path/to/blender --work /tmp/fox3-models --only r77
npm run check
```

`--out` can target a separate comparison directory. Review renders and `.blend` files remain in the work
folder; only optimized GLBs and their manifest belong in the application bundle. The R-77 single-asset
rebuild was exercised end to end. Export bytes can differ with Blender/exporter versions.

`prepare_models.py` reduces dense surfaces, merges static meshes by material, shades smoothly only across gentle
bends, refuses a paint without a colour, and packs vertices as small integers (`pack_glb.py`,
`KHR_mesh_quantization`). It keeps the F-14 wing pivots and every hinge that carries `fox3_drive`. Assets contain only geometry and material colors, use metres, nose −Z, up +Y and right +X;
ground assets have their base at Y=0. The runtime fits aircraft/missile lengths and ground footprints to the
existing display contracts. The manifest records review-source and optimized-output SHA-256 hashes;
its `source_caveats` retain the original review notes, including checks since completed during integration.
All production entries use the same nine fields: `id`, `category`, `name`, `source_sha256`, `sha256`,
`bytes`, `references`, `source_caveats`, and `authorship`. Detailed authoring metadata stays with review sources.

## Runtime and limits

`AssetVisual` loads bundled URLs on demand, shares geometry while referenced, clones tintable materials per
instance, and releases resources on final disposal. Loading or failure leaves a procedural fallback visible.
Tactical side colors, shadows and wreck materials also apply when an asset arrives after a state change.

The exterior stays on screen in every configuration. The F-14 wings follow the existing visual sweep schedule and
carry their flaps. Every jet moves its own gear, flaps, brakes and hook; for a file without hinges simple procedural
parts are added to it. Close to the camera a jet shows its own paint, far away its side colour; the dark Su-25T also
gives off a share of its side colour while it is small, so it does not vanish against a forest. Detailed gear-door sequencing and LOD chains remain future work.
Ground units, SAM sites, A-G stores and tactical missiles use the same loader; gun rounds remain tracers.

The ten vehicles of the HARM lessons' SAM batteries come from `source/ground/create_ground.py` (SA-10, SA-11 and SA-15
launchers) and `source/ground/create_sam_vehicles.py` (the other seven). Turrets, launchers and antennas made inside
`Vehicle.turns(name, at)` sit on an empty with the drive `turn`: a full turn about the vertical. `src/pages/harm/models.ts`
finds it by name and turns it together with the code-drawn stand-in and the beam.

The default build embeds all GLBs in its standalone HTML. The web build emits separate hashed assets and
fetches only models needed by the current scene. The complete geometry library is about 6.8 MB before
base64 encoding or transfer compression. Prefer the web build for normal hosting.

Automated checks parse all 70 exports, check coverage, finite positions, embedded resources, sensible bounds,
ground origin, paint colours, shading, and budgets of 18 meshes / 60000 triangles per asset. Each hinged jet is checked
for the app's length and span, wheels on the ground line and parts that move the right way. Loader tests cover concurrent users,
late loads, failure, tint isolation and cleanup. Real F-14 geometry is tested in spread and swept states; the A-10's split ailerons and half-stowed wheels are checked too.
The original 51-model integration had desktop and 390 CSS-pixel browser checks. The A-10/CAS batch has Cycles source/export reviews and a desktop browser gallery check;
see [A-10/CAS exterior art](a10c.md) for measurements and verification. These checks do not
establish physical-phone or low-end-GPU frame rates; device QA remains tracked in
[#6](https://github.com/HDElectronics/Fox3-Academy/issues/6).

## Hornet JDAM store

`src/assets/models/gbu38.glb` is the original GBU-38 exterior used by the Hornet JDAM trainer.
Its source is `scripts/assets/source/stores/create_stores.py` (`--only gbu38`), like the other bombs. Shared flight/impact rendering
is in `src/render/attack/deliveryVisual.ts`; page code chooses the lesson state.
