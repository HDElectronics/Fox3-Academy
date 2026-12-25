/**
 * Learn (#/learn, legacy #/hangar): the selected jet's lesson path. Above the fold: who the jet is, one action
 * that follows progress (Start, Continue, then Fly a sortie) and the path as numbered cards (pathCards.ts, from
 * src/app/lessonPath.ts). Below, in titled sections (about.ts, loaded once the path is on screen): the 3D scan-volume
 * hero with the BVR data page, what the jet can and cannot do, its missiles, and what this app simplifies. Attack jets
 * get the path, then their own notes. This file must not import three.js (firstLoad.test.ts).
 * On a first visit, and from the Change jet link (?pick=1), the jet picker takes the page's place (jetPicker.ts).
 * Query params: ?ac=<AircraftId> selects a jet once (then is removed from the URL);
 * ?shot=lessons|about|band|weapons|notes scrolls to a section (for screenshots).
 */
import './style.css';
import type { Page, PageContext, PageFactory } from '../../app/page';
import { nextText } from '../../app/lessonPath';
import { pickingJet } from '../../app/navigation';
import { notSavingNote } from '../../app/notSaving';
import { AIRCRAFT } from '../../data';
import type { AircraftId, AircraftSpec, JetSpec } from '../../data/types';
import { cleanup, cx, h, kbd } from '../../ui';
import { continuePath, jetProgress, pathProgress, type PathProgress } from '../progress/model';
import { aboutHeading, notesSection } from './notes';
import { fighterSpecOf, pathSection } from './pathCards';
import { REFERENCE_TITLE, headlineBind, moduleLabel, referenceLine, type ProgressReader } from './facts';

const factory: PageFactory = (): Page => {
  const bag = cleanup();

  return {
    mount(ctx: PageContext) {
      // ?ac=<id>: select that jet once. Strip it first so later top-bar changes are not undone on remount.
      const want = ctx.params.get('ac');
      if (want !== null) {
        replaceHashParams(p => p.delete('ac'));
        if (want !== ctx.app.jet && want in AIRCRAFT) {
          ctx.app.setAircraft(want as AircraftId);   // the router remounts this page with the new jet
          return;
        }
      }
      if (pickingJet({ path: 'hangar' }, ctx.params, ctx.app.chosen)) { let alive = true; bag.add(() => { alive = false; }); pickJet(ctx, () => alive); return; }
      const jet = ctx.app.jetSpec;
      const units = ctx.app.units;
      const get: ProgressReader = k => ctx.app.getProgress(k);
      const fighter = fighterSpecOf(jet.id);

      const lead = fighter ? `Written for the ${jet.short}. Radar first: every later lesson leans on the scan.`
        : `Written for the ${jet.short}: its own cockpit first, then close air support. Each page has its own lesson list.`;
      // The two parts that show progress; rebuilt when another tab finishes a lesson.
      const pathParts = () => {
        const path = pathProgress(jet.id, get);
        return [headSection(jet, path, jetProgress(jet.id, get)), pathSection(path, fighter, units, get, lead, referenceCard(jet, get))];
      };
      let parts = pathParts();
      const root = h('div', { class: 'hg', id: 'hangar' }, ctx.app.saving ? null : notSavingNote(), parts);
      ctx.root.append(root);
      bag.add(ctx.app.subscribe((_, what) => {
        if (what !== 'progress') return;
        const next = pathParts();
        parts.forEach((el, i) => el.replaceWith(next[i]!));
        parts = next;
      }));

      const showSection = () => {
        const shot = ctx.params.get('shot');
        const target = shot ? root.querySelector<HTMLElement>(`#hg-${CSS.escape(shot)}`) : null;
        if (target) target.scrollIntoView({ block: 'start' });
        return !!target;
      };
      if (fighter) {
        // Radar facts, 3D view and missiles sit below the first screen and need three.js: the path does not wait for them.
        const about = aboutPlaceholder(fighter);
        root.append(about);
        let alive = true;
        bag.add(() => { alive = false; });
        import('./about').then(m => {
          if (!alive) return;
          const more = m.fighterAbout(fighter, units, path => ctx.navigate(path));
          bag.add(more.dispose);
          about.replaceWith(...more.sections);
          more.start();
          showSection();
        }, err => {
          console.error(err);
          if (alive) about.querySelector('.hg-hero__fallback')!.textContent = 'Could not load this part. Reload the page to try again.';
        });
      } else {
        root.append(attackAbout(jet), notesSection(jet,
          'Sensors and weapons here are game mechanics tuned to what DCS shows you. They are not models of the real systems.'));
      }
      showSection();
    },
    unmount() { bag.dispose(); },
  };
};
export default factory;

// ============================================================================================ sections

/** The jet picker in place of the lesson path. A pick drops ?pick=1, so Back does not return to the picker. */
function pickJet(ctx: PageContext, alive: () => boolean) {
  const { app } = ctx;
  import('./jetPicker').then(({ jetPicker }) => {
    if (!alive()) return;
    ctx.root.replaceChildren(jetPicker(app.chosen ? app.jet : null, id => {
      replaceHashParams(p => p.delete('pick'));
      if (id === app.jet && app.chosen) ctx.navigate('learn', { replace: true });
      else app.setAircraft(id);
    }));
  }, err => { console.error(err); if (alive()) app.setAircraft(app.jet); });
}

/** Who the jet is, how far the pilot is, and the one action that comes next. */
function headSection(spec: JetSpec, p: PathProgress, goals: { completed: number; total: number }): HTMLElement {
  const st = p.status;
  const nextStep = st.next.index !== null ? p.steps[st.next.index]! : null;
  const hint = nextStep
    ? `Lesson ${st.next.index! + 1} · ${nextStep.link.title}${nextStep.total > 1 && nextStep.next ? ` · ${nextStep.next.label}` : ''}`
    : p.fly.done ? 'Path complete. Sortie flown.' : 'Path complete. The sortie puts it together.';
  const lamps = h('span', { class: 'hg-meter__lamps', 'aria-hidden': 'true' },
    p.steps.map(s => h('span', { class: cx('hg-meter__lamp', s.complete && 'is-on') })));
  return h('header', { class: 'hg-head' },
    h('div', { class: 'hg-head__id' },
      h('div', { class: 'hg-badges' },
        h('span', { class: 'hg-badge', dataset: { kind: spec.module } }, moduleLabel(spec)),
        h('span', null, spec.developer),
        h('span', { class: 'hg-badges__sep', 'aria-hidden': 'true' }, '·'),
        h('span', { class: 'hg-badges__cockpit' }, spec.cockpit === 'ru' ? 'Soviet-style cockpit' : 'Western cockpit')),
      h('div', { class: 'hg-jet' }, h('h1', { class: 'hg-name' }, spec.name), h('a', { class: 'hg-change', href: '#/learn?pick=1' }, 'Change jet')),
      h('p', { class: 'hg-meter' }, lamps,
        h('span', { class: 'hg-meter__text' }, `${st.doneCount} of ${st.total} lessons, ${goals.completed} of ${goals.total} goals`),
        h('a', { class: 'hg-meter__log', href: '#/progress' }, 'Flight log, all jets'))),
    h('div', { class: 'hg-head__cta' },
      h('a', { class: 'ui-btn ui-btn--primary ui-btn--l hg-next', href: '#/' + continuePath(p), id: 'hg-next' },
        h('span', { class: 'ui-btn__legend' }, nextText(st) + '  →')),
      h('p', { class: 'hg-head__hint' }, hint)));
}

/** Keys and procedures for the jet: the Reference destination, under the path. */
function referenceCard(spec: JetSpec, get: ProgressReader): HTMLElement {
  // The Reference page marks 'reference:<ac>:done' when it is opened.
  const opened = !!get(`reference:${spec.id}:done`);
  const bind = spec.role === 'fighter' ? headlineBind(spec) : null;
  return h('div', { class: 'hg-refrow' },
    h('a', {
      class: cx('hg-lesson', 'hg-lesson--ref'), href: '#/reference', dataset: { state: 'ref', route: 'reference' }, id: 'hg-lesson-reference',
      'aria-label': `Reference: ${REFERENCE_TITLE}. ${opened ? 'Opened' : 'Not opened yet'}.`,
    },
    h('span', { class: 'hg-lesson__num', 'aria-hidden': 'true' }, '+'),
    h('span', { class: 'hg-lesson__route' }, 'Reference'),
    h('span', { class: 'hg-lesson__state' }, h('span', { class: 'hg-lesson__lamp', 'aria-hidden': 'true' }), opened ? 'Opened' : 'Reference'),
    h('span', { class: 'hg-lesson__title' }, REFERENCE_TITLE),
    h('span', { class: 'hg-lesson__line' }, referenceLine(spec)),
    bind && spec.module === 'fc3' ? h('span', { class: 'hg-lesson__foot' }, bind.action, ' ', kbd(bind.keys))
      : bind ? h('span', { class: 'hg-lesson__foot' }, bind.action, h('span', { class: 'hg-hotas' }, bind.keys))
      : null));
}

/** Same heading and the same box as the finished section (about.ts), so nothing jumps when it arrives. */
function aboutPlaceholder(spec: AircraftSpec): HTMLElement {
  return h('section', { class: 'hg-about', 'aria-busy': 'true' }, aboutHeading(spec),
    h('div', { class: 'hg-hero' }, h('div', { class: 'hg-hero__view' }, h('div', { class: 'hg-hero__fallback' }, 'Loading the 3D view…'))));
}

/** An attack jet's own notes: the blurb, and its strengths and limits from src/data. */
function attackAbout(spec: JetSpec): HTMLElement {
  return h('section', { class: 'hg-about', id: 'hg-about', 'aria-labelledby': 'hg-about-h' },
    h('header', { class: 'hg-sechead' }, h('h2', { id: 'hg-about-h' }, `The ${spec.short}`)),
    h('div', { class: 'hg-band hg-band--first', id: 'hg-band' },
      h('div', { class: 'hg-band__tws' }, h('p', null, spec.blurb)),
      h('div', { class: 'hg-band__list' },
        h('h3', null, 'Strong in'),
        h('ul', { class: 'hg-list hg-list--plus' }, spec.strengths.map(s => h('li', null, s)))),
      h('div', { class: 'hg-band__list' },
        h('h3', null, 'Watch out for'),
        h('ul', { class: 'hg-list hg-list--minus' }, spec.limits.map(s => h('li', null, s))))));
}

// ============================================================================================ helpers

/** Edit the query part of the hash route without firing hashchange. */
function replaceHashParams(edit: (p: URLSearchParams) => void) {
  try {
    const raw = location.hash.replace(/^#\/?/, '');
    const [path, q = ''] = raw.split('?');
    const p = new URLSearchParams(q);
    edit(p);
    const qs = p.toString();
    history.replaceState(history.state, '', '#/' + path + (qs ? '?' + qs : ''));
  } catch { /* sandboxed history: harmless */ }
}
