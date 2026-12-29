/**
 * Aircraft exterior assets with procedural fallbacks for every AircraftId, plus missiles. Fallback geometry is built once per type in
 * metres (nose → −z, right wing +x, top +y) and shared; materials are shared per Stage palette and side.
 * Silhouette cues: Flanker twin tails on booms + long stinger (Su-33 canards), Fulcrum canted tails and
 * LERX, Eagle shoulder wing + box intakes, Hornet canted tails + LEX, Viper single tail + bubble canopy +
 * belly intake, Tomcat swing wings + pancake + beaver tail, JF-17 side intakes + single tail, Mirage delta.
 */
import {
  BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Object3D, PropertyBinding, Quaternion, Vector3,
} from 'three';
import type { AircraftId, MissileId } from '../data/types';
import { MISSILES } from '../data/missiles';
import { ModelBuilder, S, Slot, SLOT_COUNT, type SlotId } from './modelBuilder';
import { sideColor, type Palette, type VisualSide } from './palette';
import { AssetVisual, TINT_FAR, TINT_NEAR, tintForSize } from './assets';
import { BurnerFlames } from './burner';
import { bindJetRig, type JetRig, type RigDrive } from './jetRig';

export interface JetModel {
  id: AircraftId;
  /** Shared geometry (groups by material slot). */
  geometry: BufferGeometry;
  /** One-piece parked silhouette for distant aircraft, deck shadows and loading. */
  folded?: BufferGeometry;
  lengthM: number;
  spanM: number;
  /** Swing wing (F-14): right outer panel, pivot in model metres (centred frame), reference sweep. */
  swing?: { geometry: BufferGeometry; pivot: [number, number, number]; refSweepDeg: number };
  /** Configurable parts (gear, flaps, speedbrake, tailhook) for flight ops; every jet has them (the M-2000C has no flaps; only the carrier jets have a hook). */
  parts?: JetParts;
}

/** What drives a configurable part: gear position (leg or door), flap position, speedbrake position or tailhook position. */
export type JetPartDrive = 'gearLeg' | 'gearDoor' | 'flaps' | 'brake' | 'hook';

/**
 * One hinged part. Geometry is in metres around its hinge; `pivot` is the hinge in the centred model
 * frame, `axis` the hinge direction (right side), `maxRad` the signed rotation at full travel (gear
 * legs: the retracted angle). `mirror` adds a left copy.
 */
export interface JetPart {
  drive: JetPartDrive;
  geometry: BufferGeometry;
  pivot: [number, number, number];
  axis: [number, number, number];
  maxRad: number;
  mirror: boolean;
  /** Drawn on the F-14 outer wing at the reference sweep: hidden while the wings are swept back. */
  swing?: boolean;
}

export interface JetParts {
  list: JetPart[];
  /** Height of the model origin above the wheel contact line with the gear down (m). */
  groundClearanceM: number;
}

/** Positions 0..1. Zero is clean with wings spread. */
export interface JetConfig { gear: number; flaps: number; speedbrake: number; hook: number; fold: number }

export function hasWingFold(id: string): boolean { return id === 'su33' || id === 'fa18c'; }

/** Real overall lengths / spans (m) used for sizing and camera distances. */
export const JET_DIMENSIONS: Record<AircraftId, { length: number; span: number }> = {
  su27: { length: 21.9, span: 14.7 },
  su33: { length: 21.2, span: 14.7 },
  j11a: { length: 21.9, span: 14.7 },
  mig29s: { length: 17.3, span: 11.4 },
  f15c: { length: 19.4, span: 13.1 },
  fa18c: { length: 17.1, span: 12.3 },
  f16c: { length: 15.1, span: 9.96 },
  f14b: { length: 19.1, span: 19.55 },
  jf17: { length: 14.9, span: 9.45 },
  m2000c: { length: 14.4, span: 9.13 },
  su25t: { length: 15.3, span: 14.4 },
  a10c: { length: 16.26, span: 17.53 },
};

/** Nominal length used for the screen-size floor so relative sizes survive the Tacview scale boost. */
export const NOMINAL_JET_M = 19;
export const NOMINAL_MISSILE_M = 4;

// ------------------------------------------------------------------------------------------ builders

function navLights(b: ModelBuilder, x: number, z: number, y = 0.05): void {
  b.box(-x, y, z, 0.16, 0.12, 0.3, Slot.navRed);
  b.box(x, y, z, 0.16, 0.12, 0.3, Slot.navGreen);
}

function flanker(kind: 'su27' | 'su33' | 'j11a', folded = false): BufferGeometry {
  const b = new ModelBuilder();
  const L = kind === 'su33' ? 21.2 : 21.9;
  const tailEnd = kind === 'su33' ? 20.9 : 21.9;
  // Forward fuselage with the drooped nose, then the flat, wide lifting body between the engines.
  b.loft([
    S(0, 0, 0, 0, 0.0), S(0.7, 0.3, 0.3, 0.3, 0.02), S(2.0, 0.56, 0.55, 0.52, 0.06), S(3.5, 0.74, 0.74, 0.66, 0.1),
    S(5.0, 0.84, 0.88, 0.7, 0.14), S(6.8, 0.95, 0.94, 0.72, 0.16), S(8.8, 1.25, 0.8, 0.64, 0.12, 2.8),
    S(11.5, 1.75, 0.62, 0.5, 0.06, 3.4), S(14.5, 1.95, 0.5, 0.45, 0.02, 4), S(17, 1.7, 0.42, 0.4, 0.0, 4),
    S(18.6, 0.9, 0.38, 0.34, 0.04, 3),
  ], { seg: 12 });
  // The long tail "stinger" between the nozzles.
  b.loft([S(17.5, 0.5, 0.36, 0.32, 0.06), S(19.4, 0.44, 0.32, 0.28, 0.08), S(tailEnd - 0.4, 0.3, 0.24, 0.22, 0.1), S(tailEnd, 0.1, 0.1, 0.1, 0.1)], { seg: 8 });
  // Engine nacelles slung under the lifting body, boxy intakes under the LERX.
  b.loft([
    S(8.2, 0.5, 0.42, 0.52, -0.82, 5), S(10.0, 0.6, 0.5, 0.6, -0.8, 4), S(13.5, 0.64, 0.55, 0.62, -0.7, 3),
    S(17, 0.58, 0.55, 0.55, -0.58, 2.6), S(18.7, 0.5, 0.5, 0.5, -0.5, 2),
  ], { x: 1.3, mirror: true, frontCap: Slot.dark, seg: 10 });
  b.cyl(18.6, 19.8, 0.5, 0.44, { x: 1.3, y: -0.5 });
  // Tail booms carrying fins and stabilators outboard of the engines.
  b.loft([S(12.5, 0.08, 0.1, 0.1, -0.1), S(14, 0.26, 0.2, 0.2, -0.1), S(19.6, 0.24, 0.2, 0.18, -0.1), S(20.6, 0.1, 0.1, 0.1, -0.08)], { x: 2.18, mirror: true, seg: 6 });
  // Ogival LERX blending into the trapezoidal wing (42° LE sweep), wingtip rails.
  if (folded) {
    b.plate([[0.55, 4.6], [0.95, 6.3], [1.55, 8.2], [2.3, 10.2], [3.6, 11.44], [3.6, 16.25], [0.55, 16]], { t: 0.24, y: 0 });
    b.plate([[3.6, 11.44], [7.3, 14.91], [7.3, 16.94], [3.6, 16.25]], { t: 0.15, dihedral: 117 });
    b.cyl(13.67, 17.01, 0.09, 0.09, { x: 1.92, y: 3.3 });
    b.plate([[2.1, 17.2], [3.34, 18.2], [3.34, 20.27], [2.1, 20.1]], { t: 0.14, y: -0.12 });
    b.plate([[3.34, 18.2], [4.79, 19.68], [4.27, 20.4], [3.34, 20.27]], { t: 0.1, y: -0.12, dihedral: 94 });
  } else {
    b.plate([[0.55, 4.6], [0.95, 6.3], [1.55, 8.2], [2.3, 10.2], [7.35, 14.8], [7.35, 16.0], [2.5, 16.9], [0.55, 17.2]], { t: 0.3, y: 0.02 });
    b.cyl(14.3, 17.1, 0.1, 0.1, { x: 7.43, y: 0.02 });
    b.plate([[2.1, 17.2], [4.95, 19.6], [4.95, 20.5], [2.1, 20.7]], { t: 0.16, y: -0.12 });
  }
  // Twin vertical fins on the booms (not canted) + ventral fins.
  b.fin([[14.4, 0], [17.5, 3.45], [18.65, 3.45], [19.2, 0]], { x: 2.18, y: 0.08, t: 0.18 });
  b.fin([[15.4, 0], [16.8, -0.95], [17.7, -0.95], [18.0, 0]], { x: 2.18, y: -0.2, t: 0.12, slot: Slot.body });
  if (kind === 'su33') {
    // Canards on the LERX.
    b.plate([[1.0, 6.2], [3.4, 7.7], [3.4, 8.35], [1.0, 8.65]], { t: 0.14, y: 0.18, slot: Slot.accent });
  }
  b.canopy(4.0, 7.6, 0.5, 0.62, 0.76);
  if (!folded) navLights(b, 7.45, 16.0);
  return b.build(L);
}

function mig29(): BufferGeometry {
  const b = new ModelBuilder();
  // Long probe, drooping nose, raised cockpit and the fat 9-13 back.
  b.cyl(0, 1.2, 0.02, 0.05, { y: -0.27 });
  b.loft([
    S(1.1, 0.03, 0.03, 0.03, -0.22), S(1.9, 0.29, 0.3, 0.3, -0.12), S(2.9, 0.43, 0.45, 0.45, -0.03), S(4.0, 0.47, 0.6, 0.5, 0.08),
    S(5.4, 0.5, 0.7, 0.5, 0.14), S(6.6, 0.52, 1.0, 0.5, 0.16), S(8.6, 0.54, 0.85, 0.5, 0.16), S(11.0, 0.5, 0.5, 0.36, 0.12), S(13.3, 0.34, 0.2, 0.3, 0.1), S(15.3, 0.33, 0.06, 0.06, 0),
  ], { seg: 12 });
  // Flat body over two round engines hung well apart, wedge intakes under the root extensions.
  b.loft([S(6.4, 0.9, 0.3, 0.26, 0.08, 3), S(9.0, 1.64, 0.27, 0.26, 0.04, 3), S(13.0, 1.66, 0.22, 0.2, 0.02, 4), S(14.5, 1.36, 0.14, 0.12, 0.02, 4)], { seg: 12 });
  b.loft([
    S(7.0, 0.33, 0.38, 0.4, -0.58, 6), S(8.7, 0.45, 0.52, 0.54, -0.54, 4), S(11, 0.53, 0.55, 0.55, -0.45, 2.4), S(14.5, 0.48, 0.48, 0.48, -0.32, 2),
  ], { x: 0.86, mirror: true, frontCap: Slot.dark, seg: 10 });
  b.cyl(14.5, 15.77, 0.46, 0.41, { x: 0.885, y: -0.32 });
  // Root extensions in one curve into the 42° wing, tailplanes on the outer booms.
  b.plate([[0.5, 4.3], [0.9, 5.6], [1.35, 7.2], [1.66, 8.88], [5.33, 12.22], [5.66, 12.8], [5.66, 13.65], [1.7, 13.0], [0.5, 13.2]], { t: 0.2, y: 0.02 });
  b.plate([[1.7, 13.84], [3.6, 16.06], [3.8, 16.5], [3.6, 17.3], [1.7, 16.26]], { t: 0.12, y: -0.08 });
  // Fins on the booms, canted out, with long low fillets.
  b.fin([[10.0, 0.25], [11.9, 0.3], [13.1, 0.62], [15.3, 2.62], [15.85, 2.4], [15.75, 0]], { x: 1.72, y: 0.08, cant: 4.5, t: 0.14 });
  b.canopy(4.0, 6.5, 0.42, 0.52, 0.76);
  navLights(b, 5.65, 13.0);
  return b.build(17.3);
}

function f15c(): BufferGeometry {
  const b = new ModelBuilder();
  b.loft([
    S(0, 0, 0, 0, 0.2), S(0.8, 0.3, 0.3, 0.3, 0.2), S(2.1, 0.56, 0.55, 0.52, 0.16), S(3.6, 0.72, 0.72, 0.62, 0.16),
    S(5.3, 0.8, 0.86, 0.66, 0.2), S(7.0, 0.9, 0.8, 0.7, 0.2, 2.5), S(8.6, 1.55, 0.62, 0.74, 0.1, 4),
    S(12, 1.72, 0.55, 0.74, 0.04, 5), S(15.5, 1.6, 0.5, 0.66, 0.0, 5), S(17.6, 1.2, 0.45, 0.55, -0.06, 4),
    S(18.3, 0.35, 0.2, 0.2, -0.06),
  ], { seg: 12 });
  // Big rectangular side intakes.
  b.loft([S(5.5, 0.44, 0.64, 0.66, 0.0, 7), S(7.3, 0.5, 0.64, 0.7, 0.0, 6), S(9.6, 0.5, 0.58, 0.7, 0.0, 5)], { x: 1.26, mirror: true, frontCap: Slot.dark, seg: 10 });
  b.cyl(17.5, 19.4, 0.56, 0.5, { x: 0.62, y: -0.1 });
  // Shoulder-mounted 45° wing with raked tips, on top of the intakes.
  b.plate([[1.1, 8.2], [6.55, 13.6], [6.55, 14.35], [6.2, 15.1], [1.1, 15.9]], { t: 0.3, y: 0.5 });
  b.plate([[1.5, 16.0], [4.3, 18.25], [4.3, 19.15], [1.5, 19.35]], { t: 0.16, y: -0.02 });
  // Twin vertical fins.
  b.fin([[13.3, 0], [16.2, 3.15], [17.5, 3.15], [18.5, 0]], { x: 1.52, y: 0.3, t: 0.18 });
  b.canopy(3.7, 7.4, 0.5, 0.64, 0.74);
  navLights(b, 6.6, 14.1, 0.5);
  return b.build(19.4);
}

function fa18c(folded = false): BufferGeometry {
  const b = new ModelBuilder();
  b.loft([
    S(0, 0, 0, 0, 0.1), S(0.7, 0.25, 0.25, 0.25, 0.1), S(2.0, 0.45, 0.45, 0.45, 0.08), S(3.5, 0.6, 0.62, 0.55, 0.1),
    S(5.0, 0.68, 0.8, 0.58, 0.15), S(7.0, 0.8, 0.8, 0.6, 0.15, 2.5), S(9.0, 1.2, 0.65, 0.66, 0.05, 3.5),
    S(12, 1.25, 0.6, 0.62, 0.0, 3.5), S(14.5, 1.12, 0.5, 0.55, 0.0, 3), S(15.6, 0.9, 0.45, 0.5, 0.0, 2.5),
  ], { seg: 12 });
  // Intakes under the LEX.
  b.loft([S(7.0, 0.36, 0.38, 0.4, -0.58, 3), S(9.0, 0.45, 0.45, 0.46, -0.52, 3), S(11.2, 0.45, 0.42, 0.42, -0.4, 3)], { x: 0.98, mirror: true, frontCap: Slot.dark, seg: 8 });
  b.cyl(15.4, 17.07, 0.5, 0.45, { x: 0.56, y: 0 });
  // Long LEX running up to the canopy, moderately swept wing with forward-swept trailing edge.
  if (folded) {
    b.plate([[0.42, 3.3], [0.7, 5.0], [1.2, 7.0], [1.9, 8.5], [4.11, 10.1], [4.11, 12.68], [0.42, 12.7]], { t: 0.18, y: 0.1 });
    b.plate([[4.11, 10.1], [5.8, 11.04], [5.8, 12.66], [4.11, 12.68]], { t: 0.12, y: 0.1, dihedral: 98 });
    b.cyl(9.29, 12.8, 0.09, 0.09, { x: 3.87, y: 1.88 });
  } else {
    b.plate([[0.42, 3.3], [0.7, 5.0], [1.2, 7.0], [1.9, 8.5], [5.72, 10.3], [5.72, 11.6], [1.9, 12.6], [0.42, 12.7]], { t: 0.22, y: 0.1 });
    b.cyl(9.6, 12.6, 0.09, 0.09, { x: 5.8, y: 0.1 });
    navLights(b, 5.72, 11.3, 0.1);
  }
  b.plate([[1.0, 13.9], [3.35, 15.75], [3.35, 16.45], [1.0, 16.9]], { t: 0.14, y: -0.05 });
  // Twin fins canted out 20°, forward of the stabs.
  b.fin([[10.4, 0], [13.2, 3.05], [14.25, 3.05], [14.9, 0]], { x: 1.05, y: 0.3, cant: 20, t: 0.16 });
  b.canopy(3.6, 7.0, 0.45, 0.56, 0.66);
  return b.build(17.07);
}

function f16c(): BufferGeometry {
  const b = new ModelBuilder();
  b.loft([
    S(0, 0, 0, 0, 0.24), S(0.6, 0.22, 0.22, 0.22, 0.24), S(1.8, 0.42, 0.42, 0.42, 0.2), S(3.0, 0.55, 0.55, 0.5, 0.15),
    S(4.6, 0.62, 0.6, 0.62, 0.1), S(6.6, 0.74, 0.62, 0.64, 0.05, 2.6), S(9.2, 0.78, 0.66, 0.6, 0.05, 2.6),
    S(12.0, 0.68, 0.6, 0.55, 0.05), S(13.9, 0.56, 0.56, 0.56, 0.05),
  ], { seg: 12 });
  // Belly ("chin") intake.
  b.loft([S(3.9, 0.52, 0.28, 0.32, -0.74, 3), S(5.6, 0.54, 0.3, 0.34, -0.72, 3), S(8.2, 0.46, 0.3, 0.3, -0.6, 3), S(10.2, 0.28, 0.24, 0.22, -0.45)], { frontCap: Slot.dark, seg: 10 });
  b.cyl(13.8, 15.06, 0.56, 0.5, { y: 0.05 });
  // Thin strakes and a 40° cropped delta; tip rails.
  b.plate([[0.42, 3.2], [0.72, 5.0], [1.2, 6.6], [4.72, 10.6], [4.72, 11.55], [0.42, 11.6]], { t: 0.2, y: 0.0 });
  b.cyl(9.4, 12.3, 0.1, 0.1, { x: 4.84, y: 0 });
  b.plate([[0.7, 12.0], [2.8, 13.85], [2.8, 14.6], [0.7, 14.95]], { t: 0.13, y: -0.05, dihedral: -10 });
  // Single fin + canted ventral fins.
  b.fin([[9.6, 0], [12.7, 3.05], [13.7, 3.05], [14.3, 0]], { x: 0, y: 0.35, t: 0.16 });
  b.fin([[11.2, 0], [11.9, -0.72], [12.8, -0.72], [13.0, 0]], { x: 0.52, y: -0.42, cant: -18, t: 0.1, slot: Slot.body });
  // Big frameless bubble canopy.
  b.canopy(2.3, 6.3, 0.42, 0.62, 0.5);
  navLights(b, 4.78, 11.2);
  return b.build(15.06);
}

function f14b(): { geometry: BufferGeometry; swing: JetModel['swing'] } {
  const b = new ModelBuilder();
  const L = 19.1;
  b.loft([
    S(0, 0, 0, 0, 0.3), S(0.8, 0.3, 0.3, 0.3, 0.3), S(2.2, 0.55, 0.55, 0.5, 0.26), S(3.8, 0.7, 0.72, 0.6, 0.26),
    S(6.0, 0.78, 0.86, 0.62, 0.3), S(8.2, 0.86, 0.8, 0.55, 0.3, 2.5), S(10.2, 1.0, 0.55, 0.42, 0.2, 3),
    S(14.0, 1.0, 0.45, 0.36, 0.1, 4), S(16.5, 0.8, 0.36, 0.3, 0.05, 3), S(17.6, 0.4, 0.2, 0.2, 0.05),
  ], { seg: 12 });
  // Box intakes and very widely spaced nacelles.
  b.loft([
    S(6.7, 0.52, 0.62, 0.64, -0.08, 7), S(8.5, 0.6, 0.62, 0.66, -0.12, 5), S(12, 0.62, 0.6, 0.62, -0.15, 3.5),
    S(16.0, 0.58, 0.55, 0.55, -0.15, 2.5), S(17.7, 0.5, 0.5, 0.5, -0.15, 2),
  ], { x: 1.62, mirror: true, frontCap: Slot.dark, seg: 10 });
  b.cyl(17.6, 19.1, 0.5, 0.45, { x: 1.62, y: -0.15 });
  // Fixed glove ("pancake") and the beaver tail between the nozzles.
  b.plate([[0.6, 4.8], [1.7, 7.4], [3.3, 10.2], [3.4, 12.4], [2.5, 14.6], [1.8, 16.8], [0.6, 17.2]], { t: 0.34, y: 0.16 });
  b.plate([[0.0, 16.4], [0.82, 16.8], [0.72, 19.5], [0.0, 19.6]], { t: 0.14, y: 0.0 });
  b.plate([[2.0, 15.3], [5.1, 17.8], [5.1, 18.6], [2.0, 19.0]], { t: 0.16, y: -0.12 });
  b.fin([[12.7, 0], [15.9, 3.05], [17.0, 3.05], [17.5, 0]], { x: 1.62, y: 0.4, cant: 5, t: 0.18 });
  b.fin([[14.0, 0], [14.8, -0.32], [16.4, -0.18], [16.9, 0]], { x: 1.62, y: -0.72, cant: -8, t: 0.12, slot: Slot.body });
  b.canopy(3.5, 8.6, 0.5, 0.64, 0.84);
  const geometry = b.build(L);

  // Outer wing (right), drawn at the 20° reference sweep, pivot at (2.8, 11.6) from the nose.
  const w = new ModelBuilder();
  const P: [number, number] = [2.8, 11.6];
  w.plate([[3.0, 10.35], [9.75, 12.8], [9.75, 14.15], [3.0, 13.9]].map(([x, z]) => [x - P[0], z - P[1]] as [number, number]), { t: 0.22, y: 0.18, mirror: false });
  w.box(9.75 - P[0], 0.18, 13.5 - P[1], 0.16, 0.12, 0.3, Slot.navGreen);
  const swingGeo = w.build(undefined, false);
  return { geometry, swing: { geometry: swingGeo, pivot: [P[0], 0, P[1] - L / 2], refSweepDeg: 20 } };
}

function jf17(): BufferGeometry {
  const b = new ModelBuilder();
  b.loft([
    S(0, 0, 0, 0, 0.14), S(0.6, 0.22, 0.22, 0.22, 0.14), S(1.8, 0.42, 0.42, 0.4, 0.12), S(3.0, 0.52, 0.56, 0.5, 0.12),
    S(4.6, 0.6, 0.74, 0.55, 0.15), S(6.5, 0.72, 0.74, 0.6, 0.15, 2.5), S(9.0, 0.8, 0.66, 0.6, 0.1, 2.5),
    S(12.0, 0.65, 0.56, 0.52, 0.05), S(13.8, 0.48, 0.48, 0.48, 0.05),
  ], { seg: 12 });
  // Side (DSI) intakes.
  b.loft([S(4.5, 0.28, 0.44, 0.46, -0.12, 3), S(6.0, 0.36, 0.5, 0.52, -0.12, 3), S(8.6, 0.3, 0.44, 0.46, -0.12, 3)], { x: 0.84, mirror: true, frontCap: Slot.dark, seg: 8 });
  b.cyl(13.7, 14.93, 0.48, 0.44, { y: 0.05 });
  // LERX + trapezoidal wing, tip rails.
  b.plate([[0.5, 4.2], [0.9, 6.0], [1.45, 7.4], [4.6, 9.95], [4.6, 10.85], [1.45, 11.4], [0.5, 11.5]], { t: 0.2, y: 0.02 });
  b.cyl(9.2, 11.7, 0.09, 0.09, { x: 4.68, y: 0.02 });
  b.plate([[0.7, 11.6], [2.7, 13.3], [2.7, 14.0], [0.7, 14.3]], { t: 0.13, y: -0.06, dihedral: -4 });
  // Tall single fin with a tip pod, ventral fins.
  b.fin([[9.2, 0], [12.3, 2.8], [13.25, 2.8], [13.7, 0]], { x: 0, y: 0.42, t: 0.16 });
  b.cyl(11.9, 13.7, 0.1, 0.1, { y: 3.18, slot: Slot.accent });
  b.fin([[11.0, 0], [11.6, -0.6], [12.6, -0.6], [12.9, 0]], { x: 0.48, y: -0.42, cant: -20, t: 0.1, slot: Slot.body });
  b.canopy(2.9, 6.0, 0.42, 0.56, 0.62);
  navLights(b, 4.62, 10.5);
  return b.build(14.93);
}

function m2000c(): BufferGeometry {
  const b = new ModelBuilder();
  b.loft([
    S(0, 0, 0, 0, 0.1), S(0.9, 0.2, 0.2, 0.2, 0.1), S(2.3, 0.42, 0.42, 0.42, 0.1), S(3.5, 0.55, 0.56, 0.52, 0.12),
    S(5.0, 0.62, 0.74, 0.55, 0.15), S(7.0, 0.7, 0.72, 0.62, 0.12, 2.5), S(9.6, 0.75, 0.64, 0.62, 0.05),
    S(12.0, 0.62, 0.55, 0.55, 0.05), S(13.0, 0.55, 0.52, 0.52, 0.05),
  ], { seg: 12 });
  // Semicircular side intakes with shock cones, small strakes above them.
  b.loft([S(5.4, 0.34, 0.46, 0.46, -0.08, 2), S(7.0, 0.4, 0.5, 0.5, -0.08, 2), S(9.6, 0.3, 0.42, 0.42, -0.08, 2)], { x: 0.92, mirror: true, frontCap: Slot.dark, seg: 8 });
  b.cone(4.9, 5.5, 0.2, { x: 0.94, y: -0.08, slot: Slot.body });
  b.plate([[1.1, 5.7], [1.55, 6.6], [1.2, 7.2]], { t: 0.08, y: 0.32 });
  // Tailless 58° delta.
  b.plate([[0.55, 6.1], [4.56, 12.3], [4.56, 12.85], [0.55, 13.15]], { t: 0.24, y: -0.06 });
  // Tall swept single fin.
  b.fin([[8.2, 0], [11.7, 3.25], [12.55, 3.25], [13.35, 0]], { x: 0, y: 0.42, t: 0.16 });
  b.cyl(12.9, 14.36, 0.52, 0.48, { y: 0.05 });
  b.canopy(3.8, 6.7, 0.44, 0.56, 0.62);
  navLights(b, 4.6, 12.6, -0.06);
  return b.build(14.36);
}

function su25t(): BufferGeometry {
  const b = new ModelBuilder();
  // Two probes over a deep nose cut off by the flat window, the T's fat back, a slim tail.
  b.cyl(0, 1.8, 0.02, 0.03, { x: 0.26, y: -0.38, mirror: true });
  b.loft([
    S(1.1, 0.27, 0.18, 0.18, -0.77, 4), S(1.7, 0.35, 0.34, 0.34, -0.63, 4), S(3.1, 0.48, 0.5, 0.56, -0.43, 4), S(5.0, 0.48, 1.1, 0.96, 0, 3),
    S(6.0, 0.48, 1.14, 0.98, 0, 3), S(9.4, 0.42, 0.88, 0.94, 0, 3), S(11.7, 0.34, 0.6, 0.6, 0.2), S(14.0, 0.25, 0.25, 0.25, 0.53), S(15.3, 0.06, 0.06, 0.06, 0.6),
  ], { seg: 12, frontCap: Slot.dark });
  // Slab-sided engines tight against the body, oval intakes beside the cockpit.
  b.loft([
    S(5.7, 0.34, 0.42, 0.42, -0.24, 2.6), S(6.9, 0.38, 0.7, 0.7, -0.26, 3.5), S(9.4, 0.4, 0.7, 0.7, -0.25, 3.5), S(11.6, 0.29, 0.29, 0.29, -0.31),
  ], { x: 0.89, mirror: true, frontCap: Slot.dark, seg: 10 });
  b.cyl(11.5, 11.85, 0.2, 0.14, { x: 0.77, y: -0.31, mirror: true });
  // Shoulder wing with straight edges and a little droop; blunt airbrake pods on the tips.
  b.plate([[0.42, 6.8], [1.34, 7.12], [6.75, 9.1], [6.75, 10.13], [0.42, 10.13]], { t: 0.26, y: 0.36, dihedral: -2.8 });
  b.loft([S(8.5, 0.03, 0.03, 0.03, 0.05), S(9.0, 0.23, 0.12, 0.12, 0.05, 3), S(10.4, 0.23, 0.11, 0.11, 0.05, 3), S(11.0, 0.17, 0.05, 0.05, 0.05, 3)], { x: 6.965, mirror: true, seg: 8 });
  // Tailplanes with dihedral and a single tall fin.
  b.plate([[0.2, 12.5], [2.25, 13.4], [2.25, 14.15], [0.2, 14.3]], { t: 0.12, y: 0.62, dihedral: 4.5 });
  b.fin([[10.9, 0], [12.95, 2.6], [13.35, 2.72], [13.8, 2.68], [14.2, 0]], { x: 0, y: 0.76, t: 0.16 });
  b.canopy(2.95, 5.05, 0.45, 0.72, 0.28);
  navLights(b, 7.2, 9.2, 0.05);
  return b.build(15.3);
}

/**
 * Synchronous A-10C II fallback while its exterior loads, or if loading fails.
 * Simple silhouette only; the normal loaded model and its moving pivots live in a10c.glb.
 */
function a10c(): BufferGeometry {
  const b = new ModelBuilder();
  // Blunt nose with the gun muzzle under it, cockpit forward, slab sides tapering to the tail.
  b.loft([
    S(0.2, 0.05, 0.05, 0.05, -0.4), S(0.5, 0.36, 0.3, 0.3, -0.3), S(1.6, 0.63, 0.62, 0.62, -0.2), S(5.0, 0.69, 0.98, 0.8, 0),
    S(9.8, 0.68, 0.72, 0.66, 0), S(13.0, 0.52, 0.54, 0.51, 0), S(15.3, 0.39, 0.39, 0.41, 0), S(16.26, 0.05, 0.05, 0.05, 0),
  ], { seg: 12 });
  b.cyl(0, 2, 0.12, 0.2, { x: -0.09, y: -0.72, mirror: false });
  // Two engine pods high on the rear fuselage.
  b.loft([S(9.66, 0.6, 0.6, 0.6, 0.78), S(10.0, 0.76, 0.75, 0.75, 0.78), S(12.1, 0.74, 0.74, 0.74, 0.66), S(13.0, 0.5, 0.5, 0.5, 0.62)], { x: 1.45, mirror: true, frontCap: Slot.dark, seg: 10 });
  // Thick straight wing: a flat middle, then dihedral out to the tips; a gear pod where the two meet.
  b.plate([[0.6, 6.87], [2.8, 6.92], [2.8, 9.93], [0.6, 9.93]], { t: 0.45, y: -0.48 });
  b.plate([[2.8, 6.92], [8.76, 7.6], [8.76, 9.56], [2.8, 9.93]], { t: 0.34, y: -0.48, dihedral: 6 });
  b.loft([S(5.86, 0.05, 0.05, 0.05, -0.86), S(6.95, 0.32, 0.38, 0.38, -0.74), S(8.7, 0.29, 0.26, 0.26, -0.6), S(9.6, 0.04, 0.04, 0.04, -0.58)], { x: 2.6, mirror: true, seg: 8 });
  // Tailplane and the twin fins at its tips.
  b.plate([[0.2, 14.1], [2.86, 14.1], [2.86, 15.98], [0.2, 15.98]], { t: 0.16, y: -0.15 });
  b.fin([[14.1, -0.8], [13.86, -0.4], [14.24, 1.9], [14.5, 2.16], [15.6, 2.14], [16.02, -0.4]], { x: 2.86, y: 0, t: 0.18 });
  b.canopy(1.6, 4.9, 0.5, 0.47, 0.85);
  navLights(b, 8.7, 8.4, 0.12);
  return b.build(16.26);
}

// ------------------------------------------------------------------------------------------ config parts

/*
 * Gameplay-level moving parts: what the player selects (gear, flaps, speedbrake), drawn as simple
 * low-poly plates and struts. Positions are metres from the nose, like the airframe builders.
 */
interface GearLeg { x: number; y: number; z: number; wheelR: number }
/** Horizontal plate hinged at its front edge (`up` rises, otherwise drops) or a vertical side plate at `x0`. */
type BrakePlate =
  | { x0: number; x1: number; z0: number; z1: number; y: number; up: boolean; mirror: boolean; side?: undefined }
  | { side: true; x0: number; y0: number; y1: number; z0: number; z1: number; mirror: boolean };
interface PartsSpec {
  L: number;
  /** Wheel contact line, model y (m). */
  groundY: number;
  nose: GearLeg;
  main: GearLeg;
  /**
   * Trailing-edge flap (right side): inboard / outboard trailing-edge points, chord, mid-plane y, max
   * deflection. Omitted for the Mirage 2000C (no flap control in DCS). `swing`: on the F-14 outer wing.
   */
  flap?: { xi: number; zi: number; xo: number; zo: number; chord: number; y: number; maxDeg: number; swing?: boolean };
  /** Speedbrake plates hinged at their front edge (z0); `up` plates rise, the others drop, side plates swing out. */
  brake: { plates: BrakePlate[]; maxDeg: number };
  /** Tailhook (carrier jets): an arm under the tail, hinged at its front end, that swings down HOOK_DOWN_DEG. */
  hook?: boolean;
}

/** Tailhook down angle (deg). Drawing value: it shows the hook is down, not the real geometry. */
export const HOOK_DOWN_DEG = 35;

/*
 * Positions are simplified, eyeballed on these low-poly airframes: they show which parts move, not
 * where every hinge sits on the real jet.
 */
const flankerParts = (L: number, hook = false): PartsSpec => ({
  L, groundY: -2.2, hook,
  nose: { x: 0, y: -0.5, z: 7, wheelR: 0.34 },
  // Mains out of the wing roots outboard of the nacelles.
  main: { x: 2.17, y: -0.42, z: 12.9, wheelR: 0.51 },
  // Flaperons on the inboard trailing edge.
  flap: { xi: 2.6, zi: 16.88, xo: 5.6, zo: 16.33, chord: 0.9, y: 0.02, maxDeg: 35 },
  // Large dorsal airbrake behind the canopy.
  brake: { plates: [{ x0: -0.6, x1: 0.6, z0: 7.9, z1: 10.1, y: 0.96, up: true, mirror: false }], maxDeg: 50 },
});

const PART_SPECS: Partial<Record<AircraftId, PartsSpec>> = {
  su27: flankerParts(21.9),
  j11a: flankerParts(21.9),
  su33: flankerParts(21.2, true),
  mig29s: {
    L: 17.3, groundY: -2.15,
    nose: { x: 0, y: -0.34, z: 7.21, wheelR: 0.28 },
    main: { x: 1.53, y: -0.12, z: 10.82, wheelR: 0.4 },
    flap: { xi: 1.92, zi: 13.08, xo: 3.6, zo: 13.37, chord: 0.65, y: -0.02, maxDeg: 25 },
    // Upper and lower airbrake petals on the tail cone between the engines.
    brake: {
      plates: [
        { x0: -0.33, x1: 0.33, z0: 14.36, z1: 15.12, y: 0.18, up: true, mirror: false },
        { x0: -0.33, x1: 0.33, z0: 14.36, z1: 15.12, y: -0.2, up: false, mirror: false },
      ],
      maxDeg: 55,
    },
  },
  f14b: {
    L: 19.1, groundY: -1.55, hook: true,
    nose: { x: 0, y: -0.28, z: 5.35, wheelR: 0.28 },
    main: { x: 2.45, y: 0.1, z: 12.35, wheelR: 0.47 },
    // Flaps on the outer wing panel, drawn at 20° sweep (hidden when the wings sweep back).
    flap: { xi: 3.4, zi: 13.91, xo: 8.6, zo: 14.1, chord: 0.7, y: 0.18, maxDeg: 35, swing: true },
    // Upper and lower speedbrakes between the tails.
    brake: {
      plates: [
        { x0: -0.6, x1: 0.6, z0: 15.3, z1: 16.7, y: 0.44, up: true, mirror: false },
        { x0: -0.5, x1: 0.5, z0: 15.3, z1: 16.7, y: -0.27, up: false, mirror: false },
      ],
      maxDeg: 60,
    },
  },
  jf17: {
    L: 14.93, groundY: -1.53,
    nose: { x: 0, y: -0.38, z: 3.75, wheelR: 0.22 },
    main: { x: 1.3, y: -0.3, z: 8.6, wheelR: 0.36 },
    flap: { xi: 1.5, zi: 11.39, xo: 3.6, zo: 11.02, chord: 0.6, y: 0.02, maxDeg: 30 },
    // Side speedbrakes on the rear fuselage.
    brake: { plates: [{ side: true, x0: 0.68, y0: -0.2, y1: 0.35, z0: 11.3, z1: 12.4, mirror: true }], maxDeg: 50 },
  },
  m2000c: {
    L: 14.36, groundY: -1.64,
    nose: { x: 0, y: -0.3, z: 3.9, wheelR: 0.19 },
    main: { x: 1.74, y: -0.15, z: 9, wheelR: 0.4 },
    // No flaps: the delta has elevons and automatic slats in DCS.
    // Small airbrakes above and below each wing root.
    brake: {
      plates: [
        { x0: 1.0, x1: 1.55, z0: 9.9, z1: 10.6, y: 0.08, up: true, mirror: true },
        { x0: 1.0, x1: 1.55, z0: 9.9, z1: 10.6, y: -0.2, up: false, mirror: true },
      ],
      maxDeg: 60,
    },
  },
  fa18c: {
    L: 17.07, groundY: -2, hook: true,
    nose: { x: 0, y: -0.45, z: 5.5, wheelR: 0.26 },
    main: { x: 1.55, y: -0.5, z: 11, wheelR: 0.38 },
    flap: { xi: 1.95, zi: 12.58, xo: 4.4, zo: 11.95, chord: 0.8, y: 0.06, maxDeg: 40 },
    // Dorsal speedbrake between the fins.
    brake: { plates: [{ x0: -0.45, x1: 0.45, z0: 11.6, z1: 12.9, y: 0.63, up: true, mirror: false }], maxDeg: 60 },
  },
  f15c: {
    L: 19.4, groundY: -1.86,
    nose: { x: 0, y: -0.4, z: 5.95, wheelR: 0.29 },
    main: { x: 1.38, y: -0.45, z: 11.35, wheelR: 0.44 },
    flap: { xi: 1.3, zi: 15.87, xo: 3.9, zo: 15.46, chord: 0.9, y: 0.45, maxDeg: 40 },
    // Big dorsal speedbrake behind the canopy.
    brake: { plates: [{ x0: -0.6, x1: 0.6, z0: 7.6, z1: 10.2, y: 0.9, up: true, mirror: false }], maxDeg: 45 },
  },
  su25t: {
    L: 15.3, groundY: -1.9,
    nose: { x: 0, y: -0.9, z: 4.93, wheelR: 0.31 },
    // Mains retract into the engine bodies under the wing.
    main: { x: 1.22, y: -0.7, z: 8.46, wheelR: 0.42 },
    // Flaps on the inboard trailing edge.
    flap: { xi: 1.42, zi: 10.13, xo: 4.36, zo: 10.13, chord: 0.6, y: 0.24, maxDeg: 35 },
    // Split airbrakes at the back of each wingtip pod: one half opens up, the other down.
    brake: {
      plates: [
        { x0: 6.75, x1: 7.18, z0: 10.13, z1: 10.95, y: 0.12, up: true, mirror: true },
        { x0: 6.75, x1: 7.18, z0: 10.13, z1: 10.95, y: -0.02, up: false, mirror: true },
      ],
      maxDeg: 60,
    },
  },
  // A-10 stand-in: hinge positions follow the authored exterior.
  a10c: {
    L: 16.26, groundY: -2.42,
    nose: { x: 0, y: -0.8, z: 3.08, wheelR: 0.34 },
    // Mains retract forward into pods under the wing.
    main: { x: 2.62, y: -0.6, z: 8.26, wheelR: 0.48 },
    flap: { xi: 1.05, zi: 9.93, xo: 5.02, zo: 9.8, chord: 1.15, y: -0.4, maxDeg: 30 },
    // Split ailerons near the wingtips: one half opens up, the other down.
    brake: {
      plates: [
        { x0: 5.13, x1: 8.02, z0: 8.73, z1: 9.7, y: -0.02, up: true, mirror: true },
        { x0: 5.13, x1: 8.02, z0: 8.73, z1: 9.7, y: -0.12, up: false, mirror: true },
      ],
      maxDeg: 55,
    },
  },
  f16c: {
    L: 15.06, groundY: -2.03,
    nose: { x: 0, y: -0.95, z: 4.85, wheelR: 0.24 },
    main: { x: 1.18, y: -0.75, z: 8.85, wheelR: 0.35 },
    // Flaperons.
    flap: { xi: 0.95, zi: 11.6, xo: 3.7, zo: 11.57, chord: 0.7, y: -0.02, maxDeg: 25 },
    // Split petals either side of the nozzle.
    brake: {
      plates: [
        { x0: 0.62, x1: 1.07, z0: 13.3, z1: 14.6, y: 0.12, up: true, mirror: true },
        { x0: 0.62, x1: 1.07, z0: 13.3, z1: 14.6, y: -0.02, up: false, mirror: true },
      ],
      maxDeg: 60,
    },
  },
};

const DEG = Math.PI / 180;

/** Finish a part: raw builder coordinates → geometry around the hinge, pivot in the centred frame. */
function part(b: ModelBuilder, L: number, hinge: [number, number, number], drive: JetPartDrive, axis: [number, number, number], maxRad: number, mirror: boolean): JetPart {
  const geometry = b.build(undefined, false);
  geometry.translate(-hinge[0], -hinge[1], -hinge[2]);
  geometry.computeBoundingSphere();
  const n = Math.hypot(axis[0], axis[1], axis[2]) || 1;
  return { drive, geometry, pivot: [hinge[0], hinge[1], hinge[2] - L / 2], axis: [axis[0] / n, axis[1] / n, axis[2] / n], maxRad, mirror };
}

function gearLeg(g: GearLeg, groundY: number, L: number, retractRad: number, mirror: boolean): JetPart {
  const b = new ModelBuilder();
  const len = Math.max(0.3, g.y - groundY - g.wheelR), axle = g.y - len, r = g.wheelR, w = r * 0.62;
  const post = (radius: number, y0: number, y1: number, slot: SlotId) => {
    b.add(slot, new CylinderGeometry(radius, radius, y0 - y1, 8).translate(g.x, (y0 + y1) / 2, g.z));
  };
  post(0.085, g.y, g.y - len * 0.62, Slot.body);
  post(0.05, g.y - len * 0.58, axle, Slot.body);
  // Tyre with rounded shoulders, and a rim that shows on both sides.
  const wheel = (radiusA: number, radiusB: number, width: number, x: number, slot: SlotId) => {
    b.add(slot, new CylinderGeometry(radiusA, radiusB, width, 16).rotateZ(Math.PI / 2).translate(g.x + x, axle, g.z));
  };
  wheel(r, r, w * 0.7, 0, Slot.dark);
  wheel(r * 0.84, r, w * 0.15, -w * 0.425, Slot.dark);
  wheel(r, r * 0.84, w * 0.15, w * 0.425, Slot.dark);
  wheel(r * 0.52, r * 0.52, w * 1.04, 0, Slot.body);
  return part(b, L, [g.x, g.y, g.z], 'gearLeg', [1, 0, 0], retractRad, mirror);
}

function gearDoor(x: number, y: number, z: number, w: number, len: number, L: number): JetPart {
  const b = new ModelBuilder();
  b.box(x + w / 2, y - 0.03, z, w, 0.04, len, Slot.body);
  // Hinged on its inboard edge (along z); the outboard edge drops to hang open.
  return part(b, L, [x, y, z], 'gearDoor', [0, 0, 1], -80 * DEG, true);
}

function buildParts(s: PartsSpec): JetParts {
  const { L } = s;
  const list: JetPart[] = [];
  // Nose leg retracts forward, main legs aft; a door beside each bay.
  list.push(gearLeg(s.nose, s.groundY, L, 90 * DEG, false));
  list.push(gearLeg(s.main, s.groundY, L, -90 * DEG, true));
  list.push(gearDoor(0.14, s.nose.y, s.nose.z, 0.28, 1.4, L));
  list.push(gearDoor(s.main.x - 0.4, s.main.y, s.main.z, 0.6, 1.8, L));
  // Trailing-edge flap: hinge along its leading edge, the trailing edge drops.
  const f = s.flap;
  if (f) {
    const fb = new ModelBuilder();
    fb.plate([[f.xi, f.zi - f.chord], [f.xo, f.zo - f.chord], [f.xo, f.zo], [f.xi, f.zi]], { t: 0.1, y: f.y, mirror: false });
    const fp = part(fb, L, [f.xi, f.y, f.zi - f.chord], 'flaps', [f.xo - f.xi, 0, f.zo - f.zi], f.maxDeg * DEG, true);
    if (f.swing) fp.swing = true;
    list.push(fp);
  }
  for (const p of s.brake.plates) {
    const b = new ModelBuilder();
    if (p.side) {
      // Vertical plate on the fuselage side, hinged at its front edge; the rear edge swings outboard.
      b.box(p.x0, (p.y0 + p.y1) / 2, (p.z0 + p.z1) / 2, 0.06, p.y1 - p.y0, p.z1 - p.z0, Slot.body);
      list.push(part(b, L, [p.x0, (p.y0 + p.y1) / 2, p.z0], 'brake', [0, 1, 0], s.brake.maxDeg * DEG, p.mirror));
      continue;
    }
    b.plate([[p.x0, p.z0], [p.x1, p.z0], [p.x1, p.z1], [p.x0, p.z1]], { t: 0.08, y: p.y, mirror: false });
    list.push(part(b, L, [p.x0, p.y, p.z0], 'brake', [1, 0, 0], (p.up ? -1 : 1) * s.brake.maxDeg * DEG, p.mirror));
  }
  if (s.hook) {
    // Under the tail, 84 % of the length back, a third of the way down to the wheels; points aft when stowed.
    const b = new ModelBuilder();
    const y = s.groundY * 0.3, z = L * 0.84, len = Math.max(1.9, -s.groundY);
    b.box(0, y, z + len / 2, 0.16, 0.16, len, Slot.dark);
    list.push(part(b, L, [0, y, z], 'hook', [1, 0, 0], HOOK_DOWN_DEG * DEG, false));
  }
  return { list, groundClearanceM: -s.groundY };
}

const cache = new Map<AircraftId, JetModel>();

/** Shared model for an aircraft type (built on first use). */
export function getJetModel(id: AircraftId): JetModel {
  let m = cache.get(id);
  if (m) return m;
  const dim = JET_DIMENSIONS[id];
  switch (id) {
    case 'su27': case 'su33': case 'j11a':
      m = { id, geometry: flanker(id), lengthM: dim.length, spanM: dim.span }; break;
    case 'mig29s': m = { id, geometry: mig29(), lengthM: dim.length, spanM: dim.span }; break;
    case 'f15c': m = { id, geometry: f15c(), lengthM: dim.length, spanM: dim.span }; break;
    case 'fa18c': m = { id, geometry: fa18c(), lengthM: dim.length, spanM: dim.span }; break;
    case 'f16c': m = { id, geometry: f16c(), lengthM: dim.length, spanM: dim.span }; break;
    case 'f14b': { const t = f14b(); m = { id, geometry: t.geometry, swing: t.swing, lengthM: dim.length, spanM: dim.span }; break; }
    case 'jf17': m = { id, geometry: jf17(), lengthM: dim.length, spanM: dim.span }; break;
    case 'm2000c': m = { id, geometry: m2000c(), lengthM: dim.length, spanM: dim.span }; break;
    case 'su25t': m = { id, geometry: su25t(), lengthM: dim.length, spanM: dim.span }; break;
    case 'a10c': m = { id, geometry: a10c(), lengthM: dim.length, spanM: dim.span }; break;
  }
  if (id === 'su33') m.folded = flanker(id, true);
  if (id === 'fa18c') m.folded = fa18c(true);
  const spec = PART_SPECS[id];
  if (spec) m.parts = buildParts(spec);
  cache.set(id, m);
  return m;
}

// ------------------------------------------------------------------------------------------ materials

const matCache = new WeakMap<Palette, Map<string, Material[]>>();

/**
 * Shared jet materials for a palette and side, indexed by Slot:
 * [body, accent (fins), canopy, dark (nozzles/intakes), nav red, nav green].
 */
export function jetMaterials(p: Palette, side: VisualSide): Material[] {
  let byKey = matCache.get(p);
  if (!byKey) { byKey = new Map(); matCache.set(p, byKey); }
  const key = 'jet:' + side;
  const hit = byKey.get(key);
  if (hit) return hit;
  const base = sideColor(p, side);
  const body = new MeshStandardMaterial({
    color: base.clone().lerp(p.missile, side === 'neutral' ? 0.15 : 0.3), roughness: 0.62, metalness: 0.08, flatShading: true, side: DoubleSide,
  });
  const accent = new MeshStandardMaterial({ color: base.clone(), roughness: 0.55, metalness: 0.05, flatShading: true, side: DoubleSide });
  const canopy = new MeshStandardMaterial({
    color: p.canopy.clone().lerp(p.skyHorizon, 0.18), roughness: 0.22, metalness: 0.35, flatShading: true, side: DoubleSide,
    emissive: p.skyTop.clone().lerp(p.skyHorizon, 0.3).multiplyScalar(0.28),
  });
  const dark = new MeshStandardMaterial({ color: p.dark.clone(), roughness: 0.8, metalness: 0.2, flatShading: true, side: DoubleSide });
  const red = new MeshBasicMaterial({ color: p.warning.clone(), toneMapped: false });
  const green = new MeshBasicMaterial({ color: p.ok.clone(), toneMapped: false });
  const list: Material[] = [body, accent, canopy, dark, red, green];
  if (list.length !== SLOT_COUNT) throw new Error('slot mismatch');
  byKey.set(key, list);
  return list;
}

/**
 * Dark camouflage swallows the side colour of a small far jet, which would then vanish against a forest. Such a jet
 * gives off this share of its side colour while it is small on screen, and none once it is large enough to show its paint.
 */
const FAR_LIFT: Partial<Record<AircraftId, number>> = { su25t: 0.45 };

/** A jet instance with an asynchronously loaded exterior and a procedural fallback.
 * A loaded exterior stays on screen in every configuration. Files with their own hinges (jetRig.ts) move them in
 * setConfig; for the drives a file does not carry, the simple parts below are added to it.
 * F-14 asset wings retain the authored approximate pivots and follow the same visual sweep schedule.
 */
export class JetMesh extends Group {
  readonly aircraft: AircraftId;
  readonly model: JetModel;
  readonly body: Mesh;
  private wings: [Mesh, Mesh] | null = null;
  private readonly asset: AssetVisual;
  private flames: BurnerFlames | null = null;
  private assetWings: { node: Object3D; base: Quaternion; sign: number }[] = [];
  private rig: JetRig | null = null;
  private tint: Color | null = null;
  private lifted: MeshStandardMaterial[] = [];
  private lift = -1;
  private disposed = false;
  private sweep = 20;
  private partMeshes: { part: JetPart; mesh: Mesh; left: boolean }[] = [];
  private cfg: JetConfig = { gear: 0, flaps: 0, speedbrake: 0, hook: 0, fold: 0 };

  constructor(id: AircraftId, side: VisualSide, palette: Palette, opts: { onReady?: () => void } = {}) {
    super();
    this.aircraft = id;
    this.model = getJetModel(id);
    const mats = jetMaterials(palette, side);
    this.body = new Mesh(this.model.geometry, mats);
    this.add(this.body);
    const sw = this.model.swing;
    if (sw) {
      const r = new Mesh(sw.geometry, mats);
      const l = new Mesh(sw.geometry, mats);
      r.position.set(sw.pivot[0], sw.pivot[1], sw.pivot[2]);
      l.position.set(-sw.pivot[0], sw.pivot[1], sw.pivot[2]);
      l.scale.x = -1;
      this.add(r, l);
      this.wings = [r, l];
      this.setSweep(20);
    }
    for (const p of this.model.parts?.list ?? []) {
      for (const left of p.mirror ? [false, true] : [false]) {
        const mesh = new Mesh(p.geometry, mats);
        mesh.name = 'part:' + p.drive;
        mesh.position.set(left ? -p.pivot[0] : p.pivot[0], p.pivot[1], p.pivot[2]);
        if (left) mesh.scale.x = -1;
        this.add(mesh);
        this.partMeshes.push({ part: p, mesh, left });
      }
    }
    this.name = 'jet:' + id;
    this.asset = new AssetVisual(id, { onReady: () => {
      if (this.disposed) return;
      const length = this.asset.bounds?.getSize(_assetSize).z;
      if (length && Number.isFinite(length)) this.asset.scale.setScalar(this.lengthM / length);
      if (this.hasSwingWing) {
        const content = this.asset.content;
        const nodes = ['wing.swing.starboard', 'wing.swing.port'].map(name =>
          content?.getObjectByName(name) ?? content?.getObjectByName(PropertyBinding.sanitizeNodeName(name)));
        if (nodes[0] && nodes[1]) {
          this.assetWings = [
            { node: nodes[0], base: nodes[0].quaternion.clone(), sign: -1 },
            { node: nodes[1], base: nodes[1].quaternion.clone(), sign: 1 },
          ];
          this.applyAssetSweep();
        }
      }
      this.rig = bindJetRig(this.asset.content);
      if (FAR_LIFT[id]) this.asset.content?.traverse(o => {
        if (o instanceof Mesh && o.material instanceof MeshStandardMaterial && /airframe paint/.test(o.material.name) && !this.lifted.includes(o.material)) this.lifted.push(o.material);
      });
      this.lift = -1;
      this.applyConfig();
      opts.onReady?.();
    } });
    this.asset.name = 'exterior:' + id;
    this.setTint(side, palette);
    this.add(this.asset);
    // Both flight ops and tactical views attach their flames directly to the jet.
    this.addEventListener('childadded', ({ child }) => {
      if (child instanceof BurnerFlames) this.flames = child;
    });
    this.addEventListener('childremoved', ({ child }) => {
      if (child === this.flames) { this.flames = null; this.setExhaustGlow(0); }
    });
    this.applyConfig();
  }

  override updateMatrixWorld(force?: boolean): void {
    // Sample the visible flame after the lesson's update, including paused and rewound frames.
    if (this.flames) this.setExhaustGlow(this.flames.lit);
    super.updateMatrixWorld(force);
  }

  get lengthM(): number { return this.model.lengthM; }
  get hasSwingWing(): boolean { return this.wings !== null; }
  get sweepDeg(): number { return this.sweep; }
  /** Whether the loaded exterior is currently drawn (false while loading or after a failure). */
  get usingAsset(): boolean { return this.asset.visible && this.asset.ready && !this.disposed; }

  /** F-14 wing sweep in degrees (20 = spread, 68 = fully swept). No-op for fixed wings. */
  setSweep(deg: number): void {
    if (!this.wings || !this.model.swing || !Number.isFinite(deg)) return;
    this.sweep = Math.max(20, Math.min(75, deg));
    const a = ((this.sweep - this.model.swing.refSweepDeg) * Math.PI) / 180;
    this.wings[0].rotation.y = -a;
    this.wings[1].rotation.y = a;
    this.applyAssetSweep();
    if (this.partMeshes.length) this.applyConfig();
  }

  private applyAssetSweep(): void {
    const angle = (this.sweep - 20) * DEG;
    for (const { node, base, sign } of this.assetWings) {
      node.quaternion.copy(base).premultiply(_wingRotation.setFromAxisAngle(_up, sign * angle));
    }
  }

  /** Which configurable parts this model has (setConfig is a no-op for the others). */
  get configParts(): Record<RigDrive, boolean> {
    const has = (d: JetPartDrive) => this.partMeshes.some(p => p.part.drive === d);
    return { gear: has('gearLeg'), flaps: has('flaps'), speedbrake: has('brake'), hook: has('hook'), fold: hasWingFold(this.aircraft) };
  }

  /** Current configuration (0..1 each). Default: gear up, flaps up, speedbrake in, hook stowed. */
  get config(): Readonly<JetConfig> { return this.cfg; }

  /** Wheel contact line below the model origin with the gear down (m); 0 without gear parts. */
  get groundClearanceM(): number { return this.model.parts?.groundClearanceM ?? 0; }

  /**
   * Gear, flap, speedbrake, hook and fold positions, 0..1 each (clamped; missing or non-finite values
   * keep the previous one). No-op without parts.
   */
  setConfig(c: Partial<JetConfig>): void {
    const clamp = (v: number | undefined, old: number) => (v === undefined || !Number.isFinite(v) ? old : Math.max(0, Math.min(1, v)));
    this.cfg = {
      gear: clamp(c.gear, this.cfg.gear), flaps: clamp(c.flaps, this.cfg.flaps), speedbrake: clamp(c.speedbrake, this.cfg.speedbrake),
      hook: clamp(c.hook, this.cfg.hook), fold: this.model.folded ? clamp(c.fold, this.cfg.fold) : 0,
    };
    this.applyConfig();
  }

  private applyConfig(): void {
    const { gear, flaps, speedbrake, hook, fold } = this.cfg;
    const useAsset = !this.disposed && this.asset.ready && (!this.hasSwingWing || this.assetWings.length === 2);
    this.rig?.apply(this.cfg);
    this.asset.setFar(gear + flaps + speedbrake + hook + fold > 0 || (this.hasSwingWing && this.sweep > 24) ? false : null);
    if (!useAsset && this.model.folded) this.body.geometry = fold >= .5 ? this.model.folded : this.model.geometry;
    this.asset.visible = useAsset;
    this.body.visible = !useAsset;
    for (const wing of this.wings ?? []) wing.visible = !useAsset;
    for (const { part: p, mesh, left } of this.partMeshes) {
      let k: number, visible: boolean;
      switch (p.drive) {
        case 'gearLeg': k = 1 - gear; visible = gear > 0.001; break;
        case 'gearDoor': k = Math.min(1, gear * 3); visible = gear > 0.001; break;
        case 'flaps': k = flaps; visible = flaps > 0.001 && !(p.swing && this.sweep > (this.model.swing?.refSweepDeg ?? 20) + 0.5); break;
        case 'brake': k = speedbrake; visible = speedbrake > 0.001; break;
        case 'hook': k = hook; visible = hook > 0.02; break;
      }
      mesh.visible = visible && !(useAsset && this.rig?.drives.has(PART_DRIVE[p.drive]));
      // Left copies are mirrored in x: mirror the hinge axis and reverse the angle.
      _axis.set(left ? -p.axis[0] : p.axis[0], p.axis[1], p.axis[2]);
      mesh.quaternion.setFromAxisAngle(_axis, (left ? -1 : 1) * k * p.maxRad);
    }
  }

  /** Swap to another side's shared materials. */
  setSide(side: VisualSide, palette: Palette): void {
    const mats = jetMaterials(palette, side);
    this.proceduralMaterials(mats);
    this.asset.setMaterial(null);
    this.asset.setWreck(null);
    this.setTint(side, palette);
  }

  private setTint(side: VisualSide, palette: Palette): void {
    this.tint = side === 'neutral' ? null : sideColor(palette, side);
    this.lift = -1;
    this.asset.setTint(this.tint);
  }

  /** Explicit power for previews; in lessons the attached flame drives it. */
  setExhaustGlow(power: number): void { this.asset.setExhaustGlow(power); }
  setBurn(k: number): boolean { return this.asset.setBurn(k); }
  /** Shot down: a painted exterior chars and keeps its texture, anything older takes the given material. `null` never restores: use setSide. */
  setWreck(m: Material): void { this.proceduralMaterials(m); this.asset.setWreck(m); }

  /** Tell the jet how long it is on screen (px): a small jet wears its side colour, a large one its own paint. */
  setScreenSize(px: number): void {
    const mix = tintForSize(px);
    this.asset.setTintMix(mix);
    const lift = this.tint ? (FAR_LIFT[this.aircraft] ?? 0) * (mix - TINT_NEAR) / (TINT_FAR - TINT_NEAR) : 0;
    if (!this.lifted.length || Math.abs(lift - this.lift) < 0.01) return;
    this.lift = lift;
    for (const m of this.lifted) if (this.tint) m.emissive.copy(this.tint).multiplyScalar(lift); else m.emissive.setScalar(0);
  }

  /** Apply one material to every part (shadows, ghosts). */
  setMaterial(m: Material): void {
    this.proceduralMaterials(m);
    this.asset.setMaterial(m);
  }

  private proceduralMaterials(material: Material | Material[]): void {
    this.body.material = material;
    for (const wing of this.wings ?? []) wing.material = material;
    for (const { mesh } of this.partMeshes) mesh.material = material;
  }

  /** Release the asset instance; procedural geometry and palette materials remain shared. */
  override dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.asset.dispose();
    this.asset.removeFromParent();
    this.assetWings = [];
    this.lifted = [];
    this.rig = null;
    this.removeFromParent();
  }
}

const PART_DRIVE: Record<JetPartDrive, RigDrive> = { gearLeg: 'gear', gearDoor: 'gear', flaps: 'flaps', brake: 'speedbrake', hook: 'hook' };
const _assetSize = new Vector3();
const _wingRotation = new Quaternion();
const _up = new Vector3(0, 1, 0);
const _axis = new Vector3();

/** F-14 wing sweep schedule (simplified CADC): 20° below M0.4 to 68° at M0.9 and above. */
export function f14SweepForMach(mach: number): number {
  return Math.max(20, Math.min(68, 20 + ((mach - 0.4) / 0.5) * 48));
}

// ------------------------------------------------------------------------------------------ missiles

type MissileFamily = 'amraam' | 'sparrow' | 'r27' | 'r77' | 'phoenix' | 'ir' | 'r73' | 's530';

const FAMILY: Record<MissileId, MissileFamily> = {
  r27r: 'r27', r27er: 'r27', r27t: 'r27', r27et: 'r27', r77: 'r77', r73: 'r73',
  aim120b: 'amraam', aim120c: 'amraam', aim7m: 'sparrow', aim9m: 'ir', aim9x: 'ir',
  aim54a: 'phoenix', aim54c: 'phoenix', sd10: 'amraam', pl5e: 'ir', s530d: 's530', magic2: 'ir',
};

const missileCache = new Map<MissileId, BufferGeometry>();

/** Cruciform (X) fin set: planform [z aft, span out] from the body surface at radius r. */
function finSet(b: ModelBuilder, pts: [number, number][], r: number, t: number, slot: SlotId = Slot.body): void {
  for (let i = 0; i < 4; i++) {
    const ang = Math.PI / 4 + (i * Math.PI) / 2;
    // fin() takes [z, h] with h upward; roll it around the body axis afterwards.
    const g = new ModelBuilder();
    g.fin(pts.map(([z, s]) => [z, s] as [number, number]), { x: 0, y: r * 0.9, t, slot: Slot.body, mirror: false });
    const geo = g.build(undefined, false);
    geo.rotateZ(ang - Math.PI / 2);
    b.add(slot, geo);
  }
}

/** Missile geometry in metres (nose → −z), sized from MISSILES[id] (length/diameter). */
export function getMissileGeometry(id: MissileId): BufferGeometry {
  const hit = missileCache.get(id);
  if (hit) return hit;
  const spec = MISSILES[id];
  const L = spec.lengthM, r = spec.diameterM / 2;
  const fam = FAMILY[id];
  const b = new ModelBuilder();
  const noseLen = fam === 'phoenix' ? L * 0.14 : fam === 'ir' || fam === 'r73' ? L * 0.05 : L * 0.11;
  const nose = fam === 'ir' || fam === 'r73' ? 0.85 : 0.2;
  b.loft([S(0, r * (fam === 'ir' || fam === 'r73' ? 0.7 : 0.05), r * (fam === 'ir' || fam === 'r73' ? 0.7 : 0.05)), S(noseLen * 0.5, r * (0.6 + nose * 0.3), r * (0.6 + nose * 0.3)), S(noseLen, r, r), S(L, r * 0.96, r * 0.96)], { seg: 8, rearCap: Slot.dark, frontCap: fam === 'ir' || fam === 'r73' ? Slot.dark : Slot.body });
  const t = Math.max(0.012, r * 0.12);
  const span = (k: number) => r * k;
  switch (fam) {
    case 'amraam':
      finSet(b, [[L * 0.36, 0], [L * 0.46, span(1.6)], [L * 0.52, span(1.6)], [L * 0.54, 0]], r, t);
      finSet(b, [[L * 0.86, 0], [L * 0.93, span(1.9)], [L * 0.99, span(1.9)], [L * 0.99, 0]], r, t);
      break;
    case 'sparrow':
      finSet(b, [[L * 0.3, 0], [L * 0.44, span(2.8)], [L * 0.48, span(2.8)], [L * 0.49, 0]], r, t);
      finSet(b, [[L * 0.86, 0], [L * 0.95, span(2.3)], [L * 0.99, span(2.3)], [L * 0.99, 0]], r, t);
      break;
    case 's530':
      finSet(b, [[L * 0.3, 0], [L * 0.7, span(1.3)], [L * 0.8, span(1.3)], [L * 0.82, 0]], r, t);
      finSet(b, [[L * 0.88, 0], [L * 0.94, span(2.2)], [L * 0.99, span(2.2)], [L * 0.99, 0]], r, t);
      break;
    case 'r27':
      finSet(b, [[L * 0.17, 0], [L * 0.21, span(1.3)], [L * 0.24, span(1.3)], [L * 0.24, 0]], r, t);
      finSet(b, [[L * 0.3, 0], [L * 0.33, span(3.4)], [L * 0.43, span(3.2)], [L * 0.4, 0]], r, t);
      finSet(b, [[L * 0.88, 0], [L * 0.93, span(1.9)], [L * 0.99, span(1.9)], [L * 0.99, 0]], r, t);
      break;
    case 'r77':
      finSet(b, [[L * 0.3, 0], [L * 0.5, span(1.0)], [L * 0.62, span(1.0)], [L * 0.64, 0]], r, t);
      finSet(b, [[L * 0.9, 0], [L * 0.9, span(2.2)], [L * 0.97, span(2.2)], [L * 0.97, 0]], r, t * 1.5);
      break;
    case 'phoenix':
      finSet(b, [[L * 0.5, 0], [L * 0.72, span(1.3)], [L * 0.8, span(1.3)], [L * 0.8, 0]], r, t);
      finSet(b, [[L * 0.86, 0], [L * 0.9, span(1.6)], [L * 0.99, span(1.6)], [L * 0.99, 0]], r, t);
      break;
    case 'r73':
    case 'ir':
      finSet(b, [[L * 0.08, 0], [L * 0.12, span(1.6)], [L * 0.15, span(1.6)], [L * 0.16, 0]], r, t);
      finSet(b, [[L * 0.84, 0], [L * 0.9, span(2.6)], [L * 0.98, span(2.6)], [L * 0.98, 0]], r, t);
      break;
  }
  const g = b.build(L);
  missileCache.set(id, g);
  return g;
}

/** Shared missile materials: [body (missile token), dark (seeker window / nozzle)]. Indexed by Slot. */
export function missileMaterials(p: Palette): Material[] {
  let byKey = matCache.get(p);
  if (!byKey) { byKey = new Map(); matCache.set(p, byKey); }
  const hit = byKey.get('missile');
  if (hit) return hit;
  const body = new MeshStandardMaterial({ color: p.missile.clone(), roughness: 0.5, metalness: 0.1, flatShading: true, side: DoubleSide });
  const dark = new MeshStandardMaterial({ color: p.dark.clone(), roughness: 0.6, metalness: 0.2, flatShading: true, side: DoubleSide });
  const list: Material[] = [body, body, body, dark, body, body];
  byKey.set('missile', list);
  return list;
}

export function createMissileMesh(id: MissileId, palette: Palette): Mesh {
  const m = new Mesh(getMissileGeometry(id), missileMaterials(palette));
  m.name = 'missile:' + id;
  return m;
}

/** Smoke density of a missile motor (0..1). The AIM-54C has a reduced-smoke motor (research: tomcat notes). */
export function smokeDensity(id: MissileId): number {
  return id === 'aim54c' ? 0.22 : 1;
}

/** Colour helper for a flat single-colour copy of a model (ghosts). */
export function solidMaterial(c: Color, opacity = 1): MeshBasicMaterial {
  return new MeshBasicMaterial({ color: c, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, toneMapped: false, side: DoubleSide });
}
