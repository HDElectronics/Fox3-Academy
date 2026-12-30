import type { FighterId } from './types';

/** Labels used by the lessons for the three simplified estimates. See missile-lab cue notes. */
export interface ZoneMarks { rmax: string; rne: string; rmin: string }

const FC3_RU = { rmax: 'Rmax', rne: 'Rtr', rmin: 'Rmin' };
export const ZONE_MARKS: Record<FighterId, ZoneMarks> = {
  su27: FC3_RU, su33: FC3_RU, j11a: FC3_RU, mig29s: FC3_RU,
  f15c: { rmax: 'Rpi', rne: 'Rtr', rmin: 'Rmin' },
  fa18c: { rmax: 'RMAX', rne: 'RNE', rmin: 'RMIN' },
  f16c: { rmax: 'RPI', rne: 'RTR', rmin: 'RMIN' },
  f14b: { rmax: 'Rmax', rne: 'Rne', rmin: 'Rmin' },
  jf17: { rmax: 'RMAX', rne: 'NEZ', rmin: 'RMIN' },
  m2000c: { rmax: 'Rmax', rne: 'Rne', rmin: 'Rmin' },
};

/** Use lesson labels in generic launch messages without changing the sim or the cockpit. */
export function zoneText(ac: FighterId, message: string): string {
  const marks = ZONE_MARKS[ac];
  return message.replace(/\bRmax\b/g, marks.rmax).replace(/\bRne\b/g, marks.rne).replace(/\bRmin\b/g, marks.rmin);
}
