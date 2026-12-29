/** Learn, below the lesson path: the parts every jet has. Free of three.js (index.ts loads them with the path). */
import { AIRCRAFT_CAVEATS } from '../../data';
import type { AircraftSpec, JetSpec } from '../../data/types';
import { callout, h } from '../../ui';

export function aboutHeading(spec: AircraftSpec): HTMLElement {
  return h('header', { class: 'hg-sechead' },
    h('h2', { id: 'hg-about-h' }, `The ${spec.short} in BVR`),
    h('p', null, 'Radar, scan volume and what the jet can and cannot do, as DCS models it.'));
}

export function notesSection(spec: JetSpec, lead: string): HTMLElement {
  const cav = AIRCRAFT_CAVEATS[spec.id];
  return h('section', { class: 'hg-notes', id: 'hg-notes', 'aria-label': 'What this app simplifies' },
    callout({
      kind: 'simplified',
      title: 'What this app simplifies',
      body: [
        h('p', null, lead),
        h('p', null, 'Sound effects and radio voice were made with AI tools (Mirelo SFX and ElevenLabs through Higgsfield).'),
        h('details', { class: 'hg-more' },
          h('summary', null, `Values for the ${spec.short} research could not confirm (${cav.length})`),
          h('ul', null, cav.map(c => h('li', null, c)))),
      ],
    }));
}
