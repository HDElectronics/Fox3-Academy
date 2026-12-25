/**
 * Fleet progress (#/progress): existing local completions. The whole fleet first, one row per jet in a fixed order, then
 * the selected jet lesson by lesson, grouped by lesson-path step (src/app/lessonPath.ts) so it reads like the Learn
 * path. ?shot=empty|mixed|complete is a read-only preview.
 */
import './style.css';
import type { PageFactory } from '../../app/page';
import { AIRCRAFT } from '../../data/aircraft';
import type { AircraftId } from '../../data/types';
import { cx, h, cleanup, jetNickname, pageHeader } from '../../ui';
import { notSavingNote } from '../../app/notSaving';
import type { ProgressReader } from '../../app/learningProgress';
import { fleetProgress, goalName, pathProgress, progressTotals, previewProgress, type JetProgress, type ProgressGoal } from './model';

const factory: PageFactory = () => {
  const bag = cleanup();
  return {
    mount(ctx) {
      const preview = previewProgress(ctx.params.get('shot'));
      const root = h('div', { class: 'progress-page' });
      ctx.root.append(root);
      const render = () => {
        const get: ProgressReader = preview ?? (key => ctx.app.getProgress(key));
        const jets = fleetProgress(get);
        const totals = progressTotals(jets);
        const selected = ctx.app.jet;
        root.replaceChildren(
          pageHeader({
            title: 'Flight log',
            meta: ctx.app.saving ? 'All aircraft · Saved in this browser' : 'All aircraft · Not saved',
            lede: 'What you have completed, jet by jet, and the next lesson for each.',
            class: 'progress-intro',
            actions: h('dl', { class: 'progress-summary', 'aria-label': 'Fleet progress' },
              stat('Goals completed', `${totals.completed} / ${totals.total}`),
              stat('Jets started', `${totals.started} / ${jets.length}`),
              stat('Jets complete', `${totals.finished} / ${jets.length}`)),
          }),
          ...(ctx.app.saving ? [] : [notSavingNote()]),
          ...(preview ? [h('p', { class: 'progress-empty' }, 'Preview data. Saved progress is unchanged.')] : []),
          fleetTable(jets, selected, get),
          jetLog(jets.find(j => j.id === selected)!, get),
          h('p', { class: 'progress-note' }, 'A lesson counts as done when every goal on its page is. Progress does not sync between devices. Only lessons available for each jet count.'),
        );
      };
      render();
      bag.add(ctx.app.subscribe((_, what) => { if (what === 'progress') render(); }));
    },
    unmount() { bag.dispose(); },
  };
};
export default factory;

function stat(label: string, value: string): HTMLElement {
  return h('div', null, h('dt', null, label), h('dd', null, value));
}

/** 'Start' on a jet not begun, 'Continue' after, null once everything is complete. */
function nextLink(jet: JetProgress, primary: boolean): HTMLElement {
  if (!jet.next) return h('span', { class: 'progress-complete' }, 'All complete');
  return h('a', { class: cx('progress-continue', 'ui-btn', 'ui-btn--s', primary && 'ui-btn--primary'), href: jet.next.href },
    `${jet.completed ? 'Continue' : 'Start'}: ${goalName(jet.next)} →`);
}

function fleetTable(jets: readonly JetProgress[], selected: AircraftId, get: ProgressReader): HTMLElement {
  return h('div', { class: 'ui-surface progress-fleet' }, h('table', { class: 'ui-table' },
    h('thead', null, h('tr', null, ['Jet', 'Lessons', 'Goals', 'Best', 'Next'].map(c => h('th', { scope: 'col' }, c)))),
    h('tbody', null, jets.map(jet => {
      const path = pathProgress(jet.id, get), spec = AIRCRAFT[jet.id];
      return h('tr', { class: jet.id === selected ? 'is-hl' : undefined, dataset: { aircraft: jet.id, selected: String(jet.id === selected) } },
        h('th', { scope: 'row' }, h('b', null, spec.short), h('span', { class: 'progress-fleet__name' }, jetNickname(jet.id)),
          jet.id === selected ? h('span', { class: 'ui-sr' }, ', your selected jet') : null),
        h('td', null, h('span', { class: 'progress-lamps', 'aria-hidden': 'true' },
          path.steps.map(s => h('span', { class: cx('progress-lamp', s.complete && 'is-on', !s.complete && s.done > 0 && 'is-part'), title: s.link.label }))),
        h('span', { class: 'progress-fleet__count' }, `${path.status.doneCount} of ${path.status.total}`)),
        h('td', { class: 'is-mono' }, `${jet.completed} of ${jet.total}`),
        h('td', { class: 'is-mono' }, jet.scores.map(s => h('div', null, `${s.short} ${s.value}`))),
        h('td', null, nextLink(jet, jet.id === selected)));
    }))));
}

const status = (done: boolean, text?: string) =>
  h('span', { class: 'progress-status', dataset: { done: String(done) } }, text ?? (done ? 'Done' : 'To do'));
const goalItem = (goal: ProgressGoal) => h('li', null, h('a', { href: goal.href, title: goal.label }, goalName(goal)), status(goal.done));

/** The selected jet: every goal under its lesson-path step, in columns. */
function jetLog(jet: JetProgress, get: ProgressReader): HTMLElement {
  const spec = AIRCRAFT[jet.id], path = pathProgress(jet.id, get);
  const num = (n: string) => h('span', { class: 'progress-step__num', 'aria-hidden': 'true' }, n);
  const steps = path.steps.map((s, i) => {
    if (s.total === 1) return h('li', { class: 'progress-step' }, h('div', { class: 'progress-step__row' }, h('a', { href: s.goals[0]!.href }, num(String(i + 1)), s.link.label), status(s.complete)));
    return h('li', { class: 'progress-step' },
      h('div', { class: 'progress-step__row' }, h('span', null, num(String(i + 1)), s.link.label), status(s.complete, s.complete ? 'Done' : `${s.done} of ${s.total}`)),
      h('ul', { class: 'progress-goals' }, s.goals.map(goalItem)));
  });
  // A fighter's BVR sortie is its own goal after the path; an attack jet's sortie is a lesson of its pages.
  const sortie = jet.goals.find(g => g.id === 'sortie');
  if (sortie) steps.push(h('li', { class: 'progress-step' }, h('div', { class: 'progress-step__row' }, h('a', { href: sortie.href }, num('→'), 'Fly: ' + sortie.label), status(sortie.done))));
  return h('section', { class: 'ui-surface progress-jet', 'aria-labelledby': 'progress-jet-h' },
    h('h2', { id: 'progress-jet-h' }, `${spec.short}, lesson by lesson`),
    h('ol', { class: 'progress-steps' }, steps));
}
