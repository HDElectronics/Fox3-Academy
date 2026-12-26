/** What the ATFLIR lessons put on the HUD and stores page every Hornet lesson shares. Pure, no drawing. */
import { LGB_TRAINING_TIMING } from '../../data/fa18cLgb';
import { scriptedPass, type HornetHudView } from '../../ui/displays/hornet/hud';
import type { HornetStoresView } from '../../ui/displays/hornet/storesDdi';
import type { LaserDeliverySession } from './delivery';

/**
 * The stores page with one GBU-12 (ED guide fig. 173, p322): MODE, MFUZ, EFUZ and CODE down the left column, the laser code
 * under the bomb, the program block at the bottom. Without a delivery the sensor lessons show an empty wing.
 */
export function lgbStoresView(d: LaserDeliverySession | null): HornetStoresView {
  const stores = { text: 'STORES', x: 50, y: 95 };
  if (!d) return { legends: [], masterArm: false, store: null, notes: [{ text: 'NO WEAPON', x: 50, y: 78 }, { text: 'SENSOR TRAINING', x: 50, y: 83 }, stores] };
  const spent = ['flight', 'hit', 'miss'].includes(d.phase);
  return {
    legends: [{ pb: 6, text: '82LG', boxed: true }, { pb: 5, text: 'MODE' }, { pb: 4, text: 'MFUZ' }, { pb: 3, text: 'EFUZ' }, { pb: 1, text: 'CODE' }],
    masterArm: d.masterArm,
    store: spent ? null : { label: '82LG', boxed: true, code: d.bombCode },
    notes: [{ text: 'MODE AUTO', x: 50, y: 78 }, { text: 'MFUZ OFF', x: 50, y: 82.5 }, { text: 'EFUZ INST', x: 50, y: 87 }, stores],
  };
}

/** AUTO delivery on the Hornet HUD: steering line and release cue during the run, the pod's countdown under the altitude. */
export function lgbHudView(d: LaserDeliverySession | null, designated: boolean): HornetHudView {
  return scriptedPass({
    masterArm: d?.masterArm ?? false,
    block: d ? [d.cue ? `${d.cue} ${Math.ceil(d.cueTime)}` : '', 'AUTO', '82LG'] : ['', '', 'FLIR'],
    asl: d && designated ? { xDeg: 0, releaseCue: d.phase === 'approach' ? 1 - d.timer / LGB_TRAINING_TIMING.approach : null } : null,
    steer: designated ? { name: 'TGT', distNm: null, xDeg: 0, yDeg: -4, tgt: true } : null,
    note: 'SCRIPTED ALIGNED PASS',
  });
}
