/**
 * 'Pick your jet': Learn's first visit, and its Change jet link (#/learn?pick=1). Says what the app is in one sentence
 * and shows every jet as a tile in its own cockpit paint, grouped as DCS sells them. A chunk of its own, so a returning
 * pilot does not load it. The free Su-25T: source `steamDcsWorld` in src/data/sources.ts.
 */
import { lessonSteps, routeOf } from '../../app/lessonPath';
import { AIRCRAFT, AIRCRAFT_ORDER } from '../../data/aircraft';
import { FLIGHT_OPS } from '../../data/flightOps';
import type { AircraftId, FighterId } from '../../data/types';
import { h, jetNickname } from '../../ui';
import { SILHOUETTES } from './silhouettes';

export interface JetGroup { title: string; note: string; jets: AircraftId[] }

/** Flaming Cliffs, full fidelity, attack: every jet once. */
export function jetGroups(): JetGroup[] {
  const fighters = AIRCRAFT_ORDER.filter(id => AIRCRAFT[id].role === 'fighter');
  return [
    { title: 'Flaming Cliffs', note: 'simplified cockpit, flown from the keyboard', jets: fighters.filter(id => AIRCRAFT[id].module === 'fc3') },
    { title: 'Full fidelity', note: 'the whole cockpit, with its HOTAS functions', jets: fighters.filter(id => AIRCRAFT[id].module === 'full') },
    { title: 'Attack', note: 'ground targets, and the JTAC on the radio', jets: AIRCRAFT_ORDER.filter(id => AIRCRAFT[id].role === 'attack') },
  ];
}

/** What sets this jet's lesson path apart: '10 lessons · carrier · HARM & SEAD, ATFLIR, JDAM'. */
export function jetLine(id: AircraftId): string {
  const steps = lessonSteps(id), own = steps.filter(s => s.group === 'jet').map(s => s.label).join(', ');
  const carrier = AIRCRAFT[id].role === 'fighter' && FLIGHT_OPS[id as FighterId].carrier && steps.some(s => routeOf(s.path) === 'flight-ops');
  return [`${steps.length} lessons`, carrier ? 'carrier' : '', own].filter(Boolean).join(' · ');
}

function tile(id: AircraftId, current: AircraftId | null, pick: (id: AircraftId) => void): HTMLElement {
  const spec = AIRCRAFT[id], shape = SILHOUETTES[id];
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${shape.w} ${shape.h}`);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', shape.d);
  svg.append(path);
  return h('li', null, h('button', {
    type: 'button', class: 'jp-tile', id: `jp-${id}`, dataset: { cockpit: spec.cockpit }, 'aria-current': id === current ? 'true' : undefined,
    onclick: () => pick(id),
  },
  h('span', { class: 'jp-tile__shape' }, svg),
  h('span', { class: 'jp-tile__text' },
    h('b', { class: 'jp-tile__name' }, spec.short), h('span', { class: 'jp-tile__nick' }, jetNickname(id)),
    h('span', { class: 'jp-tile__line' }, jetLine(id)),
    id === 'su25t' ? h('span', { class: 'jp-tile__free' }, 'Free with DCS') : null)));
}

/** `current`: the jet already chosen (Change jet), null on the first visit. */
export function jetPicker(current: AircraftId | null, pick: (id: AircraftId) => void): HTMLElement {
  return h('div', { class: 'jp', id: 'jet-picker' },
    h('header', { class: 'jp-head' },
      h('h1', { class: 'hg-name' }, 'Pick your jet'),
      h('p', null, 'A free trainer for DCS World: radar, missiles and defence for the jet you fly, lesson by lesson in 3D. Every page follows your pick; change it any time.')),
    jetGroups().map((g, i) => h('section', { class: 'jp-group', 'aria-labelledby': `jp-g${i}` },
      h('h2', { id: `jp-g${i}` }, g.title, h('span', null, g.note)),
      h('ul', { class: 'jp-tiles' }, g.jets.map(id => tile(id, current, pick)),
        g.jets.includes('su25t') ? h('li', { class: 'jp-hint' }, h('p', null, h('b', null, 'New to DCS World? '), 'The game is free and includes the Su-25T: learn it here, then fly it there at no cost.')) : null))));
}
