/**
 * [OWNER: page-rwr-trainer] #/rwr: study the selected jet's RWR at a glance, then prove it in a quiz.
 * Two modes, named Study and Quiz on the page ('Learn' is the top-bar destination, so the page does not reuse it).
 * Study: the RWR big in the centre with a numbered anatomy guide, and a sandbox plan with draggable
 * threats. Quiz: generated pictures on the RWR alone, answered by tap, clock or choice, then the truth.
 *
 * URL params: ?mode=learn|quiz (learn is Study; the values stay for existing links), ?ac=<FighterId> (sets the jet
 * once, then drops the param),
 * study: ?shot=demo|lock|sarh|fox3|busy|clear|part-<id>, ?tab=parts|cues|misreads;
 * quiz: ?diff=easy|medium|hard, ?timer=1, ?kind=<QuestionKind>, ?seed=<n>, ?shot=answer|wrong (a scripted answer,
 * not counted in the run or saved).
 */
import './style.css';
import type { Page, PageFactory } from '../../app/page';
import { AIRCRAFT } from '../../data/aircraft';
import type { FighterId } from '../../data/types';
import { RWRS } from '../../data/rwr';
import { button, h, cleanup, pageHeader, publishLessonPosition, segmented, toggle } from '../../ui';
import { RwrAudio } from '../../ui/displays';
import { type ModeController, type ModeHost, RWR_SHORT } from './common';
import { mountLearn } from './learn';
import { mountQuiz } from './quizView';
import { DONE_AT } from './quiz';

/** The URL value: 'learn' is the Study mode. */
type Mode = 'learn' | 'quiz';

const factory: PageFactory = (): Page => {
  const bag = cleanup();
  let raf = 0;
  let mode: ModeController | null = null;
  let audio: RwrAudio | null = null;

  return {
    mount(ctx) {
      // ?ac=<id>: select that jet once (screenshots, links), then drop the param so the top bar keeps working.
      const acParam = ctx.params.get('ac');
      if (acParam !== null) {
        const rest = new URLSearchParams(ctx.params);
        rest.delete('ac');
        const qs = rest.toString();
        history.replaceState(history.state, '', `#/rwr${qs ? '?' + qs : ''}`);
        if (acParam in AIRCRAFT && acParam !== ctx.app.aircraft) {
          ctx.app.setAircraft(acParam as FighterId);   // the router remounts this page for the new jet
          return;
        }
      }

      const spec = ctx.app.spec;
      const rs = RWRS[spec.rwr];
      let current: Mode = ctx.params.get('mode') === 'quiz' ? 'quiz' : 'learn';

      audio = new RwrAudio({ rwr: spec.rwr, volume: 0.18 });
      const audioTgl = toggle({
        id: 'rwrt-audio', label: 'RWR audio', style: 'switch', size: 's', value: false,
        disabled: !RwrAudio.supported, title: RwrAudio.supported ? 'Stylised search, lock and launch tones' : 'No WebAudio in this browser',
        onChange: v => { if (!audio) return; if (v) void audio.start(); else audio.stop(); },
      });
      const modeSeg = segmented<Mode>({
        id: 'rwrt-mode', ariaLabel: 'Mode', value: current, size: 's',
        options: [
          { value: 'learn', label: 'Study', title: 'Study the receiver part by part and place threats in a sandbox' },
          { value: 'quiz', label: 'Quiz', title: 'Scored: read pictures on the receiver alone' },
        ],
        onChange: m => switchMode(m),
      });
      const lede = h('span');
      const quizBtn = button({ id: 'rwrt-start-quiz', label: 'Start the quiz', size: 's', variant: 'primary', onClick: () => switchMode('quiz') });
      // The lesson counts right answers in one run: the best run so far goes to the top bar, and Study says what finishes it.
      const best = () => Number(ctx.app.getProgress(`rwr:${spec.id}:best`) ?? 0) || 0;
      const isDone = () => ctx.app.getProgress(`rwr:${spec.id}:done`) === true;
      const showGoal = () => {
        const n = Math.min(DONE_AT, best());
        publishLessonPosition(bag, { topic: 'RWR quiz', noun: 'Right answer', index: n - 1, total: DONE_AT, done: n, free: false });
        lede.textContent = current === 'quiz'
          ? `Read the picture, answer, then see the truth. ${DONE_AT} right in one run marks the lesson done.`
          : isDone() ? `Lesson done, best run ${best()} right. Place threats around you and watch ${RWR_SHORT[spec.rwr]} react.`
            : `To finish the lesson: ${DONE_AT} right in one quiz run. Study here first: place threats and watch ${RWR_SHORT[spec.rwr]} react.`;
        quizBtn.el.hidden = current === 'quiz';
      };
      bag.add(ctx.app.subscribe((_, what) => { if (what === 'progress') showGoal(); }));
      bag.add(() => publishLessonPosition(bag, null));
      const head = pageHeader({
        title: 'RWR trainer', compact: true, class: 'rwrt__head',
        meta: `${spec.short} · ${rs.name}`,
        lede,
        actions: h('div', { class: 'rwrt__actions' }, quizBtn.el, modeSeg.el, audioTgl.el),
      });
      const left = h('div', { class: 'rwrt__left' });
      const centre = h('div', { class: 'rwrt__centre' });
      const right = h('div', { class: 'rwrt__right' });
      const root = h('div', { class: 'rwrt', id: 'rwrt', dataset: { mode: current, rwr: spec.rwr } }, head, left, centre, right);
      ctx.root.append(root);
      bag.add(() => root.remove());

      const t0 = performance.now();
      const host: ModeHost = { app: ctx.app, spec, left, centre, right, params: ctx.params, now: () => (performance.now() - t0) / 1000 };

      let first = true;
      function switchMode(m: Mode) {
        // Screenshot / link params (shot, kind, seed, tab) apply to the first mount only.
        if (!first) {
          const keep = new URLSearchParams();
          for (const k of ['diff', 'timer']) { const v = ctx.params.get(k); if (v !== null) keep.set(k, v); }
          host.params = keep;
        }
        first = false;
        mode?.unmount();
        mode = null;
        left.replaceChildren(); centre.replaceChildren(); right.replaceChildren();
        current = m;
        root.dataset.mode = m;
        modeSeg.set(m);
        showGoal();
        const qs = new URLSearchParams(host.params);
        qs.delete('ac');
        qs.set('mode', m);
        history.replaceState(history.state, '', `#/rwr?${qs.toString()}`);
        mode = m === 'learn' ? mountLearn(host) : mountQuiz(host);
      }
      switchMode(current);

      const frame = () => {
        raf = requestAnimationFrame(frame);
        if (!mode) return;
        const t = host.now();
        mode.frame(t);
        if (audio?.enabled) audio.update(mode.contacts(), t);
      };
      raf = requestAnimationFrame(frame);
    },

    unmount() {
      cancelAnimationFrame(raf);
      raf = 0;
      mode?.unmount();
      mode = null;
      audio?.dispose();
      audio = null;
      bag.dispose();
    },
  };
};

export default factory;
