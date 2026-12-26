/** The search pattern a radar starts with. Pure and free of three.js: the Learn cards print it, radar.ts flies it. */
import type { AircraftSpec } from '../data/types';

const D2R = Math.PI / 180;

/** Seconds for one full scan pattern. */
export function frameTimeFor(spec: AircraftSpec, azHalf: number, bars: number): number {
  return (bars * 2 * azHalf) / (spec.radar.scanRateDegPerS * D2R);
}

/** Widest scan the antenna allows, four bars where the radar has them. azHalf in radians, frameTime in seconds. */
export function defaultScan(spec: AircraftSpec): { azHalf: number; bars: number; frameTime: number } {
  const r = spec.radar;
  const azHalf = Math.min(Math.max(...r.azHalfWidthOptionsDeg), r.gimbalAzDeg) * D2R;
  const bars = r.barOptions.includes(4) ? 4 : r.barOptions[0];
  return { azHalf, bars, frameTime: frameTimeFor(spec, azHalf, bars) };
}
