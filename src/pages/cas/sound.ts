import { sound } from '../../ui/sound/mixer';
import { recordings } from '../../ui/sound/radio';
import type { JtacCall, JtacController } from './jtac';
import type { CasScenario } from './scenario';

/** Recheck each part when the radio is free. A second pass can have the same state as the first. */
export function speak(c: JtacCall, jtac: JtacController, sc: CasScenario) {
  const keys = recordings(c.text, c.from) ?? [];
  const { attacks, laserId, markId } = jtac;
  const remaining = () => sc.targets.filter(id => sc.world.groundUnits.get(id)?.alive).length;
  const targets = remaining();
  const valid = () => {
    const { state } = jtac;
    if (c.tone === 'warning' || c.from === 'pilot') return true;
    if (keys.includes('depart-hawg') || keys.includes('depart-frog')) return state === 'checked-out';
    if (state === 'checked-out') return false;
    if (keys.some(k => k.startsWith('hits-') || k === 'no-effect') && targets !== remaining()) return false;
    if (c.tone === 'ok' || keys.includes('engage')) return state === 'cleared' && attacks === jtac.attacks;
    if (keys.includes('depart-pine')) return state === 'complete';
    if (keys.includes('reattack') || keys.includes('report-ip') || keys.includes('rb-correct-ip'))
      return state === 'await-ip' && attacks === jtac.attacks;
    if (keys.includes('lasing') || keys.includes('shifting')) return !!laserId && laserId === jtac.laserId;
    if (keys.includes('laser-off')) return !jtac.laserId;
    if (keys.includes('copy-spot')) return state === 'talk-on' && !!laserId && laserId === jtac.laserId;
    if (keys.includes('mark-deck')) return state === 'mark-down' && markId === jtac.markId;
    if (keys.includes('continue') && state !== (keys.length === 1 ? 'inbound' : 'talk-on')) return false;
    if (keys.some(k => k.startsWith('mark-')))
      return !!markId && markId === jtac.markId && !!sc.world.marks.get(markId)?.alive && c.text.endsWith(jtac.talkOn());
    return true;
  };
  sound.radio(keys, valid, c.tone === 'warning');
}
