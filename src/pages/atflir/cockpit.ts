import { h, button, screenBezel, setText } from '../../ui';
import { hornetOsbAnchor } from '../../ui/displays/hornet/ddi';
import { HornetHud } from '../../ui/displays/hornet/hud';
import { HornetStoresDdi } from '../../ui/displays/hornet/storesDdi';
import { lgbHudView, lgbStoresView } from './views';
import { createUfc } from '../harm/ufc';
import { LaserCodeEntry } from './codeEntry';
import type { LaserDeliverySession } from './delivery';
import type { AtflirSession } from './model';
import '../harm/cockpit.css';
/** Reuses HARM's bezel and UFC components, and the HUD and stores page every Hornet lesson shares. */
export function createLaserCockpit(get: () => LaserDeliverySession | null, sensor: () => AtflirSession, changed: () => void) {
  let entry = new LaserCodeEntry();
  const hint = h('p', { class: 'atflir-ufc-hint', role: 'status' });
  const ufc = createUfc({ id: 'atflir-ufc', onKey: key => {
    const result = entry.key(key), d = get();
    if (d && result) { if (result.source === 'LTDC') d.setLaserCode(result.code); else d.setBombCode(result.code); }
    changed();
  } });
  const open = (source: 'LTDC' | 'CODE') => { entry.open(source); changed(); };
  const storesCanvas = h('canvas', { class: 'harm-ddi-canvas', 'aria-label': 'Hornet stores page' });
  const storesDdi = new HornetStoresDdi(storesCanvas);
  const code = h('button', { class: 'hornet-osb hornet-osb--left', type: 'button', 'aria-label': 'CODE', title: 'STORES CODE (PB1): open UFC bomb code entry' });
  const pb1 = hornetOsbAnchor(1, 100);
  code.style.left = `${pb1.x}%`; code.style.top = `${pb1.y}%`;
  code.addEventListener('click', () => open('CODE'));
  const stores = h('div', { class: 'hornet-stores ui-fill' }, storesCanvas, code);
  const podHost = h('div', { class: 'atflir-ddi-pod' });
  const ufcButton = button({ label: 'UFC', size: 's', onClick: () => open('LTDC') });
  ufcButton.el.title = 'FLIR UFC (PB14): open LTDC code entry';
  const trig = button({ label: 'TRIG', size: 's', lamp: true, onClick: () => { const d = get(); if (d) { d.trig = !d.trig; d.setTrigger(false); changed(); } } });
  trig.el.title = 'FLIR TRIG (PB11): select manual laser trigger';
  const flir = h('div', { class: 'atflir-flir ui-fill' }, podHost, h('div', { class: 'atflir-ddi-bottom' }, trig.el, ufcButton.el));
  const hudCanvas = h('canvas', { class: 'harm-hud-canvas', 'aria-label': 'Head-up display of the scripted aligned pass' });
  const hud = new HornetHud(hudCanvas);
  const blocks = [
    screenBezel({ label: 'HUD · TRAINING', content: hudCanvas, aspect: '1', id: 'atflir-hud' }).el,
    screenBezel({ label: 'LEFT DDI · STORES', content: stores, aspect: '1', id: 'atflir-stores' }).el,
    screenBezel({ label: 'RIGHT DDI · FLIR', content: flir, aspect: '1', id: 'atflir-flir' }).el,
    h('div', { class: 'ui-strip-block atflir-ufc-block' }, h('div', { class: 'ui-placard' }, 'UFC'), ufc.el, hint),
  ];
  return { blocks, podHost, get entryError() { return entry.error ? entry.message : null; }, reset() { entry = new LaserCodeEntry(); }, dispose() { ufc.dispose(); storesDdi.dispose(); hud.dispose(); }, update() {
    const d = get(); ufc.draw(entry.view()); setText(hint, entry.message);
    code.disabled = !d; ufcButton.setDisabled(!d); trig.setDisabled(!d); trig.setLit(d?.trig ?? false);
    storesDdi.draw(lgbStoresView(d));
    hud.draw(lgbHudView(d, sensor().designation !== null));
  } };
}
