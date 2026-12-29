/**
 * [OWNER: page-harm] HARM & SEAD (#/harm, the F/A-18C only). The pilot learns the radars the AGM-88C hunts, watches
 * how a HARM flies, then works the Hornet's HARM as DCS presents it: the stores page, the HARM format (SP, TOO with the
 * class filter and hand-off, PB with the UFC code, WPDSG and the HUD pull-up cues), Pullback, a live SEAD run, and five troubleshooting cases.
 * Every press is explained in the "What that did" log. Page-local logic (avionics.ts, sim.ts), drawing (ddi.ts,
 * ew.ts, hud.ts, ufc.ts), 3D (scene3d.ts, gallery3d.ts, models.ts). Facts: docs/research/fa18c-harm.md; trainer
 * rules in HARM_CAVEATS. Progress: harm:<lesson>:fa18c. Practice missions: public/missions.
 *
 * URL params: ?lesson=radars|homing|sp|too|pb|pullback|live|troubleshoot, ?shot=radars|homing|sp|too|too-hoff|pb-ufc|pb-cue|
 * pullback|live|troubleshoot (scripted pre-rolls for screenshots, never saved as progress), ?cam=chase|harm|site|top.
 * Troubleshooting deep links: ?lesson=troubleshoot&case=handoff|code|waypoint|silent|last.
 */
import { sound } from '../../ui/sound/mixer';
import { blast, Engine, fire, listen } from '../../ui/sound/flight';
import './cockpit.css';
import './style.css';
import { fmtAlt, fmtSpeed } from '../../app/format';
import { M_PER_FT, MPS_PER_KT } from '../../sim/units';
import type { Page, PageContext, PageFactory } from '../../app/page';
import { Stage, isWebGLAvailable } from '../../render';
import {
  h, cleanup, labLayout, consolePanel, segmented, button, coachBox, checklist, eventLog, callout, placard, bindKeys,
  disclosure, modal, screenBezel, lessonPicker, lessonHref, onlyChanged, type ModalHandle, type Tone,
} from '../../ui';
import { HarmAvionics, type ActionResult } from './avionics';
import { ALIC_TABLE, CLASS_MEANING, HARM_CAVEATS, SYSTEMS, SYSTEM_ORDER } from './data';
import { HarmDdi } from './ddi';
import { HornetHud } from '../../ui/displays/hornet/hud';
import { EwPage, createRwrLamps } from './ew';
import { createUfc } from './ufc';
import { HarmScene } from './scene3d';
import { mountGallery, type GalleryHandle } from './gallery3d';
import { buildBriefing } from './briefing';
import { createPbExplainer } from './pbExplain';
import { createSpExplainer } from './spExplain';
import { createTooExplainer } from './tooExplain';
import { createCageExplainer } from './cageExplain';
import type { Explainer } from './explainer';
import { buildAppendix } from './appendixView';
import { HarmSim, bearingDeg, wrapDeg, type SimSetup } from './sim';
import {
  FILMS, FILM_ORDER, HARM_LESSON_ORDER, LESSONS, MISSIONS, progressKey, type FilmId, type HarmLessonId, type HarmSnap,
} from './lessons';
import { TROUBLE_CASES, TROUBLE_ORDER, troubleId, troubleProgressKey, troubleComplete, type TroubleId } from './troubleshooting';
import type { HarmClass, Osb, Pullup, SystemId, VehicleId } from './types';

const SHOTS = ['radars', 'homing', 'sp', 'too', 'too-hoff', 'sp-explain', 'too-explain', 'cage-explain', 'pb-explain', 'pb-ufc', 'pb-cue', 'pullback', 'live', 'troubleshoot', 'appendix'] as const;
type Shot = typeof SHOTS[number];
type Cam = 'chase' | 'harm' | 'site' | 'top';
const SHOT_LESSON: Record<Shot, HarmLessonId> = {
  radars: 'radars', homing: 'homing', sp: 'sp', too: 'too', 'too-hoff': 'too', 'pb-explain': 'pb', 'sp-explain': 'sp', 'too-explain': 'too', 'cage-explain': 'too', appendix: 'pb', 'pb-ufc': 'pb', 'pb-cue': 'pb', pullback: 'pullback', live: 'live', troubleshoot: 'troubleshoot',
};

const NM = 1852;
const R2D = 180 / Math.PI;

/** Film setups for the homing lesson. */
function filmSetup(f: FilmId): SimSetup {
  const jet = { x: 0, z: 0, altFt: 25000, headingDeg: 0, speedKt: 450 };
  if (f === 'pb' || f === 'ac') return { jet, sites: [{ id: 'sa11', name: 'SA-11', system: 'sa11', at: { x: 0, z: -(f === 'ac' ? 40 : 30) * NM } }] };
  return { jet, sites: [{ id: 'sa6', name: 'SA-6', system: 'sa6', at: { x: 0, z: -22 * NM } }] };
}

const KEYS: [string, string][] = [
  ['M', 'Master Arm ARM / SAFE'],
  ['1 / 2', 'Master mode A/A / A/G'],
  ['I', 'HARM Sequence: step emitters (SP) or targets (TOO)'],
  ['C', 'Cage/Uncage: hand off (TOO), back to the highest threat (SP)'],
  ['RAlt+Space', 'Weapon release, the DCS key (hold it through a PB pull-up). On Windows the browser cannot have Alt+Space: Windows opens the window menu'],
  ['R (hold)', 'Weapon release in the browser, same as RAlt+Space; or hold the WEAPON RELEASE button'],
  ['RAlt+/', 'Sensor Control right: TDC to the HARM display'],
  ['E', 'Chaff (dispense switch forward)'],
  ['Left / Right arrow', 'Turn (trainer autopilot)'],
  ['Down / Up arrow', 'Nose up / nose down (trainer autopilot)'],
];

const factory: PageFactory = (): Page => {
  const bag = cleanup();
  /** Same-route URL change (lesson picker, Next, Back): applied in place by the mounted page. */
  let applyParams: ((next: URLSearchParams) => boolean) | null = null;

  function mount(ctx: PageContext): void {
    const params = ctx.params;
    const shot = SHOTS.find(s => s === params.get('shot')) ?? null;
    const lessonParam = params.get('lesson') as HarmLessonId | null;
    let lesson: HarmLessonId = shot ? SHOT_LESSON[shot] : lessonParam && HARM_LESSON_ORDER.includes(lessonParam) ? lessonParam : 'radars';
    let trouble: TroubleId = params.has('case') ? troubleId(params.get('case'))
      : TROUBLE_ORDER.find(id => ctx.app.getProgress(troubleProgressKey(id)) !== true) ?? 'handoff';
    const currentLesson = () => lesson === 'troubleshoot' ? TROUBLE_CASES[trouble].lesson : LESSONS[lesson];
    let cam: Cam = (['chase', 'harm', 'site', 'top'] as const).find(c => c === params.get('cam')) ?? 'chase';
    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ------------------------------------------------------------------ state
    const engine = new Engine();
    let sim = new HarmSim({ jet: { x: 0, z: 0, altFt: 25000, headingDeg: 0, speedKt: 450 }, sites: [] });
    let av = new HarmAvionics(sim, []);
    let evCursor = 0, uiClock = 0, stepIdx = 0, timeScale = 1;
    let ended = false, scripted = false;
    let result: ModalHandle | null = null;
    let film: FilmId | null = null, filmT = 0, filmLaunched = false, filmQuiet = false;
    const visited = new Set<SystemId>(), watched = new Set<FilmId>();
    let kills: VehicleId[] = [], misses: string[] = [], lockSeen = false;
    let pullupChosen: Pullup | null = null;
    let system: SystemId = 'sa6';
    let lastLesson: HarmLessonId | null = null;
    let shotRunning = !!shot;

    // ------------------------------------------------------------------ displays
    const ddiCanvas = h('canvas', { class: 'harm-ddi-canvas', 'aria-label': 'Right DDI: stores page and HARM format. Click a pushbutton.' }) as HTMLCanvasElement;
    const ewCanvas = h('canvas', { class: 'harm-ddi-canvas', 'aria-label': 'Left DDI: EW page. Click HUD (pushbutton 14).' }) as HTMLCanvasElement;
    const hudCanvas = h('canvas', { class: 'harm-hud-canvas', 'aria-label': 'Head-up display' }) as HTMLCanvasElement;
    const ddi = new HarmDdi(ddiCanvas, n => onOsb(n));
    const ew = new EwPage(ewCanvas, n => { if (n === 14) act(av.toggleEwHud(), 'EW page'); });
    const hud = new HornetHud(hudCanvas);
    const lamps = createRwrLamps();
    const ufc = createUfc({ id: 'harm-ufc', onKey: k => act(av.ufcKey(k), `UFC ${k}`) });
    bag.add(() => { ddi.dispose(); ew.dispose(); hud.dispose(); ufc.dispose(); });

    const hudBezel = screenBezel({ label: 'HUD', id: 'harm-hud', content: hudCanvas, aspect: '1', class: 'harm-hud-bezel' });
    const ewBezel = screenBezel({ label: 'LEFT DDI · EW', id: 'harm-ew', content: ewCanvas, aspect: '1', class: 'harm-ddi-bezel' });
    const ddiBezel = screenBezel({ label: 'RIGHT DDI · STORES', id: 'harm-ddi', content: ddiCanvas, aspect: '1', class: 'harm-ddi-bezel' });

    // Left panel: Master Arm, master mode. HSI: waypoint and WPDSG.
    const armBtn = button({ label: 'MASTER ARM: SAFE', size: 's', keys: 'M', onClick: () => act(av.toggleMasterArm(), 'Master Arm') });
    const aaBtn = button({ label: 'A/A', size: 's', keys: '1', onClick: () => act(av.setMaster('AA'), 'A/A') });
    const agBtn = button({ label: 'A/G', size: 's', keys: '2', onClick: () => act(av.setMaster('AG'), 'A/G') });
    /** A button held like a HOTAS switch: down on press, up on release or when the pointer leaves. */
    const hold = (label: string, keys: string | undefined, title: string, down: () => void, up: () => void, primary = false) => {
      const b = button({ label, size: 's', keys, title, lamp: primary, variant: primary ? 'primary' : 'cap' });
      bag.on(b.el, 'pointerdown', (e: Event) => { (e as PointerEvent).preventDefault(); down(); });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) bag.on(b.el, ev, up);
      return b;
    };
    // Every command is on screen too: keyboard layouts differ (Right Alt is AltGr on many), and Windows keeps Alt+Space
    // for the window menu. The DCS keys still work where the browser lets them through; R is a browser substitute.
    const releaseBtn = hold('WEAPON RELEASE', 'R', 'Hold to release (RAlt+Space in DCS)', () => release(true), () => release(false), true);
    const tap = (label: string, keys: string, title: string, run: () => void) => button({ label, size: 's', keys, title, onClick: run }).el;
    const fly = (label: string, title: string, set: () => void, clear: () => void) => hold(label, undefined, title, set, clear).el;
    const pitch0 = (d: number) => () => { if (sim.jet.pitchCmd === d) sim.jet.pitchCmd = 0; };
    const turn0 = (d: number) => () => { if (sim.jet.turnCmd === d) sim.jet.turnCmd = 0; };
    // Overlays on the 3D view, so every control is visible without scrolling the strip.
    const hotas = h('div', { class: 'harm-ov', id: 'harm-hotas', role: 'group', 'aria-label': 'HOTAS' },
      h('div', { class: 'harm-ov__row' }, h('span', { class: 'harm-ov__label' }, 'THROTTLE'),
        tap('SENSOR ► RIGHT DDI', 'RAlt+/', 'Sensor Control right: TDC to the HARM display', () => act(av.tdcToHarm(), 'Sensor Control right')),
        tap('HARM SEQ', 'I', 'HARM Sequence: step emitters (SP) or targets (TOO)', () => act(av.sequence(), 'HARM Sequence')),
        tap('CAGE', 'C', 'Cage/Uncage: hand off (TOO), highest threat (SP)', () => act(av.cage(), 'Cage/Uncage')),
        tap('CHAFF', 'E', 'Dispense switch forward', () => { if (sim.dropChaff()) { sound.play('chaff', { at: sim.jet.pos }); log.push('Chaff', { t: sim.t }); } })),
      h('div', { class: 'harm-ov__row' }, h('span', { class: 'harm-ov__label' }, 'STICK'), releaseBtn.el,
        fly('◄', 'Turn left (Left arrow)', () => { sim.jet.turnCmd = -1; }, turn0(-1)),
        fly('▲', 'Nose down (Up arrow)', () => { sim.jet.pitchCmd = -1; }, pitch0(-1)),
        fly('▼', 'Nose up (Down arrow)', () => { sim.jet.pitchCmd = 1; }, pitch0(1)),
        fly('►', 'Turn right (Right arrow)', () => { sim.jet.turnCmd = 1; }, turn0(1))));
    const wpText = h('span', { class: 'harm-hsi__wp', 'aria-live': 'polite' }, '—');
    const hsi = h('div', { class: 'harm-ov', id: 'harm-panel', role: 'group', 'aria-label': 'Cockpit panels' },
      h('div', { class: 'harm-ov__row' }, h('span', { class: 'harm-ov__label' }, 'RWR'), lamps.el),
      h('div', { class: 'harm-ov__row' }, h('span', { class: 'harm-ov__label' }, 'LEFT PANEL'), armBtn.el, aaBtn.el, agBtn.el),
      h('div', { class: 'harm-ov__row' }, h('span', { class: 'harm-ov__label' }, 'HSI'),
        button({ label: '◄', size: 's', ariaLabel: 'Previous waypoint', onClick: () => act(av.selectWaypoint(-1), 'HSI') }).el,
        wpText,
        button({ label: '►', size: 's', ariaLabel: 'Next waypoint', onClick: () => act(av.selectWaypoint(1), 'HSI') }).el,
        button({ label: 'WPDSG', size: 's', onClick: () => act(av.wpdsg(), 'HSI WPDSG') }).el));
    const ufcBlock = h('div', { class: 'ui-strip-block harm-ufc-block' }, placard('UFC'), ufc.el);

    // ------------------------------------------------------------------ console
    // Lessons are ?lesson= links: the URL is the state, so Back and shared links work. update() applies it.
    let urlParams = new URLSearchParams(params);
    const lessonLink = (id: HarmLessonId) => lessonHref('harm', urlParams, { lesson: id }, ['case', 'sys', 'scn']);
    const picker = lessonPicker<HarmLessonId>({
      id: 'harm-lessons', topic: 'HARM', header: false, value: lesson, href: lessonLink,
      items: HARM_LESSON_ORDER.map(id => ({ id, label: LESSONS[id].short, title: LESSONS[id].title, note: LESSONS[id].kind === 'brief' ? 'mission files, nothing to score' : undefined })),
      isDone: id => LESSONS[id].kind !== 'brief' && ctx.app.getProgress(progressKey(id)) === true,
    });
    bag.add(() => picker.destroy());
    bag.add(ctx.app.subscribe((_, what) => { if (what === 'progress') picker.refresh(); }));
    const goLesson = (id: HarmLessonId) => ctx.navigate(lessonLink(id).slice(2));
    applyParams = next => {
      if (!onlyChanged(urlParams, next, ['lesson', 'shot', 'case', 'sys', 'scn'])) return false;
      const want = next.get('lesson') as HarmLessonId | null;
      urlParams = new URLSearchParams(next);
      lesson = want && HARM_LESSON_ORDER.includes(want) ? want : 'radars';
      if (next.has('case')) trouble = troubleId(next.get('case'));
      restart();
      return true;
    };
    const troubleSeg = segmented<TroubleId>({
      id: 'harm-trouble-case', label: 'Troubleshooting case', fill: true, value: trouble,
      options: TROUBLE_ORDER.map(id => ({ value: id, label: TROUBLE_CASES[id].label })),
      onChange: id => { trouble = id; restart(); },
    });
    const troubleBrief = h('p', { class: 'harm-small' });
    const troubleStatus = h('p', { class: 'harm-small', 'aria-live': 'polite' });
    const troublePanel = h('div', { hidden: true }, troubleSeg.el, troubleBrief, troubleStatus);
    const coach = coachBox({ id: 'harm-coach' });
    let steps = checklist({ steps: [] });
    const stepsHost = h('div', null, steps.el);
    const restartBtn = button({ label: 'Restart', size: 's', onClick: () => restart() });
    const animRow = h('div', { class: 'harm-row harm-anim' }, h('span', { class: 'harm-small' }, 'Animated:'),
      button({ label: 'SP', size: 's', title: 'How an SP shot works', onClick: () => showDoc('sp') }).el,
      button({ label: 'Pullback', size: 's', title: 'How Pullback works', onClick: () => showDoc('pullback') }).el,
      button({ label: 'TOO', size: 's', title: 'How a TOO shot works', onClick: () => showDoc('too') }).el,
      button({ label: 'Cage/Uncage', size: 's', title: 'Cage/Uncage: what a hand-off is', onClick: () => showDoc('cage') }).el,
      button({ label: 'PB', size: 's', title: 'How a PB shot works', onClick: () => showDoc('pb') }).el);
    const apxBtn = button({ label: 'Code appendix', size: 's', onClick: () => showDoc('appendix') });
    const speedSeg = segmented<number>({
      id: 'harm-speed', ariaLabel: 'Time', size: 's', value: 1,
      options: [{ value: 1, label: '×1' }, { value: 2, label: '×2' }, { value: 4, label: '×4' }],
      onChange: v => { timeScale = v; },
    });
    const log = eventLog({ id: 'harm-log', max: 40, title: 'What that did', empty: 'Press something: every action is explained here.' });

    // Radar card (lesson "radars").
    const sysSeg = segmented<SystemId>({
      id: 'harm-system', label: 'System', fill: true, value: system,
      options: SYSTEM_ORDER.map(id => ({ value: id, label: SYSTEMS[id].nato.split(' ')[0]!, title: SYSTEMS[id].nato })),
      onChange: id => showSystem(id),
    });
    const card = h('div', { class: 'harm-card' });
    let emitting = true;
    const emitBtn = button({ label: 'Radars: transmitting', size: 's', onClick: () => { emitting = !emitting; gallery?.setEmitting(emitting); emitBtn.el.textContent = emitting ? 'Radars: transmitting' : 'Radars: off'; } });
    const radarPanel = consolePanel({ title: 'The battery', id: 'harm-radar', children: [sysSeg.el, card, h('div', { class: 'harm-row' }, emitBtn.el)] });

    // Film panel (lesson "homing").
    const filmText = h('ol', { class: 'harm-film__text' });
    const filmButtons = FILM_ORDER.map(f => button({ label: FILMS[f].label, size: 's', onClick: () => playFilm(f) }));
    const filmPanel = consolePanel({ title: 'Watch a shot', id: 'harm-film', children: [h('div', { class: 'harm-film__btns' }, filmButtons.map(b => b.el)), filmText] });

    // Missions panel.
    const missionSetup = h('p', { class: 'harm-small' });
    function updateMissionSetup() {
      const u = ctx.app.units;
      missionSetup.textContent = `Two single-player missions for the F/A-18C over the Caucasus: ${fmtAlt(25000 * M_PER_FT, u)}, ${fmtSpeed(450 * MPS_PER_KT, u)}, 4 × AGM-88C, 2 × AIM-9X, centreline tank. Copy them into Saved Games\\DCS\\Missions.`;
    }
    updateMissionSetup();
    bag.add(ctx.app.subscribe((_, what) => { if (what === 'units') updateMissionSetup(); }));
    const missionsPanel = consolePanel({
      title: 'Fly it in DCS', id: 'harm-missions',
      children: [
        missionSetup,
        h('ul', { class: 'harm-missions' }, MISSIONS.map(m => h('li', null,
          h('a', { href: `./missions/${m.file}`, download: m.file, class: 'harm-missions__file' }, m.title),
          h('span', { class: 'harm-small' }, m.text)))),
        h('p', { class: 'harm-small' }, 'Route: WP1 fence, WP2 on the SA-6 radar, WP3 between the SA-8 and SA-15, WP4 on the SA-11 Snow Drift, WP5 Kobuleti.'),
        button({ label: 'Open the mission guide', size: 's', onClick: () => goLesson('missions') }).el,
      ],
    });
    const kneeboard = disclosure({
      title: 'Kneeboard: emitter codes and classes', id: 'harm-kneeboard',
      content: h('div', null,
        h('table', { class: 'harm-table' },
          h('thead', null, h('tr', null, ['System', 'Radar', 'RWR', 'Drill class', 'PB code'].map(t => h('th', null, t)))),
          h('tbody', null, ALIC_TABLE.map(r => h('tr', null, h('td', null, r.system), h('td', null, r.radar), h('td', { class: 'harm-mono' }, r.rwr), h('td', { class: 'harm-mono' }, r.cls ?? '—'), h('td', { class: 'harm-mono' }, String(r.alic)))))),
        h('p', { class: 'harm-small' }, 'Lesson setup from the ED F/A-18C guide (p420). The mission DTC can assign other classes: ', (Object.keys(CLASS_MEANING) as HarmClass[]).map(k => `${k} ${CLASS_MEANING[k]}`).join(' · '), '.')),
    });
    const keysBox = disclosure({
      title: 'Keys', id: 'harm-keys',
      content: h('dl', { class: 'harm-keys' }, KEYS.flatMap(([k, t]) => [h('dt', null, h('kbd', null, k)), h('dd', null, t)])),
    });
    const caveats = disclosure({ title: 'Simplified and not verified', id: 'harm-caveats', content: h('ul', { class: 'harm-caveats' }, HARM_CAVEATS.map(c => h('li', null, c))) });
    const camSeg = segmented<Cam>({
      id: 'harm-cam', ariaLabel: 'Camera', size: 's', value: cam,
      options: [{ value: 'chase', label: 'Chase' }, { value: 'harm', label: 'HARM' }, { value: 'site', label: 'Site' }, { value: 'top', label: 'Top' }],
      onChange: c => { cam = c; scene?.setCamera(c); },
    });

    const viewport = h('div', { class: 'harm-viewport' });
    const sceneHost = h('div', { class: 'harm-host' });
    const galleryHost = h('div', { class: 'harm-host' });
    const briefHost = h('div', { class: 'harm-host harm-host--brief' }, buildBriefing());
    // Animated PB explainer and the code appendix: documents over the view; the drill pauses while one is open.
    type DocKind = 'sp' | 'pullback' | 'too' | 'cage' | 'pb' | 'appendix';
    let doc: DocKind | null = null;
    let anim: Explainer | null = null;
    bag.add(() => anim?.dispose());
    const apx = buildAppendix({ onClose: () => closeDoc() });
    const docHost = h('div', { class: 'harm-host harm-host--brief harm-host--doc', hidden: true });
    viewport.append(sceneHost, galleryHost, briefHost, docHost);

    const lab = labLayout({
      id: 'harm-lab', class: 'harm-lab',
      header: {
        title: 'HARM & SEAD',
        lede: 'Know the radars, see how a HARM flies, then work the Hornet\'s HARM: SP, TOO, PB and Pullback. Every press is explained.',
        meta: 'F/A-18C · AGM-88C HARM',
      },
      viewport,
      strip: [hudBezel.el, ewBezel.el, ddiBezel.el, ufcBlock],
      console: [
        consolePanel({ title: 'Lesson', id: 'harm-lesson-panel', actions: picker.status, children: [picker.el, troublePanel, coach.el, stepsHost, h('div', { class: 'harm-row' }, restartBtn.el, speedSeg.el), animRow, h('div', { class: 'harm-row' }, apxBtn.el)] }).el,
        radarPanel.el, filmPanel.el, log.el, missionsPanel.el, kneeboard, keysBox, caveats,
      ],
    });
    lab.overlay('tl', camSeg.el);
    lab.overlay('bl', hotas, hsi).classList.add('harm-controls');
    ctx.root.append(lab.el);

    // ------------------------------------------------------------------ 3D
    let stage: Stage | null = null;
    let scene: HarmScene | null = null;
    if (isWebGLAvailable()) {
      try {
        stage = new Stage(sceneHost, { autoPause: 'render', maxDpr: 1.5, environment: { surface: 'land', grid: false, hazeKm: 90 }, ariaLabel: 'HARM shot in 3D' });
        if (stage.env) stage.env.ground.receiveShadow = true; // the vehicles' sun shadows
        scene = new HarmScene(stage);
        stage.onFrame(dt => { if (dt > 0) tick(Math.min(dt, 0.1)); });
      } catch { stage = null; scene = null; }
    }
    if (!stage) {
      sceneHost.append(h('p', { class: 'harm-no3d' }, 'WebGL is not available: the 3D view is off. The cockpit and the lessons still run.'));
      let last = performance.now(), raf = 0;
      const loop = (now: number) => { tick(Math.min(0.1, (now - last) / 1000)); last = now; raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
      bag.add(() => cancelAnimationFrame(raf));
    }
    bag.add(() => { scene?.dispose(); stage?.dispose(); });
    let gallery: GalleryHandle | null = null;
    bag.add(() => gallery?.dispose());

    // ------------------------------------------------------------------ keys (one map)
    const turn = (d: number) => ({ down: () => { sim.jet.turnCmd = d; }, up: () => { if (sim.jet.turnCmd === d) sim.jet.turnCmd = 0; } });
    const pitch = (d: number) => ({ down: () => { sim.jet.pitchCmd = d; }, up: () => { if (sim.jet.pitchCmd === d) sim.jet.pitchCmd = 0; } });
    bag.add(bindKeys({
      'M': () => act(av.toggleMasterArm(), 'Master Arm (M)'),
      '1': () => act(av.setMaster('AA'), 'A/A (1)'),
      '2': () => act(av.setMaster('AG'), 'A/G (2)'),
      'I': () => act(av.sequence(), 'HARM Sequence (I)'),
      'C': () => act(av.cage(), 'Cage/Uncage (C)'),
      'RAlt+/': () => act(av.tdcToHarm(), 'Sensor Control right (RAlt+/)'),
      'RAlt+Space / R': { down: () => release(true), up: () => release(false) },
      'E': () => { if (sim.dropChaff()) { sound.play('chaff', { at: sim.jet.pos }); log.push('Chaff', { t: sim.t }); } },
      'ArrowLeft': turn(-1), 'ArrowRight': turn(1),
      'ArrowDown': pitch(1), 'ArrowUp': pitch(-1),
    }, window, { enabled: () => doc === null }));

    // ------------------------------------------------------------------ helpers
    function act(r: ActionResult, what: string): void {
      if (!what.startsWith('Weapon release')) sound.switchClick();
      log.push(h('span', null, h('b', null, `${what}: `), r.text), { t: sim.t, ...(r.tone ? { tone: r.tone } : r.ok ? {} : { tone: 'caution' as Tone }) });
      updateUi(true);
    }

    /** Weapon release pressed (true) or let go (false), from RAlt+Space, R or the on-screen button. */
    function release(held: boolean): void {
      // The lamp follows the button even when the avionics already let go (a launch clears releaseHeld).
      releaseBtn.setLit(held);
      if (held === av.releaseHeld) return;
      const r = av.setRelease(held);
      if (r) act(r, 'Weapon release');
    }

    function showDoc(kind: DocKind): void {
      doc = kind;
      anim?.dispose();
      anim = null;
      const opts = { reducedMotion: reduced, onClose: () => closeDoc() };
      if (kind === 'sp' || kind === 'pullback') anim = createSpExplainer({ ...opts, scenario: kind === 'sp' ? 'sp' : 'pullback' });
      else if (kind === 'too') anim = createTooExplainer(opts);
      else if (kind === 'cage') anim = createCageExplainer(opts);
      else if (kind === 'pb') anim = createPbExplainer(opts);
      docHost.replaceChildren(anim ? anim.el : apx.el);
      docHost.hidden = false;
      lab.el.classList.add('harm--doc');
      docHost.scrollTop = 0;
      hotas.hidden = hsi.hidden = camSeg.el.hidden = true;
      anim?.play();
      updateUi(true);
      log.push(anim ? 'Animated guide: the drill is paused until you close it.' : 'Code appendix (ED guide pp420-422). The drill is paused.', { t: sim.t });
    }

    function closeDoc(refresh = true): void {
      if (!doc) return;
      doc = null;
      anim?.stop();
      docHost.hidden = true;
      lab.el.classList.remove('harm--doc');
      const k = currentLesson().kind;
      hotas.hidden = hsi.hidden = camSeg.el.hidden = k === 'gallery' || k === 'brief';
      if (refresh) updateUi(true);
    }

    function onOsb(n: Osb): void {
      const wasPb = av.mode === 'PB' && av.page === 'HARM';
      act(av.osb(n), `Right DDI pushbutton ${n}`);
      if (wasPb && (n === 1 || n === 2)) pullupChosen = av.pullup;
    }

    function showSystem(id: SystemId): void {
      system = id;
      visited.add(id);
      sysSeg.set(id, false);
      gallery?.show(id);
      const s = SYSTEMS[id];
      card.replaceChildren(
        h('h4', { class: 'harm-card__title' }, `${s.nato} · ${s.name}`),
        h('p', null, s.summary),
        h('ul', { class: 'harm-card__list' }, s.vehicles.map(v => h('li', null, h('b', null, v.name), ` — ${v.role}`, v.radar ? '' : ' (no radar)'))),
        h('table', { class: 'harm-table' },
          h('thead', null, h('tr', null, ['Radar', 'Job', 'RWR', 'Class', 'PB code'].map(t => h('th', null, t)))),
          h('tbody', null, s.radars.map(r => h('tr', null, h('td', null, r.name), h('td', null, r.job), h('td', { class: 'harm-mono' }, r.rwr), h('td', { class: 'harm-mono' }, r.cls ?? '—'), h('td', { class: 'harm-mono' }, String(r.alic)))))),
        callout({ kind: 'note', title: 'HARM target', body: s.harmTarget }),
        h('ul', { class: 'harm-small' }, s.figures.map(f => h('li', null, f))),
        h('p', { class: 'harm-small' }, s.inMissions ? `In the missions: ${s.inMissions}` : 'Not in the practice missions.'),
      );
      updateUi(true);
    }

    function newSim(setup: SimSetup, waypoints: ReturnType<NonNullable<typeof LESSONS['sp']['setup']>>['waypoints'] | null): void {
      sound.reset();
      sim = new HarmSim(setup);
      const pos = (id: string) => ({ ...sim.sites.find(s => s.id === id)!.vehicles[0]!.pos });
      av = new HarmAvionics(sim, waypoints ? waypoints(pos) : []);
      evCursor = 0; kills = []; misses = []; lockSeen = false; pullupChosen = null;
    }

    function playFilm(f: FilmId): void {
      film = f; filmT = 0; filmLaunched = false; filmQuiet = false;
      newSim(filmSetup(f), null);
      scene?.setCamera(cam === 'chase' ? 'harm' : cam);
      filmText.replaceChildren(...FILMS[f].narration.map(t => h('li', null, t)));
      log.push(h('b', null, FILMS[f].title), { t: 0 });
      filmButtons.forEach((b, i) => b.el.classList.toggle('is-active', FILM_ORDER[i] === f));
    }

    function stepFilm(dt: number): void {
      if (!film) return;
      filmT += dt;
      const j = sim.jet;
      if (film === 'ac' && !filmLaunched) {
        j.pitchCmd = j.pitchRad * R2D < 42 ? 1 : 0;
        if (j.pitchRad * R2D >= 40) { sim.launchPb(sim.sites[0]!.vehicles[0]!.pos, 107, 'AC'); filmLaunched = true; j.pitchCmd = 0; }
        return;
      }
      if (!filmLaunched && filmT > 1.5) {
        filmLaunched = true;
        if (film === 'pb') sim.launchPb(sim.sites[0]!.vehicles[0]!.pos, 107, 'HRM');
        else sim.launchAt(`${sim.sites[0]!.id}:0`);
      }
      if (film === 'shutdown' && filmLaunched && !filmQuiet && filmT > 16) {
        filmQuiet = true;
        sim.sites[0]!.active = false;
      }
      // Turn away after the shot, as a pilot would.
      if (filmLaunched && filmT > 6) j.turnCmd = Math.abs(wrapDeg(j.headingRad * R2D)) < 60 ? -1 : 0;
    }

    // ------------------------------------------------------------------ lesson lifecycle
    function updateTroubleStatus(): void {
      const completed = TROUBLE_ORDER.filter(id => ctx.app.getProgress(troubleProgressKey(id)) === true);
      troubleStatus.textContent = `Completed ${completed.length}/${TROUBLE_ORDER.length}${completed.length ? ': ' + completed.map(id => TROUBLE_CASES[id].label).join(', ') : '. Fix each setup, then confirm the hit.'}`;
    }

    function restart(): void {
      result?.destroy(); result = null;
      ended = false; scripted = false; stepIdx = 0; film = null;
      // A new attempt starts fresh: radars looked at and films watched before (or by a scripted pre-roll) do not count.
      visited.clear(); watched.clear();
      const def = currentLesson();
      picker.set(lesson);
      troublePanel.hidden = lesson !== 'troubleshoot';
      troubleSeg.set(trouble, false);
      troubleBrief.textContent = def.goal;
      updateTroubleStatus();
      steps = checklist({ steps: def.steps.map(s => ({ id: s.id, text: s.text, keys: s.keys })) });
      stepsHost.replaceChildren(steps.el);
      log.clear();
      log.push(def.goal, { t: 0 });
      lab.el.classList.toggle('harm--gallery', def.kind === 'gallery' || def.kind === 'brief');
      lab.el.classList.toggle('harm--film', def.kind === 'film');
      radarPanel.el.hidden = def.kind !== 'gallery';
      filmPanel.el.hidden = def.kind !== 'film';
      sceneHost.hidden = def.kind === 'gallery' || def.kind === 'brief';
      galleryHost.hidden = def.kind !== 'gallery';
      briefHost.hidden = def.kind !== 'brief';
      camSeg.el.hidden = def.kind === 'gallery' || def.kind === 'brief';
      hotas.hidden = hsi.hidden = def.kind === 'gallery' || def.kind === 'brief';
      animRow.hidden = currentLesson().kind !== 'drill';
      if (doc) closeDoc(false);
      // Entering the PB lesson starts with the animated explainer (not on 'Again', not in scripted shots).
      const firstDoc: Partial<Record<HarmLessonId, DocKind>> = { sp: 'sp', too: 'too', pb: 'pb', pullback: 'pullback' };
      const auto = firstDoc[lesson];
      if (auto && lastLesson !== lesson && !shotRunning) showDoc(auto);
      lastLesson = lesson;
      if (def.kind === 'gallery') {
        if (!gallery) gallery = mountGallery(galleryHost, { reducedMotion: reduced, ariaLabel: 'SAM battery in 3D: drag to orbit' });
        newSim({ jet: { x: 0, z: 0, altFt: 25000, headingDeg: 0, speedKt: 450 }, sites: [] }, null);
        showSystem(system);
      } else if (def.kind === 'brief') {
        newSim({ jet: { x: 0, z: 0, altFt: 25000, headingDeg: 0, speedKt: 450 }, sites: [] }, null);
        briefHost.scrollTop = 0;
      } else if (def.kind === 'film') {
        newSim(filmSetup('direct'), null);
        filmText.replaceChildren(h('li', null, 'Pick a shot above to watch it.'));
      } else {
        const s = def.setup!();
        newSim(s.sim, s.waypoints);
        if (lesson === 'troubleshoot') { TROUBLE_CASES[trouble].prepare(av); readEvents(); }
      }
      scene?.setCamera(def.kind === 'film' ? 'harm' : cam);
      stage?.requestRender();
      updateUi(true);
    }

    function snapshot(): HarmSnap {
      const j = sim.jet;
      const first = sim.sites[0];
      const away = first ? Math.abs(wrapDeg(bearingDeg(j.pos, first.vehicles[0]!.pos) - j.headingRad * R2D)) > 90 : false;
      return {
        masterArm: av.masterArm, master: av.master, harmSelected: av.harmSelected, page: av.page, mode: av.mode, tdc: av.tdcOnHarm,
        cls: av.cls, ewHud: av.ewHud, hrmOvrd: av.hrmOvrd,
        spCue: av.harmSelected ? av.spCue()?.emitter.radar.rwr ?? null : null,
        tooBox: av.mode === 'TOO' ? av.tooBox()?.emitter.radar.rwr ?? null : null,
        handoff: av.handoffKey ? av.contacts().find(c => c.key === av.handoffKey)?.emitter.radar.rwr ?? null : null,
        ufcOn: av.ufcOn, ufcOption: av.ufcOption, pbCode: av.pbCode, pullupChosen,
        designated: av.designatedPoint()?.name ?? null,
        inRange: av.mode === 'PB' && !!av.pbState()?.inRange,
        launches: av.launches, pullbackShots: av.pullbackShots, kills, lockSeen, jetAlive: j.alive, turnedAway: away,
        visited: [...visited], watched: [...watched],
      };
    }

    function tick(dt: number): void {
      const def = currentLesson();
      // Films keep playing once the Homing lesson is complete (the pilot may watch them again).
      if (def.kind !== 'gallery' && def.kind !== 'brief' && (!ended || def.kind === 'film') && !doc) {
        sound.time(timeScale); listen(stage?.camera);
        const sdt = dt * timeScale;
        stepFilm(sdt);
        sim.step(sdt);
        const auto = av.update();
        if (auto) act(auto, 'Weapon release (held)');
        readEvents();
        if (sim.contacts().some(c => c.lockedYou)) lockSeen = true;
        if (sim.jet.alive) engine.update('fa18c', sim.jet.pos, sim.jet.speed);
        else engine.stop();
        fire(sim.sites.flatMap(site => site.vehicles).find(v => !v.alive)?.pos);
      } else if (doc) sound.time(0);
      else { sound.time(1); engine.stop(); fire(); }
      scene?.update(sim.scene());
      drawDisplays();
      uiClock += dt;
      if (uiClock > 0.1) { uiClock = 0; updateUi(false); }
    }

    function readEvents(): void {
      for (; evCursor < sim.events.length; evCursor++) {
        const e = sim.events[evCursor]!;
        if (e.type === 'harm-launch') sound.play('launch', { at: sim.jet.pos, rate: .86 });
        if (e.type === 'jet-hit') sound.play('hit-own');
        if (e.type === 'sam-launch' || e.type === 'harm-kill') {
          const site = sim.sites.find(x => x.id === e.siteId);
          if (e.type === 'sam-launch' && site) sound.play('sam-launch', { at: site.vehicles[0].pos });
          if (e.type === 'harm-kill') {
            const target = site?.vehicles.find(v => v.id === e.vehicle);
            if (target) blast(target.pos);
          }
        }
        const tone: Tone | undefined = e.type === 'harm-kill' ? 'ok' : e.type === 'jet-hit' || e.type === 'sam-launch' ? 'warning'
          : e.type === 'harm-miss' || e.type === 'harm-lost' || e.type === 'radar-quiet' || e.type === 'lock' ? 'caution' : undefined;
        log.push(e.text, { t: e.t, ...(tone ? { tone } : {}) });
        if (e.type === 'harm-kill') kills = [...kills, e.vehicle];
        if (e.type === 'harm-miss') misses = [...misses, e.reason];
        if ((e.type === 'harm-kill' || e.type === 'harm-miss') && film) {
          watched.add(film);
          const f = film;
          setTimeout(() => { if (film === f) log.push('Pick the next shot, or watch it again.', { t: sim.t }); }, 0);
        }
        if (e.type === 'jet-hit') fail();
      }
    }

    function drawDisplays(): void {
      const cur = currentLesson().steps[stepIdx];
      const hint = !ended ? cur?.hint : undefined;
      ddi.draw(av.formatView(hint?.ddi ?? null));
      ew.draw(av.ewView(hint?.ew ?? null));
      hud.draw(av.hudView());
      ufc.draw(av.ufcView(hint?.ufc ?? null));
      lamps.set(av.ewView().lamps);
    }

    function updateUi(force: boolean): void {
      if (doc) {
        coach.set(doc === 'appendix' ? 'Close the appendix to return.' : 'Select “Close: fly the drill” to use the cockpit.',
          'The drill is paused. Cockpit keys are inactive.');
        return;
      }
      const def = currentLesson();
      const snap = snapshot();
      while (!ended && stepIdx < def.steps.length && def.steps[stepIdx]!.check(snap)) { steps.setDone(def.steps[stepIdx]!.id); stepIdx++; }
      steps.setCurrent(def.steps[stepIdx]?.id ?? null);
      if (!ended && def.steps.length && stepIdx >= def.steps.length) complete();
      const cur = def.steps[stepIdx];
      let tone: Tone | null = null;
      let why = cur?.why ?? def.goal;
      const pb = av.pullbackLabel();
      if (!ended && pb === 'HARM') { why = 'Pullback ready: HARM in the HUD. Weapon release now.'; tone = 'warning'; }
      else if (!ended && pb === 'PLBK') { why = 'A radar has locked you. PLBK: Pullback is inhibited (HRM OVRD boxed).'; tone = 'caution'; }
      // Out of HARMs with the job unfinished (misses, or a radar that went quiet with HARMs in the air): say so.
      if (!ended && def.kind === 'drill' && av.station === null && !sim.harms.some(m => m.alive)) {
        why = lesson === 'troubleshoot'
          ? 'No HARMs remain and the assigned radar was not destroyed. Restart this case to rearm, then check the target and setup before firing.'
          : 'No HARMs remain and the lesson is not finished. Restart to rearm.';
        tone = 'caution';
      }
      if (force || cur) coach.set(cur ? cur.text : def.steps.length ? 'Lesson complete.' : 'Read the guide, download a mission, then fly it.', why, tone);
      armBtn.el.textContent = `MASTER ARM: ${av.masterArm ? 'ARM' : 'SAFE'}`;
      armBtn.el.classList.toggle('is-active', av.masterArm);
      aaBtn.el.classList.toggle('is-active', av.master === 'AA');
      agBtn.el.classList.toggle('is-active', av.master === 'AG');
      const wp = av.waypoints[av.wpIdx];
      wpText.textContent = wp ? `${wp.name}${av.designated ? ' · TGT' : ''}` : '—';
      ddiBezel.setLabel(av.page === 'SMS' ? 'RIGHT DDI · STORES' : `RIGHT DDI · HARM ${av.page === 'HARM' ? av.mode : av.page}`);
    }

    function complete(): void {
      if (ended) return;
      ended = true;
      const def = currentLesson();
      if (!scripted) {
        if (lesson === 'troubleshoot') {
          ctx.app.setProgress(troubleProgressKey(trouble), true);
          if (troubleComplete(key => ctx.app.getProgress(key))) ctx.app.setProgress(progressKey(lesson), true);
        } else ctx.app.setProgress(progressKey(lesson), true);
      }
      updateTroubleStatus();
      const nextCase = lesson === 'troubleshoot' ? TROUBLE_ORDER.find(id => id !== trouble && ctx.app.getProgress(troubleProgressKey(id)) !== true) : undefined;
      const next = HARM_LESSON_ORDER[HARM_LESSON_ORDER.indexOf(lesson) + 1];
      const lines = def.kind === 'drill'
        ? [`HARMs fired: ${av.launches}`, `Radars killed: ${kills.length}`, ...(misses.length ? [`Misses: ${misses.map(m => m === 'lost' ? 'radar went quiet' : m === 'no-emitter' ? 'no radar of that code' : 'hit the ground').join(', ')}`] : [])]
        : ['Done. The steps are ticked in the lesson panel.'];
      result = modal({
        id: 'harm-debrief', title: `${def.title}: complete${scripted ? ' (scripted demo, not saved)' : ''}`, within: lab.view, tone: 'ok', open: true,
        body: h('div', null, h('ul', null, lines.map(l => h('li', null, l)))),
        actions: [
          { label: 'Again', onClick: () => restart(), id: 'harm-again' },
          ...(nextCase ? [{ label: `Next: ${TROUBLE_CASES[nextCase].label}`, primary: true, id: 'harm-next-case', onClick: () => { trouble = nextCase; restart(); } }] : next ? [{ label: `Next: ${LESSONS[next].short}`, primary: true, id: 'harm-next', onClick: () => goLesson(next) }] : []),
        ],
      });
      bag.add(() => result?.destroy());
    }

    function fail(): void {
      if (ended) return;
      ended = true;
      result = modal({
        id: 'harm-fail', title: 'You were hit', within: lab.view, tone: 'warning', open: true,
        body: h('div', null, h('p', null, 'Their missile needed the radar until impact. Kill the radar first, or beam the site and drop chaff (E) when you see a launch.')),
        actions: [{ label: 'Try again', primary: true, onClick: () => restart(), id: 'harm-retry' }],
      });
      bag.add(() => result?.destroy());
    }

    // ------------------------------------------------------------------ start, pre-rolls
    restart();
    if (shot) preroll(shot);
    shotRunning = false;

    function run(sec: number, stop: () => boolean = () => false): void {
      for (let i = 0; i < sec * 30 && !stop() && !ended; i++) tick(1 / 30);
    }

    /** Scripted pilot for screenshots (never saved as progress). */
    function preroll(s: Shot): void {
      scripted = true;
      const setup = () => { av.toggleMasterArm(); av.setMaster('AG'); av.osb(6); };
      switch (s) {
        case 'radars': showSystem(params.get('sys') as SystemId ?? 'sa11'); break;
        case 'homing': playFilm('pb'); run(25); break;
        case 'sp': setup(); av.toggleEwHud(); run(2); av.setRelease(true); av.setRelease(false); run(14); break;
        case 'too': setup(); av.osb(4); av.tdcToHarm(); run(2); break;
        case 'too-hoff': setup(); av.osb(4); av.tdcToHarm(); av.osb(11); av.osb(9); av.cage(); run(1); break;
        case 'pb-explain': showDoc('pb'); anim?.seek(Number(params.get('t') ?? 14.5)); break;
        case 'sp-explain': showDoc(params.get('scn') === 'pullback' ? 'pullback' : 'sp'); anim?.seek(Number(params.get('t') ?? 13)); break;
        case 'cage-explain': showDoc('cage'); anim?.seek(Number(params.get('t') ?? 6.2)); break;
        case 'too-explain': showDoc('too'); anim?.seek(Number(params.get('t') ?? 15.5)); break;
        case 'appendix': showDoc('appendix'); break;
        case 'pb-ufc': setup(); av.osb(3); av.osb(14); av.ufcKey('OPT4'); av.ufcKey('1'); av.ufcKey('0'); av.ufcKey('7'); run(1); break;
        case 'pb-cue': setup(); av.osb(3); av.osb(14); av.ufcKey('OPT4'); ['1', '0', '7', 'ENT'].forEach(k => av.ufcKey(k as '1')); av.osb(1); pullupChosen = 'HRM'; av.selectWaypoint(1); av.wpdsg(); run(1); sim.jet.pitchCmd = 1; run(0.6); sim.jet.pitchCmd = 0; break;
        case 'pullback': av.toggleMasterArm(); av.osb(16); run(60, () => av.pullbackLabel() === 'HARM'); run(1); break;
        case 'troubleshoot': run(0.1); break;
        case 'live': setup(); av.osb(4); av.tdcToHarm(); run(40); break;
      }
      if (!params.get('cam') && s !== 'radars') scene?.setCamera(s === 'homing' ? 'harm' : 'chase');
      updateUi(true);
    }
  }

  return { mount, update: next => applyParams?.(next) ?? false, unmount() { applyParams = null; bag.dispose(); } };
};

export default factory;
