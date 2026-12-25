/**
 * What stands around the runway: taxiway, apron, hangars, control tower, fuel tanks, parked jets, a windsock and woods.
 * Everything big is on the west side, so the side camera (from the east) and the final approach stay clear; the tower
 * stands behind the Tower camera's eye point. A made-up airfield in runway-frame metres (runway.ts), scenery only.
 */
import { BufferGeometry, Group, Mesh, MeshStandardMaterial, Vector3, type Color, type Material } from 'three';
import type { AircraftId } from '../../data/types';
import { ORDER } from '../shared';
import { patchHaze, type AtmosphereUniforms } from '../atmosphere';
import { flattenAlongSun, shadowMaterial, takesShadows } from '../castShadow';
import type { Palette } from '../palette';
import { Woods, type TreeSpot } from '../woods';
import { ParkedJets, type Spot } from './parkedJets';
import { Solid } from './solid';

type Part = 'asphalt' | 'concrete' | 'yellow' | 'white' | 'wall' | 'roof' | 'dark' | 'glass' | 'red';

export interface AirfieldOptions {
  lengthM: number;
  widthM: number;
  atmosphere?: AtmosphereUniforms;
  /** Direction toward the sun: turns shadows on. */
  sun?: Vector3;
  /** Parked jets (the lesson's jet, or its neighbours). */
  parked: AircraftId;
  onReady?: () => void;
}

/** Taxiway centreline and apron, metres west of the runway centreline. */
export const TAXI_X = -150;
export const APRON = { x0: -360, x1: -185, z0: -1500, z1: -520 } as const;
/** The control tower: just behind (east of) the Tower camera, which looks west from (250, 35). */
export const TOWER = { x: 268, z: -450, cabM: 31 } as const;

/** Every building's footprint (x0, x1, z0, z1), for the clearance test. */
export const FOOTPRINTS: readonly (readonly [number, number, number, number])[] = [
  ...[-640, -760, -880, -1000].map(z => [-440, -392, z - 27, z + 27] as const),
  [-420, -395, -1110, -1080], [-430, -392, -1330, -1180], [-440, -400, -600, -560], [TOWER.x - 9, TOWER.x + 9, TOWER.z - 9, TOWER.z + 9],
];

function build(L: number, W: number): Solid<Part> {
  const s = new Solid<Part>(), t = TAXI_X, flat = 0.13, paint = 0.2;
  // Parallel taxiway with four connectors, yellow centrelines.
  s.strip('asphalt', t, 40, t, -L - 40, 23, flat);
  for (const z of [0, -L * 0.33, -L * 0.66, -L]) { s.strip('asphalt', t, z, -W / 2 + 1, z, 26, flat); s.strip('yellow', t, z, -W / 2 - 2, z, 0.4, paint); s.strip('yellow', -W / 2 - 45, z - 13, -W / 2 - 45, z + 13, 1.1, paint); }
  s.strip('yellow', t, 40, t, -L - 40, 0.4, paint);
  // Apron, two ways onto it, parking lines.
  s.quad('concrete', [APRON.x0, flat, APRON.z1], [APRON.x1, flat, APRON.z1], [APRON.x1, flat, APRON.z0], [APRON.x0, flat, APRON.z0]);
  for (const z of [-700, -1300]) { s.strip('asphalt', APRON.x1 + 1, z, t - 11, z, 24, flat); s.strip('yellow', APRON.x1, z, t, z, 0.4, paint); }
  s.strip('yellow', -215, APRON.z1 - 10, -215, APRON.z0 + 10, 0.4, paint);
  for (let z = -600; z >= -1400; z -= 40) { s.strip('yellow', -215, z, -290, z, 0.3, paint); s.strip('white', -300, z - 20, -340, z - 20, 0.25, paint); }
  // Hangars: walls, gabled roofs, big doors.
  for (const z of [-640, -760, -880, -1000]) {
    const x = -416, w = 48, d = 54, h = 11, r = 5.5;
    s.box('wall', x, 0, z, w, h, d);
    for (const [k, dz] of [[1, d / 2], [-1, d / 2]] as const) s.quad('roof', [x + k * (w / 2 + 1), h - 0.2, z + k * (dz + 1)], [x + k * (w / 2 + 1), h - 0.2, z - k * (dz + 1)], [x, h + r, z - k * (dz + 1)], [x, h + r, z + k * (dz + 1)]);
    for (const e of [1, -1]) s.tri('wall', [x - e * w / 2, h, z + e * (d / 2 + 0.05)], [x + e * w / 2, h, z + e * (d / 2 + 0.05)], [x, h + r - 0.4, z + e * (d / 2 + 0.05)]);
    s.box('dark', x + w / 2 + 0.1, 0, z, 0.3, 9, 40);
    for (let i = -2; i < 3; i++) s.box('wall', x + w / 2 + 0.4, 0, z + i * 8.6, 0.25, 9.1, 0.5);
    s.box('glass', x + w / 2 + 0.35, 9.4, z, 0.2, 1, 38);
  }
  // Fire station, operations building, stores.
  s.box('wall', -408, 0, -1095, 25, 7, 30); s.box('roof', -408, 7, -1095, 26, 0.6, 31); for (let i = 0; i < 3; i++) s.box('red', -395.3, 0, -1104 + i * 9, 0.3, 5, 6.5);
  s.box('wall', -411, 0, -1255, 36, 8.5, 148); s.box('roof', -411, 8.5, -1255, 37, 0.8, 149); for (let z = -1325; z < -1186; z += 5) for (const y of [2, 5.5]) s.box('glass', -392.9, y, z, 0.2, 1.7, 3);
  for (const [x, z] of [[-428, -590], [-412, -590], [-428, -572], [-412, -572]] as const) { s.tube('white', x, 0, z, 6, 6, 9, 14); s.tube('white', x, 9, z, 6, 0, 1.4, 14); }
  // Control tower.
  const { x, z, cabM } = TOWER;
  s.box('wall', x + 14, 0, z, 26, 7, 20); s.box('roof', x + 14, 7, z, 27, 0.6, 21);
  s.box('wall', x, 0, z, 8.5, cabM - 2, 8.5, { top: 0.86 }); s.box('wall', x, cabM - 2, z, 11, 2, 11); s.box('glass', x, cabM, z, 11, 3.6, 11, { top: 1.12, roof: 'roof' });
  for (const [i, j] of [[-1, -1], [-1, 1], [1, 1], [1, -1]] as const) s.box('dark', x + i * 5.7, cabM, z + j * 5.7, 0.35, 3.7, 0.35);
  s.box('roof', x, cabM + 3.6, z, 14, 0.7, 14); s.tube('red', x + 2, cabM + 4.3, z + 2, 0.18, 0.1, 9, 6); s.tube('white', x - 2.5, cabM + 4.3, z - 2, 1.3, 1.5, 2, 10);
  // Windsock west of the touchdown zone, distance boards along the runway.
  s.tube('white', -75, 0, -260, 0.14, 0.1, 8.5, 6); s.tube('red', -75, 7.4, -260, 0.01, 0.01, 0.1, 3);
  for (let i = 0; i < 4; i++) s.box(i % 2 ? 'white' : 'red', -74 + i * 1.1, 7.6 - i * 0.12, -260, 1.1, 0.95 - i * 0.12, 0.95 - i * 0.12);
  for (let d = 300; d < L - 100; d += 300) for (const e of [-1, 1]) s.box('dark', e * (W / 2 + 14), 0, -d, 0.4, 1.4, 1.8);
  return s;
}

/** Trees: clumps outside the airfield fence, never under the approach (|x| under 260 m before or beyond the runway). */
export function treeSpots(L: number, n = 420): TreeSpot[] {
  let seed = 90210;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
  const out: TreeSpot[] = [];
  while (out.length < n) {
    const west = rnd() < 0.55, cx = west ? -500 - rnd() * 260 : 330 + rnd() * 380, cz = 500 - rnd() * (L + 1000);
    for (let k = 0; k < 7 && out.length < n; k++) {
      const x = cx + (rnd() - 0.5) * 46, z = cz + (rnd() - 0.5) * 60;
      if (x > -470 && x < 300 + 25) continue;
      out.push([x, z, 0.75 + rnd() * 0.7]);
    }
  }
  return out;
}

export class Airfield extends Group {
  readonly triangles: number;
  readonly parked: ParkedJets;
  /** Flattened shadow copies (hide them in passes without a stencil buffer). */
  readonly shadows = new Group();
  private readonly geoms: BufferGeometry[] = [];
  private readonly mats: Material[] = [];
  private readonly woods: Woods;

  constructor(palette: Palette, o: AirfieldOptions) {
    super();
    this.name = 'flightOps:airfield';
    const solid = build(o.lengthM, o.widthM), P = palette;
    this.triangles = solid.triangles;
    const colours: Record<Part, Color> = {
      asphalt: P.rock.clone().lerp(P.dark, 0.56), concrete: P.rock.clone().lerp(P.sand, 0.2).multiplyScalar(0.92), yellow: P.caution.clone().lerp(P.dark, 0.2),
      white: P.missile.clone().multiplyScalar(0.82), wall: P.sand.clone().lerp(P.rock, 0.6), roof: P.rock.clone().lerp(P.dark, 0.35),
      dark: P.dark.clone().lerp(P.rock, 0.12), glass: P.canopy.clone(), red: P.warning.clone().lerp(P.dark, 0.3),
    };
    const lit = (color: Color, key: string, rough = 0.92) => {
      const m = new MeshStandardMaterial({ color, roughness: rough, metalness: 0, side: 2 });
      if (o.atmosphere) patchHaze(m, o.atmosphere, key);
      this.mats.push(m);
      return m;
    };
    const shadow = shadowMaterial(P.soot.clone());
    this.mats.push(shadow);
    this.shadows.matrixAutoUpdate = false;
    this.shadows.visible = !!o.sun;
    if (o.sun) flattenAlongSun(o.sun, 0, 0.3, this.shadows.matrix);
    for (const [k, g] of solid.build()) {
      this.geoms.push(g);
      const ground = k === 'asphalt' || k === 'concrete' || k === 'yellow';
      this.add(new Mesh(g, takesShadows(lit(colours[k], 'airfield', k === 'glass' ? 0.2 : 0.92))));
      if (!ground) this.cast(g, shadow);
    }
    this.woods = new Woods(treeSpots(o.lengthM), P, o.atmosphere, shadow);
    this.add(this.woods);
    this.shadows.add(this.woods.shadows);
    const line: Spot[] = [-640, -680, -760, -840, -880].map(z => ({ x: -300, y: 0.13, z, heading: Math.PI / 2 }));
    this.parked = new ParkedJets(o.parked, line, P, shadow, o.onReady);
    this.add(this.parked, this.shadows);
    this.shadows.add(this.parked.shadows);
  }

  private cast(g: BufferGeometry, m: Material): void {
    const s = new Mesh(g, m);
    s.renderOrder = ORDER.shadows; s.frustumCulled = false;
    this.shadows.add(s);
  }

  override dispose(): void {
    this.parked.dispose();
    this.woods.dispose();
    for (const g of this.geoms) g.dispose();
    for (const m of this.mats) m.dispose();
    this.removeFromParent();
  }
}
