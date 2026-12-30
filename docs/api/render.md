# Render kit (`src/render`): API

The three.js layer shared by every 3D page: a `Stage` (renderer, labels, loop), the clear-day
high-altitude `Environment`, original exterior assets with procedural fallbacks for every `AircraftId` (ten fighters and the Su-25T, straight wing,
wingtip split airbrakes), `WorldView`
(live sim), `ReplayView` (recorded sim), `RadarVolume` and `CameraRig`.

```ts
import { Stage, WorldView, ReplayView, RadarVolume, CameraRig, JetMesh, rosterFromWorld, stepSyntheticScan } from '../../render';
```

**Scale and frame.** 1 render unit = 1 km. Sim frame is also the scene frame (x east, y up, z south,
north = −z). **Every public API takes sim metres** (positions, distances, ranges), except objects
you add to `stage.scene` yourself, which are in km units: convert with `toUnits()` / `mToUnits()`.

Harness (also the best usage reference): `/sandbox/render.html`
`?view=gallery` (all ten jets; `&side=red|blue|neutral`, `&cam=top`, `&only=su27`, `&missiles=1`),
`?view=world` (live World with every layer; `&cam=orbit|chase|top|cockpit`, `&units=imperial`,
`&cockpit=ru`, `&clouds=1`, `&surface=land`, `&notch=1`, `&vel=1`, `&truth=0`, `&focus=M1&dist=2500`),
`?view=hero&ac=f14b` (hangar-style jet + stylised scan volume; `&interactive=0` non-interactive camera,
`&orbit=20` auto-orbit in deg/s), `?view=world&cam=chase&look=M2&warp=12` (padlock on an incoming missile), `?view=replay&t=44.6&warp=60`,
`?view=stress` (10 jets, 20 missiles; logs kit JS time), `?view=lose` (WebGL context loss),
`?view=dispose` (6 mount/unmount cycles).

---

## Minimal page

```ts
import { Stage, WorldView, CameraRig } from '../../render';
import { World } from '../../sim/world';

let stage: Stage | null = null;

export default () => ({
  mount(ctx) {
    const host = ctx.root.appendChild(document.createElement('div'));
    host.style.cssText = 'position:relative;height:70vh';          // the Stage fills its container
    stage = new Stage(host);                                          // sky, sea, lights, labels, loop
    const world = new World();
    const me = world.spawnAircraft({ side: 'blue', type: ctx.app.aircraft, controller: 'player', pos: { x: 0, y: 9000, z: 0 }, heading: 0, speed: 260 });
    const bandit = world.spawnAircraft({ side: 'red', type: 'su27', controller: 'ai', pos: { x: 0, y: 8000, z: -80000 }, heading: Math.PI, speed: 250 });

    const view = new WorldView(stage, world, { units: ctx.app.units, observer: me.id, radarVolumeOf: me.id, layers: { tracks: true } });
    const rig = new CameraRig(stage, { source: view });
    rig.frame([me.id, bandit.id]);                                     // tactical framing, keeps following

    let timeScale = 1;
    stage.onFrame(dt => { if (dt > 0) world.step(dt * timeScale); });   // sim first (priority 0)
    stage.onTap((x, y) => { const id = view.pickEntity(x, y); view.select(id); });
  },
  unmount() { stage?.dispose(); stage = null; },                        // frees everything below too
});
```

`stage.dispose()` disposes every kit object created on it (WorldView, ReplayView, CameraRig,
RadarVolume, Environment), all scene geometries/materials/textures, labels, observers, listeners, the
loop and the WebGL context. You can dispose a view or rig earlier on its own; double dispose is safe.

---

## Stage (`stage.ts`)

`new Stage(container, opts?)`. The Stage creates `div.r3-stage` inside `container` and fills it
(100 % × 100 %, `contain: strict`), so **the container must have a size**. Throws
`WebGLUnavailableError` (after writing a message into the container) when WebGL cannot start; check
first with `isWebGLAvailable()` if you want your own fallback.

| Option | Default | |
|---|---|---|
| `antialias` | `true` | smooth edges in the Stage's own buffers (see "The picture"), never the canvas's own smoothing |
| `picture` | `'world'` with an environment, else `'plain'` | `'world'`: the High / Low picture below. `'plain'`: one buffer without glow or smoke layer (3D models page, small previews) |
| `maxDpr` | `2` | device pixel ratio cap |
| `toneMapping` | daylight in the world, `'neutral'` in plain views | Optional override for screen targets: `'neutral' \| 'aces' \| 'agx' \| 'none'`. The High world has its own final grade. Shkval TV reads linear light. HUD backgrounds use the screen transform. |
| `exposure` | `1` | |
| `fov` | `50` | vertical, degrees. Camera near 0.01 (10 m), far 2000 (2000 km), logarithmic depth buffer. Narrowed on viewports wider than `maxViewAspect` (see "Wide viewports") |
| `maxViewAspect` | `MAX_VIEW_ASPECT` (2.4) | widest viewport shape (width / height) that still widens the picture; `Infinity` turns the cap off |
| `environment` | `true` | `false`, or `EnvironmentOptions` |
| `labels` | `true` | CSS2D label overlay |
| `autoPause` | `true` | while the container is scrolled out of view (IntersectionObserver): `true` pauses the **whole loop, including your sim step**; `'render'` keeps every `onFrame` subscriber running (sim, views, camera) and skips only the drawing, so a fight goes on while the user scrolls to the controls; `false` never pauses. **Sim pages whose fight must continue offscreen pass `autoPause: 'render'`.** |
| `autoStart` | `true` | `false` starts paused (e.g. `Stage.prefersReducedMotion()`) and renders one frame |
| `ariaLabel` | `'3D tactical view'` | on the canvas (`role="img"`) |

| Member | |
|---|---|
| `scene`, `camera` (PerspectiveCamera), `renderer`, `canvas`, `root` | three.js objects, the wrapper div |
| `labels: Scene` | root for `CSS2DObject`s, rendered by the label renderer only (positions in km units) |
| `palette: Palette`, `theme: Theme` | token colours as `THREE.Color` (linear) / raw strings, read once at construction |
| `env: Environment \| null` | |
| `effects: Scene`, `fx` | the smoke and fire layer and the light uniforms its materials share |
| `shared` | uniforms shared by the kit's shaders (viewport, DPR, px scale, clock) |
| `width`, `height`, `dpr` | CSS px |
| `onFrame(fn(dt, t), { priority?, always? } \| priority) → off()` | `dt` real seconds (≤ 0.1), `t` running real time. Lower priority runs first: `FramePriority = { sim: 0, view: 100, camera: 200, late: 300, env: 400 }`. Step your sim at 0 (default) so views see this frame's state. |
| `onResize(fn(w, h)) → off()` | |
| `onTap(fn(clientX, clientY, e)) → off()` | pointer click without drag (< 5 px), so picking coexists with orbit drags |
| `isOffscreen` | true while scrolled out of view (only tracked when `autoPause` is on) |
| `pause()`, `resume()`, `paused`, `running`, `elapsed` | pause stops the RAF loop. While paused, `requestRender()` renders on demand and only runs subscribers registered with `always: true` (the kit's own), with `dt = 0`. |
| `requestRender()`, `renderOnce()` | |
| `viewFov` | vertical field of view on screen (deg): `camera.fov` narrowed by the wide-viewport zoom. **Use it (or `camera.getEffectiveFOV()`), not `camera.fov`, for pixel maths and for fitting things in the view** |
| `syncShared()` | refresh the viewport / pixel-scale uniforms now; the Stage also does it before every draw, so changing `camera.fov` needs no call |
| `pxPerUnit(distanceUnits)` | CSS px per km at that distance (uses `viewFov`) |
| `projectToClient(posUnits, outVec2) → boolean` | |
| `rayFromClient(x, y) → Raycaster` | |
| `clientToPlane(x, y, altitudeM = 0, out?) → Vector3 \| null` | sim metres where the pointer hits a horizontal plane (drag threats on a top-down map) |
| `track(obj)`, `untrack(obj)` | register anything with `dispose()` to be disposed with the Stage |
| `dispose()` | |
| `static prefersReducedMotion()` | |

The Stage also resizes when the device pixel ratio changes without a size change (window dragged to
another screen). A resize clears the canvas, so the Stage draws the new size at once in its ResizeObserver
callback (subscribers registered with `always` run with `dt = 0`): a window drag never flashes an empty view, and a
headless screenshot taken right after the final viewport resize shows the scene. WebGL context loss: the loop
pauses and a status message shows ("3D view paused … Restoring…"); on restore it resizes and resumes by itself.

### Graphics level (`graphics.ts`)

One setting for the whole app: **Auto**, **High** or **Low**, chosen in the top bar and kept in this browser
(`localStorage`, key `fox3academy:graphics`). `graphicsLevel()` is the level in force, `graphicsChoice()` the choice,
`onGraphicsLevel(fn)` tells a scene that it changed. Auto starts on Low when the graphics card's name says it is weak
or missing (`weakCard`), and steps down to Low once if the picture stays under 40 frames a second for 4 s
(`SlowWatch`); it never steps up again in that session. Changing the setting mounts the page again (`Router.graphicsChanged`),
except on pages listed as `liveUnits`. The dev server accepts `?gfx=high` or `?gfx=low` before the `#`.

| | High | Low |
|---|---|---|
| Painted models | colour, relief and roughness pictures at full size | colour and roughness at small size |
| Sun shadow | 3072 px, filtered | 768 px, single comparison |
| Smoke and fire | full size, soft where they meet the ground | half size |
| Glow | yes | none |
| Ground | soil relief and dense tufts | two scales of soil and sparse tufts |
| Edges | 4 samples per pixel | single sample |
| Most pixels drawn (`MOST_PIXELS`) | higher | lower; the picture is enlarged on big screens |

### The picture (`picture.ts`, `screenBuffer.ts`)

The Stage never draws straight to the canvas; the WebGL context has `antialias: false`. (With the canvas's own smoothing,
Chrome's OpenGL path on an NVIDIA driver (580, Linux) lost whole draw calls for single frames, about once a second.)

- **High:** the world goes into a floating-point buffer with 4 samples and a depth picture. The smoke layer
  (`stage.effects`) is cut softly against that depth. Six successive reductions isolate bright light above 1.72;
  the last five add a soft halo before the vignette, `dayGrade` and fine grain. Lines, symbols and
  markers come last, in exact token colours, so glow and tone mapping never change them.
- **Low:** the world is drawn in screen colours (`RGBA8`), with smoke at half size, also `RGBA8`.
  `daylightToneMapping()` installs the three.js custom operator. It decodes the result of `dayGrade` back
  to linear for three's sRGB output step. Symbology is drawn last without a subsequent filter.
- **`picture: 'plain'`** uses `ScreenBuffer`: one 4-sample buffer copied to the canvas.

Two rules for anything you add to a scene:

- **Symbology goes on its own layer:** wrap it in `asSymbology(object)` (`shared.ts`). `LineBatch`, `SymbolLayer`,
  `RadarVolume` and the kit's markers already are; a line that belongs to the world (a cable, a wake) passes `world: true`.
- **Smoke, fire and flashes go into `stage.effects`**, not `stage.scene`, with premultiplied colours.

Second views (`ForwardView`, Shkval TV) use `SideView`, which draws the same world into their own target.
Do not call `renderer.render()` on the canvas from a page: use `stage.requestRender()`.

### Sun shadow (`sunShadow.ts`)

One shadow map follows the largest visible exterior and neighbours that fit (`coverCasters`). Bias scales with
texel size. The sun skips updates for distant models. Land, terrain, models, runway paint and deck receive it.
Pattern & landing also projects silhouettes onto stencil-marked surfaces, including when the aircraft is high
above them. Those flattened copies do not compete with the real aircraft for the shadow camera.

### Wide viewports (`viewFov.ts`)

A perspective camera keeps its vertical field of view, so a wider viewport sees more to the sides; on a 3.6 : 1
view (a 2560 × 1080 window) a 50° vertical field is 119° across and the picture stretches toward the left and
right edges. Above `maxViewAspect` the Stage sets `camera.zoom = wideViewZoom(aspect)` (`aspect / maxViewAspect`),
which holds the horizontal field at its `maxViewAspect` value and narrows the vertical field instead. The zoom
depends on the aspect only, so it composes with any `camera.fov` a page or camera rig sets (Pattern & landing
LSO zoom, HARM gallery 40°); the Stage puts it back before every draw if something replaced it.

`MAX_VIEW_ASPECT = 2.4`: lab views are about 2.3 : 1 at 1440 × 900 and 2560 × 1440, so those pictures do not
change; the horizontal field is capped near 96° with the default 50° (the field pilots already see at 1440 × 900).
The lab layout also stops the 3D view growing past about 2.6 : 1 on ultra-wide windows (`docs/api/ui-kit.md`,
`labLayout`), so the zoom is a small correction there and a guarantee everywhere else.

| Helper | |
|---|---|
| `wideViewZoom(aspect, maxAspect = MAX_VIEW_ASPECT)` | the `camera.zoom` above (1 when not wider; bad input or `Infinity` → 1) |
| `viewFovDeg(fovDeg, aspect, maxAspect?)` | vertical field on screen after that zoom |
| `horizontalFovDeg(vFovDeg, aspect)` | horizontal field of a picture (inverse of `vFovDeg` in `forwardView.ts`) |

Projection, picking (`rayFromClient`, `clientToPlane`, `projectToClient`), labels and frustum culling use the
camera matrices and need nothing. Code that turns a field of view into pixels or a fitting distance reads
`stage.viewFov` / `camera.getEffectiveFOV()`: `pxPerUnit`, the `uPxScale` uniform, `CameraRig.frame()`, the
Pattern & landing side view, the missile-lab fits, the HARM top view and the Merge cockpit overlay sight do.
The ATFLIR and JDAM pod views have their own renderer and apply `wideViewZoom` to their cameras the same way.

## Environment (`environment.ts`, `atmosphere.ts`)

`Stage` creates `stage.env`. Hosts with their own camera loop (the ATFLIR and JDAM range) call `update()`
and `refreshLight(camera.position)` after placing the camera, before drawing the scene. Dispose the Environment
with its host. `onChange` requests a fresh picture when a texture arrives in a paused view.

- **Light and sky.** `daylight.ts` supplies `DAY_SUN`, `DAY_SKY` (linear RGB reflected by a diffuse white
  surface), and GLSL `DAYLIGHT`: `daySky(direction, sunDirection, altitudeM)`, `dayHorizon(mu)` and
  `dayGrade(linearRGB)` (already display encoded). The sun is a `DirectionalLight` with intensity π. A
  `HemisphereLight` fills in the light not already supplied by `scene.environment`. This is a PMREM of a
  separate sky dome over earth or water (128 px High, 32 Low). The capture limits the sun disc to avoid
  lighting models twice. It refreshes on a change of surface, graphics level, context restore or large height
  change. The visible sky adds wispy cirrus and the full sun. `atmoApply` veils the ground in blue air, then
  the horizon colour. Above 7 km the veil grows more slowly so the tactical overview stays readable.
- **Clouds.** `noiseVolume()` unpacks a periodic 96³ RGB volume; the decoded bytes are shared, the texture
  belongs to its caller. `bakeCloudMap` uses it to draw a 1024² weather map spanning 57.6 km. The cloud
  layer and ground shade use the same pattern and drift. `CloudPicture` integrates density and sun visibility
  in a band centred 450 m above `altitudeM`, at half width and height, up to 40 steps near the eye and
  fewer in the distance. There is no frame history. The full-size pass blends the result at an approximate
  depth in the band without writing depth. HUDs and the Shkval TV hide `env.clouds`.
  `CloudGovernor` halves the steps after three consecutive slow seconds below 40 fps, then falls back to
  the single-pass deck. Low and software renderers start with the single pass (two weather layers with
  sun-facing edges). `setClouds(false)` disables both the deck and its shadow.
- **Ground.** `polarDisc(radius, inner, rings, segments)` builds the far surface. The disc and attack height
  field both use `patchSurface` with `W_LANDSCAPE` from `terrain/landscape.ts`. One world-aligned map
  covers about 197 km: dry plains, old strips, wooded slopes, bare ridges, river meadows, towns and roads.
  These are colours only. They don't change elevations, line of sight, target pads or the carrier sea.
  Both levels load the regional guide (`uDistricts`) and fine mosaic (`uValley`) together, including in
  coastal replays. The guide chooses the size, direction and tint of the plots. It marks woods in dark
  green, towns with extra blue and rivers and road crests on opposite sides of mid-grey in alpha.
  `districts.webp` is data: load without premultiplication or colour conversion. Soil, hedges, crowns,
  banks and roofs follow world coordinates. Distant cloud shadows soften over land.
  The ground covered by a screen pixel controls detail, including when zoomed. The fine mosaic yields
  to the filtered regional painting around two pixels per plot (roughly 70–150 m per pixel in valley
  strips, 100–205 m on the plains). High filters along both ground derivatives, taken before the coast
  and field layout branches. Low selects mip levels from the same pixel footprint. Until the pictures
  arrive, the land uses whichever is available, or the shared pasture colour.
  The sea has a shallow shelf, surf, wind ripples and sun glint. Land mode keeps lakes away from the
  airfield and closes their shores before the edges of elevated tiles. The enlarged HARM gallery has a
  level site with low hills outside it. The optional grid is in km.
- **Near the ground.** Below 1200 m in land mode the Environment loads loam (grain and two slope channels).
  Several scales of this texture add grass, bare earth and pebbles where the pixel footprint is small enough.
  `terrain/groundCover.ts` adds deterministic clusters of gravel and grass near true-size vehicles, on the
  height field when present. Geometry is released as the viewer moves away. Regenerate the original pictures
  in `src/assets/ground/` by running `python3 weather.py`, `python3 districts.py`, `python3 valley.py` and `python3 soil.py`
  from `scripts/assets/ground/` (NumPy, SciPy, Pillow, OpenCV).

`EnvironmentOptions`: `surface: 'sea' | 'land'`, `grid = true`, `gridKm = 10`, `clouds: true (default: 2200 m,
coverage 0.3) | false | { altitudeM, coverage, shadow = 0.62 }`, `cirrus = true`, `sunAzimuthDeg = 140`,
`sunElevationDeg = 38`, `hazeKm = 130` (relative visibility control), `unitsPerM = 0.001` (the HARM gallery
is built ten times larger). Runtime: `setSurface()`, `setGrid(on)`, `setClouds(opts | false)`, `sunDirection`,
`atmosphere`, `sky`, `ground`, `clouds`, `sun`, `hemi`.

`createAtmosphereUniforms(palette, sunDir, clock, hazeKm)` creates the shared uniforms. Pass the same
`stage.env.atmosphere` to `TerrainMesh`, `TerrainProps` and `RunwayMesh`. `patchSurface(material,
{ kind: 'ground' | 'terrain', atmosphere, grid?, detail?, pads?, reliefM? })` uses `W_ATMOS`, `W_CLOUD`,
`W_LAND` and `W_GRID`. `patchHaze(material, atmosphere, key)` adds aerial perspective to plain lit meshes
and enables shadow reception on surfaces marked by `takesShadows`. `WORLD` in `palette.ts` supplies the
land, water and prop colours for both cockpit skins.

---

## Exterior assets (`assetRegistry.ts`, `assets.ts`)

See [asset library](../assets/README.md) for provenance, source, budgets and configuration limits.
`AssetId` covers current aircraft, missiles, non-gun A-G stores, ground units, SAM sites and SAM missiles,
plus the loadout-only R-60 and Litening pod (`tgp`). Maverick `agm65d/h/l` resolve to the single `agm65` file through `assetFileId`. `assetUrl(id)` resolves a bundled URL; no external service is required.

Development and audits read ordinary GLBs. Production `assetUrl` values are for `AssetVisual`, not direct input to
`GLTFLoader`. Vite stores each painted model separately: for each vertex or triangle it groups the low and high
bytes of integer differences into columns and gzips the result. `unpackModel(response)` uses `DecompressionStream`
and restores the exact GLB before `parseAsync`. The web build serves hashed `.mesh` files as opaque bytes; no
server compression, WASM or extra CSP permissions are needed. Only a requested exterior is unpacked, once per
live cache entry. The fleet test compares each round trip against the original bytes. Paint and geometry load
in parallel; if either fails, the other releases its resources and the consumer keeps its fallback.

**Single file.** `npm run build` stores the app, CSS, models, small pictures, ground and MP3s in separate inert
script elements in `dist/index.html`. Preserve its UTF-16LE byte order mark when copying it. Each text character
carries 15 bits, with an explicit byte length per block. Startup inflates the JS and CSS only. The app module's
local `fetch` resolves `fox3:` references to `Response` objects as needed, including for sound and ground; it
does not patch `window.fetch`. The web build uses normal URLs, and preloads the shared progress data with the shell.

`new AssetVisual(id, { onReady?, onFail? })` extends `Group`. `ready`, `content` and intrinsic metre `bounds`
become available after loading. Each consumer owns its fallback and fitting transform. `setTint(Color | null)`
retains glass/dark detail; `setTintMix(0..1)` sets how much of that colour the paint takes (default `TINT_FAR`
0.65; `tintForSize(px)` eases it to a trace once a model is about 120 px long, so a near jet shows its own paint;
a material named `side marking` keeps the full colour). `setMaterial(Material | null)` borrows a full override for shadows or wrecks.
Both work before loading. `dispose()` is idempotent and releases shared resources only after the last user;
late completion after disposal cannot attach a model or call `onReady`. Request a Stage render on readiness
so paused scenes refresh. Register standalone consumers for cleanup or dispose them explicitly.
`onFail` (optional) is called once, asynchronously, when the browser has no bundled file for the id or the file
fails to load, never after disposal and never in Node; consumers that only keep their fallback can ignore it (the
3D models page uses it to say the file failed).

**Painted exteriors** (`skin.ts`). A file whose scene carries `painted` in `userData` has no colours of its own: the
registry (`skinUrls`) finds its pictures next to it, `ID-color.webp`, `ID-height.webp` (grey relief) and `ID-orm.webp`
(shade, roughness, metal), and `small/` holds the set for Low and for the offline file. `paintedMaterial()` turns
the relief picture into surface shape at the scale given by `heightM` and `textureM`. Glass is a separate material.

**Low markings.** `paintedMaterial()` recognizes the rectangular colour WebP by its height, including when High is
selected offline. Its top square covers the whole model. An 8-texel guard row separates it from a strip of 32 × 32
tiles. Each tile holds an 8 × 8 block of the base at three times the resolution, with four texels of neighbouring
paint on each edge. The top-left alpha texels index the tiles in row order (one per block, starting at 1; 255 means
base only). Preserve the lossless alpha and decode without premultiplication. The shader uses the original UV
gradients for filtering, fades to the base with distance and skips the lookup past two base texels per pixel.
The square High colour map and the ORM map use the original UVs. No extra request, material pass or texture to dispose.
See [rebuilding Low paint](../assets/README.md#rebuild-low-paint).

The shared daylight sky reflects in glass and bare metal; standard lights, sun shadows and the pod view's
emissive thermal override still apply. `setBurn(0..1)` chars this instance (including its glass); `setWreck(mat | null)`
uses that on painted models and borrows the dead material on old ones. `JetMesh` follows the attached `BurnerFlames.lit`
automatically; use `setExhaustGlow(0..1)` for pictures without a flame.
Both burn and glow can be set before loading, also through `JetMesh`. The nozzle rims are in `content.userData.nozzles`.
Every painted file holds a mesh named `far`. An LOD chooses per camera, including pod zoom, by projected size
relative to view height. Low switches sooner. `setFar(true | false | null)` forces far, near or automatic;
JetMesh forces near with deployed parts. Geometry and pictures are shared within a graphics level.
`setTint` does nothing on a painted model: it wears its own paint at every distance, and sides are shown by markers and tags.
How they are made: [asset library](../assets/README.md).

`bundledAssetIds()` (`assetRegistry.ts`) lists the ids of the bundled files, sorted (aliases such as `agm65d` are not
files). `meshStats(root)` (`assetStats.ts`) measures loaded geometry: exact bounds of every shown mesh vertex in `root`'s own
frame (`bounds`, `size`: x span, y height, z length for nose-to-−z models), `triangles`, `vertices`, `meshes`; lines
and points are skipped. Unlike `AssetVisual.bounds` (the template's node boxes) it is exact for rotated nodes.

**3D models page** (`src/pages/models`, route `#/models`): every bundled file at true size on its own metre-scale
stage (`viewer.ts`: a Stage without the sky, `autoPause: true`, render on demand, OrbitControls, a token-coloured studio
light probe, a metric grid and length / width / height brackets), with a compare slot, clay and wire shadings and the
app's procedural fallbacks (`src=fallback`). On a folding aircraft the Wings control (`#/models?id=su33&fold=1`)
changes the primary model only. Brackets and measured width follow its pose; the reference span stays spread.
Use it to review an asset before and after a rebuild:
`#/models?id=su25t&compare=fa18c&view=top`. `usage.ts` lists every `new AssetVisual(` consumer; its test fails when a
new consumer is added without an entry there.

`JetMesh(id, side, palette, { onReady? })` retains its existing API and adds `usingAsset` and `dispose()`.
`setScreenSize(px)` drives that mix (WorldView calls it each frame); Pattern & landing uses side `neutral`.
A loaded exterior stays on screen in every configuration. `jetRig.ts` (`bindJetRig(content)`) moves the hinges a
file carries: nodes with `fox3_drive` (`gear`, `flaps`, `speedbrake`, `hook`, `fold`), `fox3_axis` and `fox3_travel` in
`userData`, authored by `scripts/assets/kit/shapes.py` for painted files; stowed gear is hidden, except a leg with
`fox3_stays` (the A-10's main wheels stay half out of their pods). For a drive the file does not carry the simple
procedural parts are added to the exterior; the whole procedural airframe is only for loading and failure.
`groundClearanceM` is read off the same drawings
for these artist models, not a measured aircraft fact. F-14 exterior wing
pivots follow `setSweep`. WorldView/ReplayView, hangar and flight-ops consumers own disposal.

`MissileVisual(fallbackId, assetId, palette, lengthM, onReady?)` fits the asset to display length and keeps
`createMissileMesh` as fallback. `MissileLike.display.visualAssetId?: AssetId` selects the separate SAM
exterior while the existing fallback MissileId and gameplay contracts stay intact. `setScreenSize(px)` applies the jets'
tint rule: the readable missile colour while small, the file's own paint and bands once large. Ground/SAM layers fit
footprints to their prior sizes, retain terrain alignment, and dispose on reset/removal. A-G visuals face −Z
along velocity; gun rounds remain procedural tracers. `apkws.glb` is the seven-tube LAU-131 carriage pod,
so `AgStoreVisual` deliberately keeps procedural geometry for flying APKWS rockets.

## WorldView (`worldView.ts`)

`new WorldView(stage, world, opts?)` syncs a live `World` every frame. It reads the sim state and
never changes it.

Per aircraft: jet mesh (side colour, F-14 wing sweep follows Mach), Tacview-style visibility scale
(a jet is never shorter than `minJetPx` on screen; relative sizes are kept), faint side-coloured halo
when small, tag (callsign, type, altitude, speed in `units`), drop line with a foot ring, ground
shadow, recent-path trail, afterburner flames while `burner` is set, death: explosion and a burning fall to the surface,
`SPLASH` tag.
Per missile: white mesh (fattened when boosted) with a coloured head dot, path line in side colour,
motor smoke while `motorLeft > 0` (AIM-54C reduced-smoke motor), motor plume, tag (name + `DL · ACT
12s` / `INERTIAL` / `ACTIVE` / `SARH` / `IR`, `HIT` / `MISS · NOTCHED`), datalink line shooter →
missile (dashed, flowing, `--datalink`) while `guidance === 'datalink'`, illumination line shooter →
target (flowing, side colour) while `'sarh'`, seeker cone (half-angle `seekerGimbalDeg`, length
`seekerRangeKm` trimmed to the target) while `'active'`, a small burst on a miss or a larger one on a kill.
Countermeasures: chaff blooms (tens of metres, glint), flares (hot core + smoke streak).
`addExplosion(pos, t0, big?, vel?)` queues a jet or small air burst. The burst stays at the hit; the wreck and its
trail follow the aircraft's last position and velocity. The optional legacy velocity argument is accepted for compatibility.
Flames (`burner.ts`, `BurnerFlames`): one at each nozzle, only while the burner is lit (`Aircraft.burner` from the
sim, recorded as `RecordFrame.aircraft[].burner`; `FlightOpsState.afterburner` in flight ops). `findNozzles(jet)`
reads `userData.nozzles` in model metres or measures parts whose names or materials contain `nozzle` or `exhaust`.
`BurnerFlames` attaches to the jet and submits those points at sim time to the Stage's effect layer. The A-10C
and Su-25T have no afterburner and get no flames.
STT locks draw as a dashed line shooter → target (layer `illumination`).

### Shared effects (`effects/`)

`effectsFor(stage)` returns the Stage's single pool. Acquire it when mounting the scene. In a view or late frame
callback, call `fx.show(burst(kind, posM, t0), t)` for each event still of interest. `posM` is an unscaled world
position in metres, `t0` and `t` are simulation seconds. The event snapshots its position and has a stable seed.
The caller owns event history. The pool collects one picture at priority 350, after camera placement and before
the pod pass; submit the same events again when paused. `Stage.dispose()` releases the pool, including the
quality listener. The final owner of the shared 64³ procedural texture releases it.

| Per Stage, per frame | High | Low |
|---|---:|---:|
| Bursts including continuing fires | 48 | 24 |
| Ray-marched smoke boxes | 3 | 0 |
| Billows, glints, fragments and streaks in one instanced batch | 2048 | 512 |
| Flame boxes | 40 | 16 |
| Ground stains or water rings in one instanced batch | 64 | 64 |

- Main-camera visibility, projected radius and age determine priority. High blends to a moving density field
  over 24–48 CSS px of nominal radius (48 steps, 84 above 100 px). Small effects, overflow and Low use
  sunlit billows. The main view chooses detail for both cameras. Off-axis bursts can still appear in the TV.
  Individual fragments use the remaining particle budget. Effects use premultiplied light and `stage.fx` depth;
  `dayDirect`, `dayAmbient` and the Environment sun direction light the smoke. Tactical lines and labels stay separate.
- `air`, `miss`, `bomb`, `rocket`, `gun`, `launch`, `water` and `fire` are drawing presets. Fire continues while
  submitted. `wreckContact` checks the displayed four-second fall against the attack terrain or the flat surface.
  Every wreck keeps burning until it meets land or water, live and in replays. The volume and particle dimensions are artwork only.
- `fx.exhaust(model, lengthM, t)` and `fx.plume(...)` use the model's current transform, including any tactical
  size boost. `smokeMaterial(stage, density, life?)` uses `RibbonGeometry` sample times for the white trail;
  `FlightSmoke` owns short paths for HARM and attack stores. The separate lesson path stays on the symbol layer.
  HARM uses `SceneView.harms`, `blasts` and dead vehicles; that snapshot omits incoming SAM tracks.

### WorldView options and controls

`WorldViewOptions` = `TacticalOptions` +
`observer?: EntityId` (whose radar/RWR feeds the radar layers; its side is "ours" for `truth`),
`radarVolumeOf?: EntityId`, `radarVolume?: RadarVolumeOptions`.

`TacticalOptions`: `units = 'metric'`, `layers?: Partial<Layers>`, `sizeMode: 'screen' | 'true'`
(default `'screen'`), `minJetPx = 40`, `minMissilePx = 13`, `trueScale = 1`,
`aircraftTrailSeconds = 45`, `missilePathLinger = 20`,
`label?: (ac, units) => { title, type?, sub, flag?, tone? }` (override tag text; `tone` colours the
whole tag: `'caution'` amber, `'warning'` red, `'ok'`, `'hi'` designation amber, `'dim'`, or `null` /
omitted for the side colour; e.g. what that bandit's RWR hears). `Tag.setTone(tone)` does the same
on your own tags.

`view.registerLabel(label, { priority?, offset?: { x, y }, maxMove? }) → unregister()` adds a page-owned
`Tag` or `Note` to the same screen-space layout as aircraft and missile tags. Set its text,
`visible` flag and `obj.position` normally; the position is in **render units**, like other CSS2D
labels. Lower priority wins; `LabelPriority` names the levels: `selected` 0, `aircraft` 1, `missile` 2,
`site` 2.5 (SAM site tags), `annotation` 3 (the default) and `coverage` 4 (radar-volume coverage notes). Use priority 1 for the
current lesson explanation or selected replay result; secondary markers can use 4. `offset` is a
preferred CSS-pixel offset, not a fixed position. `maxMove` caps how far (CSS px) the label may be
nudged before it hides instead, for text that only reads next to its anchor. `WorldView`,
`ReplayView` and any other `TacticalScene` satisfy the `LabelHost` interface (`registerLabel`).

Call `unregister()` before disposing the label. It is idempotent and restores the label's original
placement/visibility; ownership and disposal remain with the page. Entity `clear()`/world resets
retain registrations; disposing the view releases them. Registering the same label twice throws.

Layout measures the rendered text (including centered/left/above notes), tries nearby collision-free
positions and keeps them inside a 6 px viewport margin. It follows the camera each frame; text still
refreshes at about 8 Hz. Labels can move up to 100 px in narrow views or 160 px in wider views. If no
nearby space fits, lower-priority text is hidden for that frame and returns when space is available.
Every jet and missile on screen is a box the labels keep clear of: a tag may sit on any side of its own jet, never
over another one, and not nearer to another jet than to its own while there is room. Only when nothing in reach is
free does a tag cover a jet; labels never cover each other. A tag that had to move more than a few pixels away gets
a thin line back to its jet (`Tag.lead`).
Each label's last offset is fed back, and a spot within 18 px of it wins unless another is more than
18 px closer to the anchor, so labels do not flip sides of a neighbour as the camera moves; a tag may stay where it
is until a jet touches it, but a new spot needs 6 px of room. A change of spot glides (about 0.2 s) instead of
jumping. The pure pass is `layoutLabels(candidates, width, height, keepClear)` in `tags.ts` (unit-tested, with the
four TWS bandits). All entity tags share one dark plate (86 % of `--screen`), which keeps the side colours above
4.5 : 1 over haze and cloud.
Offscreen anchors stay offscreen. Hidden text does not hide its aircraft, trail or marker. Keep the
full explanation/result available outside the 3D view; exceptionally long labels may not fit at all.
Labels intentionally left unregistered (for example the radar-volume coverage overlay) remain
outside this layout. Do not register a label with two views simultaneously.

### Layers (toggle at runtime: `view.setLayer('tracks', true)`, `view.setLayers({...})`, read `view.layers`)

| Layer | Default | |
|---|---|---|
| `labels` | on | aircraft tags (and track labels) |
| `missileLabels` | on | |
| `dropLines` | on | |
| `shadows` | on | |
| `trails` | on | missile path lines |
| `smoke` | on | motor smoke |
| `aircraftTrails` | on | |
| `countermeasures` | on | |
| `datalink` | on | |
| `illumination` | on | SARH support lines + STT lock lines |
| `seekers` | on | active seeker cones |
| `effects` | on | explosions, plumes |
| `velocity` | off | 30 s velocity vectors |
| `truth` | on | off: jets not on the observer's side are hidden; only what the radar believes shows |
| `tracks` | off | observer's track files: ring at the estimate (dashed ring = coasting, amber = primary/locked, ◇ = designated, box = STT), velocity stick, `T1` label, dashed estimate → truth line (only when `truth` is on) |
| `bricks` | off | observer's RWS bricks (fade over 8 s) |
| `radarVolume` | off | set by `setRadarVolume()` |
| `rwrLines` | off | observer's RWR contacts: search dashed dim, lock amber, launch/missile red flowing |
| `samRings` | on | SAM threat rings (see below); the site marker, vehicle and tag always draw |
| `notch` | off | jets inside the observer radar's Doppler gate (`notchKts`, `notchNeedsLookDown`, via `inDopplerNotch`) get an amber diamond and a `NOTCH` tag flag |

### Methods (WorldView and ReplayView share the first block)

| | |
|---|---|
| `pickEntity(clientX, clientY, { kinds?: ('aircraft'\|'missile')[], slopPx = 10 }?) → id \| null` | screen-space nearest, forgiving (radius ≥ 12 px or half the jet's on-screen size) |
| `select(id \| null)`, `selection` | amber corner brackets + highlighted tag |
| `setHidden(id, hidden)` | hide one entity (the cockpit camera does this for the own jet) |
| `setUnits(u)`, `setSizeMode(m)` | |
| `positionOf(id, out) → boolean` | displayed position in **metres** (includes the post-kill fall) |
| `orientationOf(id, outQuat)`, `headingOf(id)`, `displayScaleOf(id)` | |
| `aircraftIds()`, `jetObject(id) → JetMesh`, `jetPixelSize(id)` | |
| `addExplosion(posM, t0, big = true)` | extra explosion at sim time `t0` |
| `syncNow()` | pull the state immediately: call after each `world.step()` when fast-forwarding before the first frame so trails fill |
| `clear()`, `dispose()` | |
| **WorldView only** | |
| `setWorld(world)` | swap to another World (e.g. reset); clears visuals |
| `setObserver(id \| null)`, `observer` | |
| `setRadarVolume(id \| null, opts?) → RadarVolume \| null`, `radarVolume` | turns the `radarVolume` layer on/off |
| `truePosition(id, out?)`, `sideOf(id)` | |

---

### SAM sites (`samSites.ts`)

`WorldView` draws every `world.samSites` entry and `ReplayView` every `RecordFrame.sams` entry, the way the
DCS F10 map shows a threat: a diamond marker and a small low-poly launcher/radar vehicle (boosted to an 18 px
floor), a ground ring at `SAMS[type].threatRingKm` (side colour; amber while the site tracks, red while it
guides a missile), a dashed minimum-range ring, and a faint altitude band (ceiling ring plus posts) up to
`maxAltM`. With `illumination` on, a dashed line runs from a tracking site to its target. The site tag
(`site` priority) reads `SA-11 SAM · TRACK · RING 35 km`. Rings are the not-verified values in
`src/data/sams.ts`. Sites on the other side hide when `truth` is off, like jets.

SAMs in flight use the missile pipeline (mesh, smoke, trail, tag, hit blast) through `samMissileLike(m, out?)`,
which fills `MissileLike.display` (`{ name, lengthM, guidedText, smoke }`): a SAM has no `MissileId`, so `type`
only picks a stand-in body mesh. Tags read `SITE TRACK` while guided and `BALLISTIC` once the site loses the
track. Pure helpers (unit-tested): `samTagText(site, units)`, `samShortName(type)`, `circlePoints(...)`.
Subclasses of `TacticalScene` feed sites through the protected `samSites()` hook; `view.samSitePosition(id)`
returns a site's position in render units.

## ReplayView (`replay.ts`)

Renders `RecordFrame[]` (every 0.25 s) at any time with interpolated positions/angles, trails up to
t (aircraft: last `aircraftTrailSeconds`; missiles: full path, smoke while the motor burned), kills
and hits as explosions, chaff/flares from `'cm'` events, STT lock lines from `sttTarget`.
`RecordFrame` includes types and sides; the roster adds callsigns, precise launch/death times and missile outcomes.

```ts
const replay = new ReplayView(stage, { frames: world.recording, world, units: ctx.app.units });  // roster + events from the world
const rig = new CameraRig(stage, { source: replay });
rig.frame([...world.aircraft.keys()], { follow: false });      // ids from the world (visuals appear on the first frame)
scrubber.oninput = () => replay.setTime(Number(scrubber.value));   // replay.start … replay.end
stage.onFrame(dt => { if (playing) replay.setTime(replay.currentTime + dt * speed); });
```

- `new ReplayView(stage, { frames, roster?, world?, events?, ...TacticalOptions })`: pass `world`
  (uses `rosterFromWorld(world)` and `world.events`) or your own `roster` (`{ aircraft: { [id]: {
  type, side, callsign, diedAt? } }, missiles: { [id]: { type, side, shooterId, targetId, launchedAt?,
  result? } } }`).
- `setTime(t)` (clamped to `start … end`), `currentTime`, `start`, `end`, `setData(frames, roster, events?)`.
- Replaying time does not advance a particle clock. The hit position and last flying velocity anchor both the
  tumbling jet and its trail, even when later frames freeze or continue the track. Replaying hit and miss events,
  countermeasures, gun hits, tracers and `ag-impact`/`ground-kill` uses the recorded times. The frame budget
  never truncates the recording's event list. Countermeasure paths are approximated from owner samples.
- `setRadarObserver(id)` selects one aircraft’s recorded radar picture; `setRadarObserver(null)` returns
  to truth (the default). `observer`, `hasRadarRecording(id)` and `radarSampleTime` expose selection and
  availability. This is an exclusive picture selection, not the live WorldView radar-layer switches.
- Radar view draws only ownship plus recorded echo squares and estimated track rings/velocity sticks.
  Dashed rings mean coasting; designation and STT markers use the same past sample. Track labels never
  reveal the truth roster’s type, side or callsign. Other aircraft (including friendlies), missiles,
  countermeasures, explosions, lock lines and their trails are excluded. Camera entity lookups and picking
  likewise contain ownship only. Track tags join the shared declutter registry and are released on
  observer changes, data replacement, track loss and disposal.
- Sensor state is held at the latest recording sample at or before replay time; it never interpolates
  toward a later detection or estimate. Backward seeks recompute that floor sample. Missing legacy data
  draws no contacts rather than silently substituting truth; `radarSampleTime` is null in that case.
  Ownship/truth positions retain normal interpolation. This is the trainer’s sensor estimate, not a
  complete DCS cockpit replay: RWR, datalink and missile knowledge are not recorded.
- Other layers, selection and the `EntitySource` methods are the same as WorldView. In radar mode the
  `effects` layer is forced off; returning to truth restores its previous setting.
- Missile Lab tip: turn a `simulateShot()` result into two-entity `RecordFrame`s (shooter fixed or
  moving, missile from `missilePath`, target from `targetPath`, `t` from `trace`) plus a roster, and
  play it with a ReplayView. Mark pitbull/impact with a `SymbolLayer` point and a `Note`.

---

## RadarVolume (`radarVolume.ts`)

The scan volume of one radar: azimuth span (`azCenter ± azHalf`, relative to the nose) × bar
pattern (`bars`, spacing `barSpacingDeg`, edge ± half `beamWidthDeg`, around `elCenter` relative to
the horizon) × range. Stabilised to the horizon, rotates with heading only. Faint faces with range
rings, edge lines, bar separators, the current bar outlined (follows `beamEl`, so either bar-index
convention renders right) with a phosphor sweep trail behind the beam, the beam as a narrow additive
wedge plus centre ray (`--sym-hi` in STT, faces hidden), and altitude-coverage frames at chosen ranges
with a label `↑12.6 ↓3.8 km @50 km` / `↑41k ↓12k ft @27 nm`. Hidden when `mode === 'off'`.

```ts
const vol = new RadarVolume(stage, AIRCRAFT[type].radar, { units, coverageAt: ['cursor', 40000] });
stage.onFrame(() => vol.update(ac.radar, ac.pos, ac.heading));          // WorldView does this for you
```

Options: `range: 'scale' | 'detect' | metres` (default `'scale'` = `rangeScale`; `'detect'` =
head-on detection range), `coverageAt: (metres | 'cursor')[]` (default `['cursor']`), `units`,
`color` (default `--sym`), `showBeam = true`, `labels = true`, `opacity = 0.035`.
Methods: `update(state, posM, heading)`, `setSpec(spec)`, `setOptions(o)`, `visible`,
`rangeFor(state)`, `setLabelHost(host | null)`, `dispose()`. `object` is the root Group.
`setLabelHost(view)` joins the coverage labels to that view's shared label layout at
`LabelPriority.coverage` with an 80 px move limit: aircraft, missile and lesson tags keep their spot,
and a crowded coverage label moves a short way or hides until space is free. `WorldView` does this
for its own volume; a standalone volume has no layout until you call it.

Pure helpers (tested): `scanElevationLimits(elCenter, bars, barSpacing, beamWidth) → { hi, lo }`,
`altitudeCoverage(ownAltM, rangeM, elHi, elLo) → { top, bottom }` (flat earth, range × tan),
`barElevation(elCenter, bars, bar, spacing)` (bar 0 = top), `coverageText(top, bottom, rangeM, units)`,
`stepSyntheticScan(state, radarSpec, dt)` (animates a scan without the sim: hangar hero).

**Hangar hero:** a 20 m jet and a 100 km volume cannot share a frame. Use a stylised range:
`new RadarVolume(stage, spec, { range: 260, labels: false, coverageAt: [] })` next to a
`JetMesh` at true scale (`jet.scale.setScalar(0.001)`); see `?view=hero`.

---

## CameraRig (`cameras.ts`)

`new CameraRig(stage, { source?, mode = 'orbit', focus?, transition = 0.9, view?: { headingDeg = 20,
elevationDeg = 22, distance = 30000 }, interactive = true, autoOrbit = 0 })`. `source` is any
`EntitySource` (WorldView, ReplayView). Uses three's `OrbitControls` (`rig.controls`) on the canvas:
damping, distance 20 m … 1500 km, never below the surface. Mode and focus changes blend smoothly
(eased position + slerp).

- **`interactive: false`** attaches nothing to the canvas: no drag, no zoom, no wheel capture, and the
  canvas gets `touch-action: auto` so a phone scrolls the page through it (landing-page heroes). The page
  drives the camera with `setView` / `frame` / `focusOn`. Switch later with `setInteractive(on)`;
  read `isInteractive`.
- **`autoOrbit: degPerS`** slowly orbits the focus in orbit mode (negative = the other way; pauses while
  the user drags). `setAutoOrbit(degPerS)`, `0` = off. It advances with the Stage clock, so it stops
  when the Stage is paused (reduced motion). Hangar uses this noninteractive rig with a fixed
  focus ahead of the jet; resizing updates only its distance.

| Mode | |
|---|---|
| `'orbit'` (default) | tactical orbit around the focus; follows a moving entity keeping your orbit/pan offset |
| `'chase'` | behind/above the jet, heading-smoothed; drag to adjust the offset. `lookAt: threatId` padlocks: the camera rides the 3D threat → jet line (smoothed; a lofted missile high above or a shooter far below pulls the camera under / over the jet) and aims between the two sight lines, so the jet and the threat both stay in frame (defence drills) |
| `'top'` | straight down, north up; pan and zoom only; `distance` = height (default 90 km) |
| `'cockpit'` | from the jet's cockpit along its full attitude (own jet hidden); drag to look around, double-click to reset |

| Method | |
|---|---|
| `setMode(mode, { focus?, lookAt?, distance? (m), bearingDeg?, elevationDeg?, instant? })` | chase default distance 88 m, straight behind; `bearingDeg` turns the view right of the heading, `elevationDeg` sets the height above the jet. The ground-attack pages use `chaseAttackJet(rig, id)` (`attack/chase.ts`) |
| `focusOn(idOrPointM \| null, { distance?, instant? })` | works before the entity's first frame (distance applied when it resolves) |
| `frame(targets, { follow = true, padding = 1.25, headingDeg?, elevationDeg?, minRadius = 3000, fit = 'sphere', instant? })` | fit a group; with `follow` it tracks the group centre and zooms out as it spreads until the user zooms. `fit: 'viewport'` fits the group's real extent seen from that heading / elevation against both fields of view, so a long, flat group (shooter → target) fills a wide viewport instead of a bounding sphere against the narrow one |
| `setView({ headingDeg?, elevationDeg?, distance? }, instant?)` | heading = compass direction the camera looks toward |
| `setInteractive(on)`, `isInteractive`, `setAutoOrbit(degPerS)` | see above |
| `mode`, `focusId`, `setSource(src)`, `distanceTo(pointM)`, `dispose()` | |

Pure helpers (tested): `orbitBasis(headingDeg, elevationDeg, fwd, right, up)` (camera basis for an orbit
view) and `fitDistance(n, pointAt, fwd, right, up, tanH, tanV, pad, minDist)` (distance that fits points
offset from a centre inside the view).

---

## ForwardView (`forwardView.ts`, see-through HUDs)

A second camera at the pilot's eye along the HUD boresight, rendered into a small render target (192 × 192 by
default, every 3rd call), read back and copied in colour into `image`, a 2D canvas a HUD display draws under its
symbology. It uses `SideView` in screen colours, while the Shkval TV takes linear values. The page gives the pose in the frame its HUD draws in, the
HUD's vertical field of view and where the boresight sits on the glass; `placeBoresight` puts it there with the
camera's view offset, exact at any bank.

```ts
const hudCam = new ForwardView(stage, { width: 224, height: 168, near: 0.0005, hidden: () => scene.hudHidden() });
hudCam.fitTo(hudCanvas);                                    // picture shape = the glass it is drawn on
hudCam.render(eyePos, quaternion, vFovDeg, boreX, boreY);   // scene units; camera looks down its −z
hud.draw(state, hudCam.image);
hudCam.dispose();
```

HUD displays stretch `image` over their whole canvas, so the picture must have the canvas's shape or the world
behind the symbology is distorted. `fitTo(el)` (no-op while `el` has no size) and `setAspect(width / height)`
reshape the render target at about the same pixel count (`pictureSize(area, aspect)`, held to 1:4 .. 4:1); `width`
and `height` give the current size. Every HUD page calls `fitTo(hudCanvas)` before `render`.

| HUD | Pose | Field of view | Boresight | Hidden |
|---|---|---|---|---|
| Su-25T ИЛС (Strike, CAS) | heading, pitch, no roll (`orientationQuaternion`) | 26° wide (`vFovDeg`) | 0.42 down | `AttackScene.tvHidden()` + trail |
| Landing HUD (Pattern & landing) | `FlightOpsScene.cockpitPose` (bank included) | 26° tall | `hudBoresight(state)` | `FlightOpsScene.hudHidden()`, near 0.5 m |
| Gun sight (Merge & guns strip) | flight path forward, lift vector up (the sight's frame) | 18° tall | 0.32 down | own jet (`TacticalScene.entityObject`), `BfmAids.hudHidden()`, clouds |

The Merge Cockpit camera still draws its overlay sight over the main 3D view.

## Models (`jets.ts`)

- `new JetMesh(id, side: 'blue' | 'red' | 'neutral', stage.palette)`: a Group built in **metres**
  (nose → −z). Put it in the scene with `jet.scale.setScalar(0.001)` for true size. `setSweep(deg)`
  (F-14; 20 spread … 68 swept), `setSide()`, `setMaterial(m)`, `lengthM`. Geometry and materials are
  shared: do not dispose them yourself (the Stage does).
- Silhouettes: Su-27/J-11A (twin fins on booms, long stinger, ogival LERX), Su-33 (+ canards), MiG-29S
  (canted fins on the nacelles, long LERX), F-15C (shoulder wing, box intakes, twin fins), F/A-18C
  (20° canted fins forward of the stabs, long LEX), F-16C (single fin, bubble canopy, chin intake,
  anhedral stabs), F-14B (swing wings, glove, beaver tail, wide nacelles), JF-17 (side intakes, single
  tall fin), M-2000C (tailless delta, shock cones). Materials per side: body (side colour lightened),
  fins (side colour), canopy tint, dark nozzles/intakes, red/green nav lights.
- `jet.setConfig({ gear?, flaps?, speedbrake?, hook?, fold? })`: configurable parts, each position 0..1 (clamped;
  missing or non-finite values keep the previous one). Every jet has landing gear (nose + two mains,
  strut and wheel, a door beside each bay; the nose leg swings forward, the mains aft) and a
  speedbrake; all but the M-2000C have trailing-edge flaps (up to 25-40°; F-16C and Flankers:
  flaperons). Speedbrakes: Hornet dorsal between the fins, Eagle and Flankers dorsal behind the
  canopy, Viper split petals beside the nozzle, MiG-29 upper and lower petals on the tail cone,
  F-14 upper and lower between the tails, JF-17 side plates on the rear fuselage, Mirage small
  upper and lower plates at each wing root. The M-2000C gets no flap part (DCS has no flap control
  for it: elevons and automatic slats). F-14 flaps sit on the outer wing at the 20° reference sweep
  and hide while `setSweep()` is above it. The carrier jets (F/A-18C, F-14B, Su-33) have a tailhook part: an arm under
  the tail, 84 % of the length back, swinging `HOOK_DOWN_DEG` (35°) down by `hook`. Hinge positions are simplified, not
  measured. Simple low-poly plates in the shared materials, geometry cached per type like the swing
  wing. Default config is gear up, flaps up, speedbrake in, hook stowed, and parts at 0 are hidden, so BVR pages
  see the unchanged clean jet. Read back with `jet.config`, `jet.configParts` (which parts exist)
  and `jet.groundClearanceM` (model origin above the wheel contact line with the gear down, metres).
- `fold`: 0 spread (default), 1 parked. `hasWingFold(id)` / `jet.configParts.fold` indicate support.
  The Su-33 raises its outer wings, their pylons, tip rails and lights, and the outer tailplanes. The canards,
  inner pylons and fins stay fixed. The F/A-18C raises the panels outboard of its pylons with the rails and tip
  stores attached. Approximate deck widths: [Su-33, 7.4 m](../../scripts/assets/painted/notes/su33.json) and
  [F/A-18C, 8.38 m](../../scripts/assets/painted/notes/fa18c.json); see the linked photo and dimension references.
  The file interpolates hinge rotation, the lightweight `model.folded` silhouette switches at 0.5.
- `getJetModel(id)` (`model.parts` holds the part list), `JET_DIMENSIONS`, `jetMaterials(palette, side)`,
  `f14SweepForMach(mach)`.
- `createMissileMesh(missileId, palette)`: sized from `MISSILES[id].lengthM/diameterM` (AIM-54 is
  fat, R-27 has butterfly wings, R-77 short strakes + grid-like tail, IR missiles canards).
  `getMissileGeometry(id)`, `smokeDensity(id)`.

## Flight ops (`flightOps/`)

The airfield pattern and approach view (issue #19), in the runway frame of `src/sim/flightOps/types.ts`:
metres, origin at the landing threshold centreline, x east, y up, z south, landing toward −z.

- **Render scale.** The global 1 unit = 1 km stays (the Environment is built for it). Runway and
  overlay live in `scene.root`, a Group scaled by 0.001, so they are authored in metres; add
  page-specific objects there in metres too. The jet is true size in the chase and cockpit views and
  gets a screen-size floor (`boostPx`, default 56 px) in the side and tower views. The scene lowers
  the Stage camera near plane to 0.5 m (cockpit view) and restores it on dispose.
- `new FlightOpsScene(stage, aircraft: FlightOpsJetId, { camera?, side?, boostPx?, glideDeg?,
  aimPointM?, lengthM?, vTolDeg?, hTolDeg?, minHalfM? })`: switches the Environment to land without
  the grid, with sparse cumulus at 2600 m and a light cloud shadow, adds the runway with its airfield, the approach overlay and a `JetMesh`.
  Budget at the ship or airfield: about 120 draw calls and 180 000 triangles with parked jets close by.
  - `update(state: FlightOpsState)`: places the jet (`pos.y` = wheel height above the runway, 0 = on
    the runway gear down), applies heading / pitch / bank and `setConfig(gearPos, flapPos,
    speedbrakePos, hookPos ?? 0)`; swaps the jet if `state.aircraft` changed. Catapult steam follows the ship;
    touchdown smoke uses `touchdown.t`. A crash stops the clock and holds a representative impact or splash.
  - `setCamera('chase' | 'side' | 'tower' | 'lso' | 'cockpit' | 'deck' | 'wing' | 'receiver')`: chase = behind the jet on its heading, 9 m
    high and 7 m left, looking between the jet and the aim point while the runway is ahead (so the
    jet sits low right and the runway stays visible on final) and along the heading otherwise;
    side = abeam from the east looking west, framing the jet and the aim point so the glide path reads
    as a line (approach runs left to right); tower = fixed beside the runway past the aim point,
    looking at the jet; cockpit = eye in the jet, jet hidden. Camera runs at `FramePriority.camera`.
  - `setNavTarget({ x, z } | null, label?)`: steer-point marker on the ground in runway-frame metres:
    a 180 m ring with a cross, a 1200 m pillar (screen-space lines, readable from 40 km) and an
    optional label (`Note`) at its top; `null` hides it. Sizes are display choices.
  - Range: the Stage far plane (2000 km) and the Environment haze (130 km) already cover an RTB start
    40 km out at 4000 m; nothing to configure.
  - `setApproach({ glideDeg?, aimPointM?, ... })` (moves the painted aim blocks too),
    `setAircraft(id)`, `dispose()` (runway, overlay, frame subscription; the Stage stays yours).
  - `scene.overlay`, `scene.runway`, `scene.jet`, `scene.root` are public.
  - Carrier (#26): `setCarrier(shipId | null)` adds a `CarrierMesh` to `root`, hides the runway, switches the
    Environment to sea, and moves the overlay into `scene.landing` (a group at the ramp at deck height, turned
    to the landing heading) with the ship's glide angle, the hook aim point (`aimPointU`) and a 1.5 nm corridor
    (`CARRIER_CORRIDOR_M`). `update(state)` then places the ship from `state.ship`, drives its landing aid
    from `state.lso.ball` and moves `landing` with it: pass trail and gate points in that frame (x = v right of
    the axis, y = height above the deck, z = −u). `null` restores the airfield geometry (the last
    `setApproach` values). Side and chase frame the jet and the hook aim point along the landing heading.
  - Camera `'lso'`: eye on the LSO platform (`LSO_EYE`, landing frame u 18 m, v −24 m, 3 m above the deck,
    display choice) looking at the jet up the groove, no smoothing (the platform moves with the ship), jet
    screen-size floor 24 px. The field of view narrows with range to frame about 90 m around the jet (down to
    6°); other views restore the Stage FOV, and so does `dispose()`. `'tower'` at sea shows the LSO view and `'lso'` on the airfield shows the tower.
  - Deck launch (#27): on a ship start with `state.launch` the scene adds a `LaunchDeck` to the `CarrierMesh` and
    drives it each `update`. It remembers the ship-frame spot the jet was held on: the side view frames that spot
    and the jet along the ship's heading. Camera `'deck'` is the shooter's view: on the deck `DECK_EYE` ahead of
    and beside the held jet (ahead 8 m, outboard 26 m, 3 m up; display choice: far enough abeam that the raised
    jet-blast deflector reads behind the tail), looking at the jet, no smoothing, the field of view narrowing with range to about 45 m around the jet. Without a launch `'deck'`
    shows the chase view.
  - Tail hook: `state.hookPos` drives the `JetMesh` hook part (`setConfig({ hook })`, carrier jets only; hidden when
    stowed or when the state has no hook).
  - Air-to-air refuelling (#28): `setTanker(tankerId | null)` adds a `TankerMesh` to `root` (world metres), hides
    the runway and the approach overlay; `null` removes it. With `state.aar`, `update(state)` places the jet with
    its model origin on the sim reference (no ground-clearance offset), draws a probe rod on probe jets (out by
    `aar.probePos`, tip at the data's `contactPointM`), and drives the tanker; while connected the basket or boom
    nozzle rides on the drawn tip. Cameras `'wing'` (under the tanker's wing outboard of the hose pod, or beside the
    rear fuselage on a boom tanker, `WING_EYE`, looking at the receiver) and `'receiver'` (`RECEIVER_EYE`: 14 m
    behind the receiver's tail, 4.5 m up, in line with the probe tip, looking at the basket or boom nozzle); both
    ride with the tanker without smoothing and fall back to `'chase'` without a tanker. Chase looks between the jet
    and the tanker while the tanker is ahead. Display choices.
- `TankerMesh(shared, palette, tankerId, { onReady? })` (`flightOps/tanker.ts`, #28): the IL-78M, KC-135, KC-135 MPRS
  and KC-130, local x right, y up, z aft. The airframe is an exterior file drawn by `AssetVisual` (`il78m`, `kc135` for
  both KC-135s, `kc130`; made by `scripts/assets/source/aircraft/tankers/`); the simple shapes of `TANKER_LAYOUT` stand in
  while it loads and when it fails. `flightOps/tankerModel.ts` (`bindTankerModel(content, tanker)`) reads the file's
  nodes by their `fox3_drive`: `hose` (where the hose leaves a pod), `boom` and `boom.inner`, `pods` (MPRS only),
  `propeller`. The sim owns the geometry: the file is moved until its hose exit is `drogue.pod` or its boom hinge is
  `boom.pivot`, and `tankerModel.test.ts` checks that no receiver touches the airframe. `airframe` banks with
  `aar.tankerBank` and carries the boom; `rig` (hose, basket, stand-in boom) stays in the sim's level tanker frame. The
  hose runs from the pod to the basket (`basketRest`, or the drawn tip when connected) as a tube
  (`flightOps/hose.ts`) with a thin screen-space line in its core for the far view; on the IL-78M it carries the UPAZ
  colour bands painted by distance from the cone (caution / ok / warning tokens), so the band at the pod exit is the
  band the pilot reads. The basket is `flightOps/basket.ts`. The boom nozzle follows `aar.boom` (elevation, azimuth,
  extension): the hinge turns and the inner tube slides. Propellers turn with the distance flown.
  `update(aar, tip?)`, `toWorld(v)`, `toFrame(p)`, `dispose()`. Pure helpers: `TANKER_LAYOUT`, `tankerLocal(v)`,
  `rollPoint(v, bankRad)`, `hosePoints(pod, basket, n, sagM)`, `hoseMarkAt(bands, fromConeM)`, `bandStripes(band)`.
  Drawing values; no hose or boom mechanics.
- `CarrierMesh(palette, shipId, targetWire = 3, { atmosphere?, sun?, onReady? })`: the ship in ship-local metres
  (origin at the ramp at sea level, x starboard, −z forward) from `SHIPS` / `SHIP_HULL`: the shape from
  `carrierShape.ts` (`shipShape(id, outline)`: flared hull with a boot stripe, deck-edge walkways, lifts, stepped island
  with windows, masts and radars, vehicles, ship number; recognition level, one mesh per colour, under 6000
  triangles), a worn deck (plates, stains, tyre streaks down the landing area), parked jets (`parkingSpots(id)`, tested
  clear of the landing area, the runs and the shooter camera), sun shadows of all of it on the deck
  (`deckShadows`, needs `sun`), landing-area paint (caution edge lines, dashed centreline, ramp line, wires with the target
  wire in the ok token), the Kuznetsov ski-jump, and the landing aid on the port side abeam the wires: IFLOLS
  panel with green datum bars, the amber ball (red in the red low cells), red waveoff and green cut lights, or
  the Luna-3 colour light, and a foam wake astern on the sea (`flightOps:wake`: sea colour toward the missile
  token, widening and fading over `WAKE.lengthM`, per-vertex alpha, no depth write, polygon offset). `place({ x, z, heading })`, `setBall(ball | null)`, `dispose()`. Drawing values,
  not ship plans. Pure helpers: `deckOutline(id)` (ship frame a, c), `landingPaint(ship, targetWire)`
  (`DeckStrip[]` in the landing frame), `landingLocal(u, v, angledDeg)`, `shipLocal(a, c)`,
  `shipToLanding(a, c, angledDeg)`, `lensCell(ball)`, `wakeStrip(id)` (wake cross-sections astern: a, half-width, alpha). The Kuznetsov ski-jump follows the sim: the last `RAMP_M`
  (25 m) of the bow rise on `skiJumpProfile()` to `RAMP_DEG` (12°) at the lip, wide enough for every launch position.
- `LaunchDeck(palette, shipId)` (`flightOps/launchDeck.ts`, #27): deck-launch furniture in ship-local metres, a
  child of `CarrierMesh`. CVN: four catapult tracks at `STATION_C` (cats 1–2 on the bow, 3–4 on the waist), a
  shuttle under the nose of the jet on the active catapult (it rides the stroke), and a jet-blast deflector per
  catapult, hinged at its forward edge, raised behind the held jet. Kuznetsov: launch positions 1–3 (a bar across,
  1–3 tick marks, a dashed lead line to the ramp) and two deck stoppers in front of the main wheels that drop at the
  release. `update(launch | null, { a, c } | null, jetLengthM, t)`, `dispose()`. Pure helpers:
  `skiJumpHeight(into)`, `skiJumpProfile(n)`, `catTracks(id)`, `launchPositions(id)` (runs from the launch data),
  `jbdRaise(launch, t)` (0..1 over `JBD.raiseS` from the start, down after the stroke), `stoppersUp(launch)`.
  Drawing values; the motion comes from the sim.
- `StepSmoother`: the sim runs in fixed 1/60 s steps. `remember(state)` before each step and `at(state, k)` give the
  state `k` of the way between the last two steps, which is what the page passes to `update()` and `cockpitPose()`, so
  the picture moves evenly on 120, 144 and 165 Hz screens. The sim state, scoring and page numbers stay untouched.
- `ApproachOverlay(stage.shared, palette, opts)`: translucent glide corridor from the aim point back
  `lengthM` (default 4 nm) with rails and 1 nm frames, the dashed glide-path line, the extended
  centreline, the aim-point ring. Corridor half-angles `vTolDeg` / `hTolDeg` (defaults 0.7° / 1.5°)
  are display choices, not DCS numbers: pass the lesson's scoring tolerances.
  `setGates([{ id, pos, radiusM, state: 'pending' | 'ok' | 'miss', headingRad? }])` draws a ring
  across the flight direction plus a drop line (sym / ok / warning tokens).
  `pushTrail(pos, level: 0 | 1 | 2)` appends to the flown trail (ok / caution / warning; points closer
  than `minTrailSpacingM`, default 2 m, are skipped), `clearTrail()`, `setGeometry(opts)`,
  `setCorridorVisible(on)`. `glidePoint(d, glideDeg, aimPointM)` gives the glide-path point `d` m
  before the aim point.
- `Airfield(palette, { lengthM, widthM, atmosphere?, sun?, parked, onReady? })` (`flightOps/airfield.ts`): what stands
  around the runway: parallel taxiway, apron, hangars, buildings, control tower behind the Tower camera, fuel tanks,
  windsock, distance boards, five parked jets and woods, with sun shadows. A made-up airfield; everything big is west
  of the runway, off the side camera's view and the approach (tested). `FlightOpsScene` adds it to the runway.
- `ParkedJets(aircraft, spots, palette, shadowMaterial | null, onReady?)`: one fleet jet drawn many times (instanced),
  gear down. `setNear(on)`: the detailed exterior within `PARKED_DETAIL_M`, else (and for the shadows) the procedural
  airframe. At ship deck height, folding types are parked folded at both distances and in the shadow.
  The detailed deck instances are grouped by row so a launch camera can cull the row behind it.
  Airfield parking and the lesson aircraft, including at the launch station, stay spread.
- `castShadow.ts`: hard sun shadows on one flat surface without a shadow map. `takesShadows(material, 'ground' | 'deck')`
  marks a surface (stencil), `shadowMaterial(color, on)` draws only there and never twice, and
  `flattenAlongSun(sun, y, lift)` is the matrix that presses a shape onto it. `FlightOpsScene` draws the lesson's jet a
  second time so: its shadow falls on the deck, the runway, the fields or the sea along the sun ray and thins out by
  300 m. Passes without a stencil buffer must hide these copies (`hudHidden()` does).
- `RunwayMesh(palette, { lengthM?, widthM?, aimPointM?, atmosphere? })`: asphalt (default `RUNWAY` 2500 x 45 m),
  a mown-grass infield in the world's pasture tone (with `atmosphere`, all of it fades into the haze like the ground), and generic simplified paint (edge lines, threshold bars at both ends, centreline
  dashes, touchdown-zone bars, aiming-point blocks at the lesson's aim point); `setAimPoint(m)`.
  `runwayMarkings(L, W, aim)` returns the paint rectangles.
- Harness: `sandbox/flight-ops.html?cam=side|chase|tower|cockpit&ac=<any FighterId>&d=1400&alt=<m>&gear=1&flaps=1&brake=0&sweep=<deg>&nav=x,z&navlabel=WP1&fly=1`;
  `inspect=1` gives a close three-quarter view of the true-size jet to check the moving parts. `ship=cvn|kuznetsov`
  puts the jet in the groove of a steaming carrier (sea, wake, hook down by `hook=0..1`, `d` from the hook aim point,
  default 600 m; cameras chase, side, lso, cockpit).

## BfmAids (`bfmAids.ts`, close-combat lessons)

`new BfmAids(stage, world, { me, bandit, layers?, pursuit? })` draws WVR teaching aids over a live World (next
to a WorldView). Reads the sim, never changes it; disposed with the Stage (or `dispose()`).

| Layer | Default | |
|---|---|---|
| `tracers` | on | a short fading streak per sim `tracer` event (bullet path, 1.4 s) |
| `liftVector` | on | arrow from the player's jet along `liftVector()` (drawn over the jet) |
| `turnCircles` | on | both jets' current turn circles (load factor + gravity), projected on the ground, side colours, centre cross |
| `planeOfMotion` | on | the bandit's 3D turn circle: dashed rim, a narrow band fading inward and short spokes (`PLANE_BAND`). Never a filled disc: seen from near his plane it would tint half the view |
| `pursuit` | on | line of sight player → bandit and the player's velocity vector, coloured by `pursuit()`: lead `--caution`, pure `--ok`, lag `--datalink`, null dim |
| `hits` | on | sparks at the target on `gun-hit` |

`setLayer(k, on)`, `setLayers({...})`, `layers`, `setWorld(world, { me, bandit }?)` (retry: clears tracers and
sparks), `tracerCount`. Pure helper: `turnCircle(ac) → { centre, radius, n, u } | null` (null when nearly
straight, radius over 25 km). Tracer lines stay on the teaching layer; hot tips and hit sparks use the effect batch.

## Low-level pieces (for page-specific symbology)

- `ContactShadows(capacity = 96)` (`contactShadows.ts`): an InstancedMesh of soft ground-aligned ellipses in metres
  (add under a 0.001-scaled root). `sync(groundUnits, sunDir)` for vehicles, or `put(i, x, y, z, heading,
  halfWidth, halfLength, alpha)` then `show(n)` for anything else; `SHADOW_LIFT_M` (0.35 m) keeps it clear of the
  surface under the log depth buffer.
- `LineBatch(stage.shared, { capacity?, depthTest?, additive?, renderOrder? })`: one draw call of
  screen-space thick lines. `reset()`, `seg(ax..bz, r,g,b,a, r2,g2,b2,a2, widthPx, dashPx, flowPxPerS,
  fill)`, `line(aUnits, bUnits, style)`, `polyline(points, style, closed?)`, `commit()`. Positions in
  km units (local space of the batch). Dashes are in screen px and can flow.
- `SymbolLayer(stage.shared, { capacity?, additive?, depthTest? })`: point symbols with crisp SDF
  shapes (`Shape.ring | ringDash | box | boxFill | diamond | dot | cross | brackets | triangle | glow |
  puff`). `reset()`, `put(x, y, z, shape, sizePx, color, alpha, worldSizeUnits?)`, `commit()`.
- `Tag`, `Note`: CSS2D labels (add to `stage.labels`).
- `RibbonGeometry` + `createRibbonMaterial` + `Trail`: time-stamped camera-facing ribbons. Live `track()`
  ignores a repeated timestamp at buffer precision and clears on rewind. For replay, `push()` the recording
  once, then call `setVisible()` with the sample index and interpolated head at the requested time.
- Custom `ShaderMaterial`s must support the logarithmic depth buffer: start shaders with
  `VERT_PRELUDE` / `FRAG_PRELUDE` and end `main()` with `VERT_END` / `FRAG_END` (built-in three
  materials need nothing).
- `ORDER` render-order bands, `toUnits`, `toMetres`, `mToUnits`, `orientationQuaternion(heading,
  pitch, roll)` (+roll = right wing down), `headingQuaternion`, `pxPerUnitAt` (pass `stage.viewFov`), `boostedScale`,
  `lerpAngle`, `readPalette()`, `sideColor(palette, side)`.

---

## Gotchas

- **Metres in, km in the scene.** Kit APIs take sim metres; your own scene objects are km units.
- **The container needs a height.** The Stage fills it; a 0-height container gives a 0-height canvas.
- **`camera.fov` is not the field on screen.** On a viewport wider than `maxViewAspect` the Stage zooms the
  camera; pixel maths and fits use `stage.viewFov` (or `camera.getEffectiveFOV()`). Do not set `camera.zoom`.
- **Order in the frame:** sim (0) → views sync (100) → camera (200) → views late pass: scale boost,
  labels, symbology (300) → environment (400) → render. Register your sim step at the default priority.
- **Pause vs time scale.** `stage.pause()` stops the loop (reduced motion); pausing the sim is your time
  scale. On-demand renders pass `dt = 0`; guard `world.step` with `if (dt > 0)`.
- **Offscreen.** With the default `autoPause: true` your `onFrame` sim step stops while the viewport is
  scrolled away (fine for labs; the scene simply waits). If the sim must keep running (a live fight,
  a timed drill), pass `autoPause: 'render'`: the loop keeps stepping and only the drawing is skipped.
- **Phones and the wheel.** An interactive CameraRig owns touch drags and the wheel over the canvas.
  For a decorative view inside a scrolling page use `interactive: false`.
- **Truth.** With `observer` set and `truth: false`, enemy jets disappear and only track markers show,
  the teaching view of "what your radar believes". Keep `truth` on when you want the dashed estimate →
  truth error lines.
- **Picking** is screen space; use `stage.onTap()` so orbit drags do not select.
- **Tags declutter** automatically, along with annotations added through `registerLabel`. Selected aircraft have first priority; crowded labels move nearby or hide until space is available. Text refreshes at ~8 Hz; layout follows the camera every frame.
- **Replay needs a roster**: `new ReplayView(stage, { frames: world.recording, world })` is the easy way.
- **Pre-rolling a sim** before the first frame: call `view.syncNow()` after each `world.step()` or
  trails start empty.
- **Historical procedural-model performance baseline** (not remeasured for exterior assets; M4 Max, DPR 2, 10 jets + 20 missiles + chaff, every layer): 120 fps, ~190 draw calls,
  kit JS ≈ 0.35 ms per frame, no per-frame allocations in the hot paths.

## Terrain (`terrain/`)

Reusable synthetic scenery for upcoming air-to-ground lessons. Import from `src/render/terrain`
(the top-level render barrel does not re-export it). It is a gameplay backdrop, not a geographic
map or a model of real sensor/weapon internals. No changes to `World` or existing pages are required.

```ts
import { Group } from 'three';
import { createHeightField, heightAt, TerrainMesh, TerrainProps } from './terrain';

const field = createHeightField({ seed: 17 });
field.flatten(0, 0, 220, heightAt(field, 0, 0)); // prepare all pads before rendering
const root = new Group();
root.scale.setScalar(0.001); // authored in metres; Stage's scene uses kilometres
const terrain = new TerrainMesh(field, stage.palette);
const props = new TerrainProps(field, stage.palette);
root.add(terrain, props);
stage.scene.add(root);
terrain.setFocus(0, 0);
props.setFocus(0, 0); // use the pod's ground aim point when looking at a distant target
// On unmount: terrain.dispose(); props.dispose(); root.removeFromParent();
```

**Height field (`heightmap.ts`, pure, no three.js).** Metres throughout, origin at map centre,
x east / y up / z south. Seeded layered value noise combines broad valleys and folded ridges.

- `createHeightField(opts?: HeightFieldOptions): HeightField` accepts `seed` (default 1),
  `extentM` (number for a square or `{ x, z }`, default 40000 × 40000), `segments` (cells per axis,
  default 512, integer 2–2048), and `maxReliefM` (default 600; generated heights stay within
  0…maxReliefM, but need not reach the maximum). Zero relief produces level ground.
- `field.heights: Float64Array` contains `(segments + 1)²` row-major nodes;
  index = `rowZ * (segments + 1) + columnX`. `cellXM`, `cellZM`, `extentM`, `seed`, `segments`,
  `maxReliefM` and `flattenedAreas` are readable. Treat heights and metadata as read-only.
- `field.flatten(x, z, radiusM, heightM): void` guarantees the requested height throughout the
  disc, with a smooth collar outside it. To preserve bilinear sampling, the flat region extends
  by one grid-cell diagonal and blends over `max(radiusM * 0.25, 2 * max(cellXM, cellZM))`.
  `flattenedAreas` records `{ x, z, radiusM, heightM, outerRadiusM }`; interpolation can extend
  the outer transition by a cell. Later overlapping calls take precedence. Flatten before
  creating meshes/props; existing render objects are snapshots and must be rebuilt after edits.
- `heightAt(field, x, z): number` bilinearly samples the grid; out-of-bounds positions clamp to
  the nearest edge. `normalAt(field, x, z): { x, y, z }` returns an upward unit normal using
  finite differences (one-sided at the edges). `slopeAt(field, x, z): number` returns radians.
- `lineOfSight(field, from: TerrainPoint, to: TerrainPoint, stepM?: number): boolean` checks
  terrain clearance across the entire segment. Every crossed cell and its quadratic interior
  minimum are checked; `stepM` optionally adds subdivisions and cannot skip a ridge. Both
  endpoints must be above ground (tolerance 1e-7 m); a ray touching terrain returns false.
  Out-of-bounds endpoints return false because there is no confirmed coverage. Coincident and
  vertical segments are supported. Props do not occlude this query. Non-finite coordinates,
  invalid dimensions and nonpositive explicit steps throw `RangeError`.

**Mesh (`terrainMesh.ts`).** `new TerrainMesh(field, palette, opts?: TerrainMeshOptions)` extends
`Group`. Both render classes build in metres: put them under a 0.001-scaled root, as in flight ops.

- `chunkCells` defaults to 64 (positive multiple of 4). Partial chunks cover non-divisible grids.
  Three LODs sample every 1, 2 or 4 grid nodes; `lodDistancesM` defaults to `[3000, 10000]`,
  measured from focus to the nearest edge of each chunk (Low scales them by 0.53 and 0.6).
  `setFocus(x, z): void` switches LODs,
  building each needed geometry once and caching it. It does not own a loop or camera.
- `chunks: readonly TerrainChunk[]` exposes `xM`, `zM`, `widthM`, `depthM`, `mesh`, and
  `level` (0 = finest, 2 = coarsest) for diagnostics. Normals sampled from the common field
  keep shared edges lit consistently; perimeter skirts conceal gaps between different LODs.
- Shading uses `patchSurface` (kind `'terrain'`), the same land as the Environment's far ground
  so the map edge blends: field patchwork with hedges and crop rows, woods (more likely on slopes and high
  ground), bare soil from about 13° and rock from about 22° of slope. Flattened areas
  (`flattenedAreas`, up to 8) stay open farmland: no woods or scrub around targets. Hill shading draws the
  field's own normals 1.6 times steeper so gentle relief reads from altitude; heights, normals in the geometry,
  LOS and masking are untouched. `detail` (default true on High) adds derivative-filtered albedo and normal detail at
  about 40 m, 18 m and 2.5 m for pod views. Pass `atmosphere: stage.env.atmosphere` so the terrain shares the
  Stage's haze, sun, cloud shadows and colours; without it the terrain makes its own (default sun, no clouds).
  While mounted, the terrain registers its half extents on that atmosphere so the flat surface skips pixels
  under the tiles. It unregisters on disposal. Textures are owned by the Environment.
- `dispose(): void` is idempotent, frees every cached geometry and the shared material, and
  detaches the group. The caller owns Stage, lighting, environment and frame subscriptions.

**Props (`props.ts`).** `new TerrainProps(field, palette, opts?: TerrainPropsOptions)` extends
`Group`. Deterministic three-tree clumps, simple roofed buildings, and short terrain-following
access roads use `InstancedMesh`, sharing five geometries and materials across spatial batches.
All values below are drawing choices, not DCS facts.

- `seed` defaults to the field seed. `density` defaults to 1: attempts 8 tree clumps plus
  1 building/road site per square km on average; `0` produces no props. Placement rejection
  reduces the final count. `maxSites` (default 20000) caps attempts even at high density.
- `maxSlopeRad` defaults to 0.2 radians. Positions/footprints on steeper slopes or outside the
  extent are rejected. `includeFlattened` defaults to false: flatten discs and collars remain
  clear, including prop footprints. True permits scatter there; it does not force placement.
- `chunkSizeM` defaults to 2500. `setFocus(x, z): void` shows batches whose nearest edge is
  within `viewDistanceM` (default 3000; `Infinity` disables distance culling). Match the terrain
  focus to the pod aim point. Built-in instance bounds also allow camera frustum culling.
- `atmosphere` (optional, `stage.env.atmosphere`) fades props into the same haze as the terrain.
- `counts` reports instantiated `tree`, `trunk`, `building`, `roof`, and `road` counts over the
  whole field, including hidden batches. `dispose(): void` releases instance resources and
  each shared geometry/material exactly once, and detaches the group.

**Limits and budget.** The default grid is about 78 m between height samples and 2.1 MB of
height data. Close-view texture variation is visual only. Mesh triangles approximate the
bilinear field; coarser distant LODs can differ in height and switch visibly. Skirts hide cracks,
not transitions. Small prop foundations and road strips are decorative approximations on that
surface; they are not terrain collision geometry. Props are culled by whole batches without
cross-fading. The finite 40 km map does not stream or wrap. For a small detailed target region,
use a smaller extent at the same grid resolution. Increase budgets deliberately for phones:
64 default chunks, lazy LOD caching, five shared prop geometries, bounded scatter, focus culling,
and no runtime regeneration are the default tradeoffs. Physical-device frame rates remain to be
measured by the consuming page, especially with a second pod viewport.

**Harness.** `/sandbox/terrain.html?seed=17&focus=0,0` provides free orbit, pan and dolly,
a flat target pad, an overview, a ground-detail view and a 23× optical zoom toggle. Optional
`view=close`, `zoom=23`, `density=<multiplier>` and `cockpit=us|ru` support screenshot checks.
The focus param is `x,z` in metres, clamped inside the map; panning updates terrain/prop focus.
The HUD reports chunk LOD counts, draw calls and triangles. It caps DPR at 1.5 and cleans up
controls, listeners, frame subscription, terrain, props and Stage on page hide or hot reload.

## Attack scene (`attack/`)

Ground-attack kit for the Su-25T pages. Import from `src/render/attack`. Game level only (AGENTS.md rule 1).

```ts
const field = createAttackField({ seed: 25, pads: [{ x: 0, z: 0, radiusM: 900 }] }); // flattened target area
world.terrain = terrainHook(field);          // AttackScene also installs it
const view = new WorldView(stage, world, { units: 'metric' });
const scene = new AttackScene(stage, world, view, { field, shooterId: me.id });
const tv = new ShkvalTv(stage, { hidden: () => scene.tvHidden() });
stage.onFrame(() => { if (sh.on) tv.render(me.pos, shkvalDir(me), shkvalFovDeg(sh.zoom).v); }, { priority: FramePriority.env + 50 });
itDisplay.draw(state, tv.image);
```

- `createAttackField(opts)`: `createHeightField` (seed 25, 44 km, 512 cells, 380 m relief by default) with each pad
  flattened at its own height. `terrainHook(field)` → `TerrainHook` for `world.terrain`: `heightAt`, and
  `lineOfSight` with end points lifted `LOS_LIFT_M` (2 m) above the ground, because the height-field query treats a
  ray touching the terrain as blocked while ground units sit on it; end points are clamped inside the map.
- `AttackScene(stage, world, view | null, { field, shooterId?, layers?, propDensity? })`: switches the Environment
  to land with a sparse cumulus deck at 4600 m (well above the attack jets, light shadow), TerrainMesh and
  TerrainProps sharing the Stage's atmosphere (focus follows the Shkval aim point), soft contact shadows under
  every ground unit (`ContactShadows`, one instanced draw call: an ellipse a little longer than the vehicle, pushed
  away from the sun, a darker scorch under wrecks; drawn in the TV too, so vehicles stay separable from the ground;
  pure helper `contactShadow(unit, sun)`), `GroundUnitLayer` (low-poly tank, APC, truck, bunker, building,
  SAM launcher, AAA; scale follows `sizeM`, charred when dead), A-G weapons in flight (missile, rocket and bomb
  bodies, Vikhr and rocket smoke, gun tracers, a glow at each head), impacts from `ag-impact` events
  (bursts, dust, up to 64 surface stains for 45 seconds, continuing fire on destroyed units), and, for the shooter:
  the laser line jet → aim point while ЛД is on,
  the Shkval field-of-view cone and footprint, and the lock gimbal shell (±35°, +15..−85°, 5 km). Layers
  (`setLayer`): `laser`, `fov`, `gimbal` (off by default), `markers` (screen-size unit diamonds, lock brackets,
  stabilised point cross; unit diamonds take the side colour, `sideColor(palette, side)`), `smoke`, `marks` (the
  `MarkLayer`, below) and `friendlies` (markers over blue units; both default on). `setWorld(world)` after a restart
  (also resets the mark layer and re-samples the geometry); `tvHidden()` lists what the TV pass hides (the overlay,
  the mark layer's `truth` group, the WorldView group with the own jet and tags, clouds). `dispose()` frees everything.
- `scene.setGeometry({ ip?, target?, attackHeadingDeg?: [fromDeg, toDeg] } | null)`: attack geometry on the ground
  in the overlay (so never in the TV): a 300 m ring and a triangle at the IP, a 150 m cross and a cross symbol at the
  target, and the wedge of allowed final attack headings drawn on the approach side of the target (dashed radials
  from 400 m to `WEDGE_LENGTH_M` = 8 km and an arc; headings clockwise from `fromDeg` to `toDeg`, so `[330, 30]`
  crosses north). Ground heights are sampled once per call. `approachBearingsDeg(from, to, step)` is the pure
  helper (a jet on heading h comes from bearing h + 180).
- `MarkLayer(shared, palette, show?, stage?)` (a `Group`, owned by `AttackScene` as `scene.markLayer`, also usable alone):
  draws `world.marks` with `sync(world)` or a recorded frame's `marks` with `syncFrame(frame)` (age counts from the
  first frame that showed the mark; seeking back resets). Game-level look only:
  - Smoke: a column of `SMOKE_PUFFS` (28) camera-facing puffs in one instanced draw call, rising to `SMOKE_TOP_M`
    (95 m) over `SMOKE_RISE_S` (14 s), widening from 7 to 37 m and leaning downwind (direction from the mark id).
    The column builds up over the first 14 s. Colours come from tokens (`smokeColours`: white from `--missile`,
    orange `--caution`, red `--warning`, green `--ok`). AttackScene passes the Stage for soft depth and sunlight.
    Standalone layers without a Stage draw in their parent. There is no screen-size floor, so
    the Shkval TV shows it at any zoom; white smoke reads bright against the ground in the grey picture.
  - Laser spot: a glow, ring and dot in `--warning`, drawn over the terrain, in `truth` (hidden in the TV: the
    Su-25T has no laser spot tracker).
  - IR pointer: a line from the owner unit to the spot and a glow in `--ok`, in `truth`, off by default (NVG only).
  - `show` / `setLayer('smoke' | 'laser' | 'ir', on)`; ended marks fade out over `MARK_FADE_S` (4 s) and are then
    skipped; `reset()`; `puffCount`; `dispose()`. No per-frame allocation.
- `ShkvalTv(stage, { width = 320, height = 240, every = 2, hidden })`: a PerspectiveCamera at the jet along the
  sight line with the zoom's vertical field of view renders the Stage scene into a WebGLRenderTarget every
  `every`-th call, reads it back and writes a black-and-white picture (`tvLut`: sRGB transfer and a contrast
  stretch; `toGreyImage` flips GL rows) into `image` (a 2D canvas). The sky dome is moved to the TV camera for the
  pass and restored. Cost: one small extra render and a 300 KB read-back every other frame.

Pure helpers (tested in `attack.test.ts`): `createAttackField`, `terrainHook`, `tvLut`, `toGreyImage`, `unitModelScale`,
`smokePuff`, `markFade`, `approachBearingsDeg`. Harness: `sandbox/render-marks.html` (`?cam=target|close|jet`,
`&t=<pre-roll s>`, `&ir=1`): Su-25T, blue and red units, white and orange smoke, a laser spot, an IR pointer, the
attack geometry and the Shkval TV picture.

## ATFLIR page-local 3D view

`src/pages/atflir/display.ts` owns `PodView`: a kilometre-scale three.js scene, stabilized perspective pod
camera, orbitable overview camera, crisp overlay and 30 Hz visual loop. `range.ts` builds original
metre-scale batched depot geometry and uses `AssetVisual('truck')` with a procedural fallback. Owned
textures/materials are disposed with the range; cached model resources remain owned by AssetVisual.
The range root scales by 0.001. `camera.ts` maps lesson coordinates and acquired truck centres to the
pod line of sight. These camera fields of view are teaching choices, not ATFLIR specifications.

`sensorFilter.ts` renders to a sized HDR target, then applies artistic grayscale IR/polarity and optional
green phosphor, highlight softness, grain and vignette. Text stays in a separate canvas. Overview always
uses unfiltered color. `rangeWorld.ts` puts the overview into the shared world: an `Environment` (its constructor takes
any `EnvironmentHost`, not only a Stage) with sky, fields, haze and clouds, the depot's sun with its shadow map, and
`Woods` (`src/render/woods.ts`: instanced conifers, also used by the airfield) clear of fence and roads
(`rangeTrees()`). The pod picture never sees it: it keeps the range's own ground, hills and light
(`AtflirRange.setBareGround`). Resize includes DPR (capped 1.5); offscreen/hidden pages skip drawing, reduced-motion
users get immediate camera changes and static grain. Unmount cancels RAF and disconnects observers,
controls, context listeners and all owned GPU resources. No World simulation is run by this page.

### ATFLIR delivery visuals

`src/render/attack/deliveryVisual.ts` attaches the existing original `gbu12.glb` through `AssetVisual`,
with a procedural fallback and a four-times visibility scale. It follows the page-local delivery
phase/countdown, draws an illustrative trail, and places hit/miss effects at distinct scripted points.
These visuals do not determine the lesson result or model ballistics/damage. Each pod/range view owns
and disposes its effect geometry/materials and asset handle. The upper view follows the bomb by default;
Range camera restores orbit controls. Reset removes both flight and impact visuals. ATFLIR and JDAM have
no Stage depth texture: their local scene draws the shared billow batch with ordinary depth testing. After the
countdown ends, impact age uses the view delta (zero holds, camera snap and resize do not advance it).

The shared `DeliveryVisualState` is structural and does not import page logic. GBU-38 visuals use the
released-target snapshot, independent of the current FLIR or laser state. `PodView` accepts the exterior
ID and an optional store-delivery state for the JDAM page; the laser-specific ATFLIR overlay stays separate.
