/**
 * Parked jets as scenery: one jet of the fleet drawn many times (instanced), in its own paint, gear down. Close up the
 * detailed exterior, further away and in the shadows the light procedural airframe. Decorative: no collision.
 */
import { BufferGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3, type Material, type Object3D } from 'three';
import type { AircraftId } from '../../data/types';
import { SHIPS } from '../../data/ships';
import { JetMesh, JET_DIMENSIONS } from '../jets';
import type { Palette } from '../palette';
import { ORDER } from '../shared';
import { Solid } from './solid';

/** Where one jet stands (metres) and where its nose points (radians, clockwise from -z). */
export interface Spot { x: number; y: number; z: number; heading: number }

/** Closer than this (m) the parked jets are drawn in full detail. */
export const PARKED_DETAIL_M = 700;
const UP = new Vector3(0, 1, 0);
/** Multiplies the paint: jets that live outdoors, a little duller than the lesson's jet. */
const WORN = new Color(0.68, 0.7, 0.73);

export class ParkedJets extends Group {
  private readonly proto: JetMesh;
  private readonly near = new Group();
  private readonly far = new Group();
  private readonly own: { dispose(): void }[] = [];
  private readonly at: Matrix4[];
  private gone = false;
  /** Flattened copies: add them under a group with a flattenAlongSun matrix. */
  readonly shadows = new Group();

  constructor(readonly aircraft: AircraftId, spots: readonly Spot[], palette: Palette, shadow: Material | null, onReady?: () => void) {
    super();
    this.name = 'flightOps:parked:' + aircraft;
    this.add(this.near, this.far);
    this.near.visible = false;
    // Ship spots sit at deck height above the sea; airfield spots sit at apron level.
    const onDeck = Object.values(SHIPS).some(ship => ship.deckHeightM === spots[0]?.y);
    const proto = this.proto = new JetMesh(aircraft, 'neutral', palette, { onReady: () => {
      if (this.gone) return;
      const legs = proto.usingAsset;
      if (!legs) proto.setConfig({ gear: 0 }); // the detailed exterior has no gear of its own: plain struts below
      // A single bound across both CVN rows also draws the aircraft behind the launch camera.
      // Ship spots run aft to forward. Split the detailed instances at a break in the row.
      let first = 0;
      if (onDeck) for (let i = 1; i < spots.length; i++) {
        if (Math.abs(spots[i]!.z - spots[i - 1]!.z) > 2 * proto.lengthM) {
          this.stamp(proto, this.near, this.at.slice(first, i));
          first = i;
        }
      }
      this.stamp(proto, this.near, this.at.slice(first));
      if (!legs) this.struts(h, palette);
      this.setNear(this.wantNear);
      onReady?.();
    } });
    const h = proto.groundClearanceM || 1.6;
    this.at = spots.map(s => new Matrix4().compose(new Vector3(s.x, s.y + h, s.z), new Quaternion().setFromAxisAngle(UP, -s.heading), new Vector3(1, 1, 1)));
    // Set once before loading. The same pose drives the light silhouette, shadow and arriving file.
    proto.setConfig({ gear: 1, fold: onDeck ? 1 : 0 });
    this.stamp(proto, this.far, this.at);
    if (shadow) this.stamp(proto, this.shadows, this.at, shadow);
  }

  private wantNear = false;
  /** Full detail (once the model has loaded) or the light airframe. */
  setNear(on: boolean): void {
    this.wantNear = on;
    this.near.visible = on && this.near.children.length > 0;
    this.far.visible = !this.near.visible;
  }

  /** Instanced copies of every visible part of `jet`. */
  private stamp(jet: Object3D, into: Group, at: readonly Matrix4[], material?: Material): void {
    jet.updateMatrixWorld(true);
    const inv = jet.matrixWorld.clone().invert();
    const shown = (o: Object3D) => { for (let p: Object3D | null = o; p && p !== jet; p = p.parent) if (!p.visible) return false; return true; };
    jet.traverse(o => {
      const m = o as Mesh;
      if (!m.isMesh || !shown(m)) return;
      const c = new InstancedMesh(m.geometry, material ?? m.material, at.length), local = new Matrix4().multiplyMatrices(inv, m.matrixWorld);
      at.forEach((t, k) => c.setMatrixAt(k, new Matrix4().multiplyMatrices(t, local)));
      if (!material) for (let k = 0; k < at.length; k++) c.setColorAt(k, WORN);
      if (material) { c.renderOrder = ORDER.shadows; c.frustumCulled = false; } else c.computeBoundingSphere();
      this.own.push(c);
      into.add(c);
    });
  }

  private struts(h: number, palette: Palette): void {
    const L = JET_DIMENSIONS[this.aircraft].length, s = new Solid<'leg'>();
    for (const [x, z] of [[0, -0.27], [-0.095, 0.07], [0.095, 0.07]] as const) { s.box('leg', x * L, 0.3 - h, z * L, 0.16, h - 0.3, 0.16); s.wheel('leg', x * L, -h, z * L, x ? 0.38 : 0.28, x ? 0.28 : 0.34); }
    const g: BufferGeometry = s.build().get('leg')!, m = new MeshStandardMaterial({ color: palette.dark.clone(), roughness: 0.9 });
    const c = new InstancedMesh(g, m, this.at.length);
    this.at.forEach((t, k) => c.setMatrixAt(k, t));
    c.computeBoundingSphere();
    this.own.push(c, g, m);
    this.near.add(c);
  }

  /** Geometry and paint stay with the shared model; the copies' own buffers are freed here. */
  override dispose(): void {
    if (this.gone) return;
    this.gone = true;
    for (const d of this.own) d.dispose();
    this.near.clear(); this.far.clear(); this.shadows.clear();
    this.proto.dispose();
    this.removeFromParent(); this.shadows.removeFromParent();
  }
}
