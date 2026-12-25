/** The JDAM lesson on the shared Hornet stores page and HUD. ED guide pp. 331–334 and 340–341; spacing is the trainer's. */
import { scriptedPass, type HornetHudView } from '../../ui/displays/hornet/hud';
import type { HornetStoresView } from '../../ui/displays/hornet/storesDdi';
import { manualHudCue, type JdamSession } from './model';

export function jdamStoresView(j: JdamSession, fuzeMenu: boolean): HornetStoresView {
  const spent = ['flight', 'hit', 'miss'].includes(j.phase);
  const legends: HornetStoresView['legends'] = [{ pb: 6, text: 'J-82', boxed: j.selected }];
  if (fuzeMenu) legends.push({ pb: 5, text: 'OFF', boxed: j.efuz === 'OFF' }, { pb: 3, text: 'INST', boxed: j.efuz === 'INST' });
  else if (j.selected) legends.push({ pb: 5, text: 'MODE' }, { pb: 3, text: 'EFUZ' });
  const notes: HornetStoresView['notes'] = [{ text: `EFUZ ${j.efuz}`, x: 25, y: 82 }, { text: 'MAN', x: 75, y: 82 }, { text: 'STORES', x: 50, y: 95 }];
  if (j.selected && !fuzeMenu) notes.push({ text: j.mode, x: 13, y: 20 }, { text: j.efuz, x: 14, y: 50 });
  if (j.selected && !spent) {
    notes.push({ text: j.status, x: 20, y: 11 });
    if (j.timing) {
      const clock = j.alignmentClock;
      notes.push({ text: `TIMING ${Math.floor(clock / 60)}:${String(Math.floor(clock % 60)).padStart(2, '0')}`, x: 50, y: 35 });
    }
    if (j.inRange) notes.push({ text: 'IN RNG', x: 77, y: 16 });
    else if (j.phase === 'approach') notes.push({ text: `${Math.ceil(j.timer)} TMR`, x: 77, y: 16 });
  }
  return { legends, masterArm: j.masterArm, store: spent ? null : { label: 'J-82', boxed: j.selected, status: j.selected ? j.status : undefined }, notes };
}

/**
 * MAN delivery on the Hornet HUD (ED guide fig. 186): the heading cue on the scale, then range status, release mode and
 * weapon under the altitude. No steering line and no release cue, as the guide says.
 */
export function jdamHudView(j: JdamSession): HornetHudView {
  const target = j.designation !== null;
  return scriptedPass({
    master: j.ag ? 'AG' : 'NAV',
    masterArm: j.masterArm,
    block: j.ag && j.selected ? [manualHudCue(j), 'MAN', `J-82 ${j.mode}`] : [],
    headingCueDeg: j.ag && j.selected && target ? 0 : null,
    steer: target ? { name: 'TGT', distNm: null, xDeg: 0, yDeg: -4, tgt: true } : null,
    note: 'SCRIPTED RANGE · MANUAL RELEASE',
  });
}
