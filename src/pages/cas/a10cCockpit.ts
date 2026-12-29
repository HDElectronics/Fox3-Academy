/**
 * [OWNER: page-cas] A-10C II cockpit for the CAS page and the Targeting pod & Mavericks page: the HUD over the forward
 * view, the left MFCD (TAD or MSG page), the right MFCD (TGP page with the pod video, or the MAV page with the
 * AGM-65D / H seeker video), the ALR-69 for the sortie, the HOTAS buttons, the key map and the
 * display views built from the sim. The HOTAS logic lives in a10cHotas.ts (pure, tested). Keys from PROCEDURES.a10c
 * (docs/research/a10c.md §1): TMS LCtrl+arrows, DMS Home/End/Delete/PageDown, China Hat V/C, Coolie U/J/H/K, slew
 * ; . , /, Insert laser, M master mode; weapon release RAlt+Space and gun Space are the A-10C default list (community,
 * labelled). WILCO / CNTCO and LSS (OSB 6) are buttons: no keyboard default was found. The page merges `keys` into its
 * single bindKeys map and routes the CMS digits through the radio menu fallback (`cmsKeys`).
 * With `host.cdu` (the CAS page) the cockpit also has the CDU and the AAP (`cduPanel`, docs/research/a10c-cdu.md §1):
 * the screen with its 8 line select keys, the function select keys, the keypad (MK = overhead mark), the AAP STEER PT
 * dial and STEER toggle; the CDU steerpoint is then the steerpoint everywhere (`steerpoint()`). The CDU keys have no
 * verified keyboard default, so they are buttons; typing on the computer keyboard into the scratchpad is a trainer
 * shortcut (click the screen). Without `host.cdu` (the Targeting pod & Mavericks page) there is no CDU.
 */
import { sound } from '../../ui/sound/mixer';
import { Quaternion, Vector3 } from 'three';
import { AG_WEAPONS } from '../../data/agWeapons';
import { PROCEDURES } from '../../data/procedures';
import type { Aircraft, EntityId } from '../../sim/types';
import type { World } from '../../sim/world';
import { D2R, relBearing } from '../../sim/math';
import { predictImpact, spotFor } from '../../sim/agWeapons';
import { tgpFovDeg, tgpViewWidthM } from '../../sim/tgp';
import type { ShkvalTv } from '../../render/attack';
import { vFovDeg, type ForwardView } from '../../render/forwardView';
import { UNIT_PER_M, orientationQuaternion } from '../../render/units';
import {
  h, screenBezel, button, placard, keyHint, disclosure, mobileAction, segmented, type ButtonHandle, type Cleanup, type KeyMap, type KeyHandler,
} from '../../ui';
import {
  RwrDisplay, A10cHud, A10cTadPage, A10cTgpPage, A10cMsgPage, A10cMavPage, A10cCduScreen, TAD_RING, CDU_ASPECT, cduRowCentre,
  type A10cHudView, type TgpPageView, type TadView, type MsgPageView, type MavPageView, type HudMavCue,
} from '../../ui/displays';
import { noseOffsetM, holdAngleAltitude } from '../strike/cockpit';
import { A10cHotas, type HotasHost, type HotasSwitch } from './a10cHotas';
import { A10cCdu, type CduFsk, type CduInit, type CduLsk, type SteerPtDial } from './a10cCdu';
import type { JtacController } from './jtac';
import type { XZ } from './scenario';

/** HUD field of view across the canvas (deg) and boresight height: the display's defaults. */
const HUD_FOV = 26, HUD_BORE = 0.4;
const NM = 1852, KT = 1.943844, FT = 3.28084;
const _pos = new Vector3(), _q = new Quaternion(), _dir = new Vector3();
/** Maverick seeker picture field of view (deg), WIDE and NARO. Trainer values, not verified. */
export const MAV_FOV_DEG = { wide: 6, narrow: 3 } as const;
const isDh = (w: string | null | undefined): w is 'agm65d' | 'agm65h' => w === 'agm65d' || w === 'agm65h';

export interface A10cCockpitHost {
  bag: Cleanup;
  world(): World;
  me(): Aircraft;
  /** The JTAC, or null on pages without one. */
  jtac(): JtacController | null;
  steerpoint(): XZ & { name: string };
  targets(): readonly EntityId[];
  friendlies(): { id: EntityId; label: string }[];
  log(text: string, opts?: { t?: number; tone?: 'ok' | 'caution' | 'warning' }): void;
  canFire(): boolean;
  onReleaseRejected?(reason: string): void;
  /** Leave out the MSG page buttons (WILCO / CNTCO) on pages without a datalink tasking. */
  noMsg?: boolean;
  /**
   * The CDU start database for the current scenario (INIT POSIT and the flight plan). With it the cockpit has a CDU
   * whose steerpoint replaces `steerpoint()`. Called at creation (the scenario must exist) and on every resetInputs().
   */
  cdu?: () => CduInit;
}

export interface A10cCockpit {
  hotas: A10cHotas;
  /** The CDU, or null without `host.cdu`. */
  cdu: A10cCdu | null;
  /** The CDU and AAP panel (the page shows it in the 3D view area), or null without `host.cdu`. */
  cduPanel: HTMLElement | null;
  /** The steerpoint: the CDU steerpoint when there is a CDU, else `host.steerpoint()`. */
  steerpoint(): XZ & { name: string };
  hudBezel: { el: HTMLElement };
  leftBezel: { el: HTMLElement };
  /** The right MFCD (TGP or MAV page): the page shows it big with the TV camera. */
  tgpBezel: { el: HTMLElement };
  rwrBezel: { el: HTMLElement };
  touchPad: HTMLElement;
  controlRows: HTMLElement[];
  keyList: HTMLElement;
  mobileActions: HTMLElement[];
  releaseBtn: ButtonHandle;
  keys: KeyMap;
  /** Countermeasure keys (CMS 7 / 8 / 9 / 0): the page passes them as the radio menu's digit fallback. */
  cmsKeys: Record<string, KeyHandler>;
  step(dt: number): void;
  resetInputs(): void;
  draw(podCam: ShkvalTv | null, showRwr: boolean, hudCam?: ForwardView | null): void;
  updateLamps(): void;
  /** Selected store, count, its laser code (unless `withCode` is false) and the master mode. */
  storeText(withCode?: boolean): string;
  hudView(): A10cHudView;
  tgpView(image: CanvasImageSource | null): TgpPageView;
  mavView(image: CanvasImageSource | null): MavPageView;
  tadView(): TadView;
  msgView(): MsgPageView | null;
}

export function createA10cCockpit(host: A10cCockpitHost): A10cCockpit {
  const { bag } = host;
  const world = host.world, me = host.me;
  const log = (text: string, tone?: 'ok' | 'caution') => host.log(text, { t: world().t, ...(tone ? { tone } : {}) });
  let cdu: A10cCdu | null = null;
  const steerpoint = (): XZ & { name: string } => {
    if (!cdu) return host.steerpoint();
    const sp = cdu.steerpoint();
    return { x: sp.x, z: sp.z, name: sp.id };
  };
  const hotasHost: HotasHost = {
    world, me, jtac: host.jtac, steerpoint, targets: host.targets, friendlies: host.friendlies,
    log, canFire: host.canFire, onReleaseRejected: host.onReleaseRejected,
    marked: m => cdu?.onMark(m),
    // Long presses use the wall clock: the page caps the sim dt, so at a low frame rate sim time runs slow.
    now: () => performance.now() / 1000,
    // DMS Forward / Aft with the HUD as SOI steps the STEER PT database (M p.552, p.563); only with a CDU.
    ...(host.cdu ? { steer: (d: 1 | -1) => cdu?.steer(d) } : {}),
  };
  const hotas = new A10cHotas(hotasHost);
  if (host.cdu) {
    cdu = new A10cCdu({
      groundHeightM: (x, z) => world().groundHeight(x, z),
      marks: () => hotas.marks,
      log,
      // A mark made the steerpoint is also the SPI by default (M p.563): the TMS Aft Long path.
      steerChanged: sp => { if (sp.kind === 'mark') hotas.spiToSteerpoint(); },
    }, host.cdu());
  }
  const slew = { up: 0, down: 0, left: 0, right: 0 };
  const applySlew = () => hotas.slew(slew.right - slew.left, slew.up - slew.down);
  let noseDir: -1 | 0 | 1 = 0, noseHeldS = 0, holdGamma: number | null = null;
  const nosePress = (d: -1 | 1) => { if (noseDir !== d) { noseDir = d; noseHeldS = 0; holdGamma = null; } };
  const noseRelease = () => { if (noseDir) { noseDir = 0; holdGamma = me().pitch; } };

  // ------------------------------------------------------------------ displays
  const hudCanvas = h('canvas', { class: 'strk-canvas', 'aria-label': 'A-10C II HUD' });
  const tadCanvas = h('canvas', { class: 'strk-canvas cas-mfcd__canvas', 'aria-label': 'Left MFCD: TAD page. Click to put the TAD cursor there.' });
  const msgCanvas = h('canvas', { class: 'strk-canvas', 'aria-label': 'Left MFCD: MSG page with the digital 9-line', hidden: true });
  const tgpCanvas = h('canvas', { class: 'strk-canvas cas-mfcd__canvas', 'aria-label': 'Right MFCD: TGP page. Click to point the pod there.' });
  const mavCanvas = h('canvas', { class: 'strk-canvas cas-mfcd__canvas', 'aria-label': 'Right MFCD: MAV page. Click to make it the SOI.', hidden: true });
  const rwrCanvas = h('canvas', { class: 'strk-canvas', 'aria-label': 'ALR-69 radar warning display' });
  const hudBezel = screenBezel({ id: 'cas-a10-hud', label: 'HUD', aspect: '1', content: hudCanvas, class: 'strk-hud' });
  const leftBezel = screenBezel({ id: 'cas-a10-left', label: 'Left MFCD', aspect: '1', content: h('div', { class: 'cas-mfcd__pages' }, tadCanvas, msgCanvas), class: 'cas-mfcd' });
  const tgpBezel = screenBezel({ id: 'cas-a10-tgp', label: 'Right MFCD · TGP', aspect: '1', content: h('div', { class: 'cas-mfcd__pages' }, tgpCanvas, mavCanvas), class: 'cas-mfcd cas-tgp' });
  const rwrBezel = screenBezel({ id: 'cas-a10-rwr', label: 'ALR-69', aspect: '1', content: rwrCanvas, class: 'strk-rwr' });
  const hud = new A10cHud(hudCanvas, { fovDeg: HUD_FOV, boreY: HUD_BORE });
  const tad = new A10cTadPage(tadCanvas);
  const msg = new A10cMsgPage(msgCanvas);
  const tgp = new A10cTgpPage(tgpCanvas);
  const mav = new A10cMavPage(mavCanvas);
  let mavRenderKey = '', lastPage: 'tgp' | 'mav' | '' = '';
  const rwr = new RwrDisplay(rwrCanvas, { rwr: 'alr69' });
  bag.add(() => { hud.dispose(); tad.dispose(); msg.dispose(); tgp.dispose(); mav.dispose(); rwr.dispose(); });
  bag.on(tadCanvas, 'click', (e: Event) => clickTad(e as MouseEvent));
  bag.on(tgpCanvas, 'click', (e: Event) => clickTgp(e as MouseEvent));
  bag.on(mavCanvas, 'click', () => hotas.setSoi('mav'));

  // ------------------------------------------------------------------ buttons
  const cap = (label: string, aria: string, fn: () => void, keys?: string, lamp = false) =>
    button({ label, size: 's', ariaLabel: aria, onClick: () => { sound.switchClick(); fn(); }, keepCase: true, lamp, ...(keys ? { keys } : {}) });
  const holdPad = (label: string, aria: string, set: (v: number) => void) => {
    const b = h('button', { type: 'button', class: 'ui-btn strk-pad__btn', 'aria-label': aria }, label);
    const on = () => { set(1); applySlew(); }, off = () => { set(0); applySlew(); };
    bag.on(b, 'pointerdown', (e: Event) => { e.preventDefault(); on(); });
    for (const t of ['pointerup', 'pointerleave', 'pointercancel']) bag.on(b, t, off);
    return b;
  };
  const tap = (sw: HotasSwitch, long = false) => () => hotas.tap(sw, long);
  const soiHud = cap('HUD', 'SOI to the HUD (Coolie Up Short)', tap('coolieU'), 'U', true);
  const soiTad = cap('TAD', 'SOI to the left MFCD TAD (Coolie Left Long)', tap('coolieL', true), 'H', true);
  const soiTgp = cap('TGP', 'SOI to the right MFCD TGP page (Coolie Right Long)', () => hotas.setSoi('tgp'), 'K', true);
  const soiMav = cap('MAV', 'SOI to the right MFCD MAV page (Coolie Right Short shows it, Right Long makes it SOI)', () => hotas.setSoi('mav'), undefined, true);
  const pageBtn = cap('TAD / MSG', 'Left MFCD page (Coolie Left Short)', tap('coolieL'));
  const rPageBtn = cap('TGP / MAV', 'Right MFCD page (Coolie Right Short)', tap('coolieR'));
  const tmsFs = cap('TMS Fwd', 'TMS Forward Short: track, hook', tap('tmsF'), 'LCtrl+Up');
  const tmsFl = cap('TMS Fwd Long', 'TMS Forward Long: set SPI', tap('tmsF', true));
  const tmsAs = cap('TMS Aft', 'TMS Aft Short: INR, unhook', tap('tmsA'), 'LCtrl+Down');
  const tmsAl = cap('TMS Aft Long', 'TMS Aft Long: SPI to the steerpoint', tap('tmsA', true));
  const tmsLs = cap('TMS Left', 'TMS Left Short: clear NEW TASKING', tap('tmsL'), 'LCtrl+Left');
  const tmsRs = cap('TMS Right', 'TMS Right Short: markpoint at the TGP, MAV or TAD cursor point', tap('tmsR'), 'LCtrl+Right');
  // CDU MK: overhead markpoint. No keyboard default was verified, so the key is a button only.
  const mkBtn = cap('CDU MK', 'CDU MK key: overhead markpoint', () => { hotas.markOverhead(); });
  const slave = cap('Slave to SPI', 'China Hat Forward Long: slave all sensors to the SPI', tap('chF', true), 'V');
  const fovBtn = cap('FOV', 'China Hat Forward Short: TGP WIDE / NARO', tap('chF'));
  const zoomTo = (sw: 'dmsF' | 'dmsA') => () => { if (hotas.soi !== 'tgp') hotas.setSoi('tgp'); hotas.tap(sw); };
  const zoomIn = cap('Zoom in', 'DMS Forward with the TGP as SOI: zoom in (0Z–9Z)', zoomTo('dmsF'), 'Home');
  const zoomOut = cap('Zoom out', 'DMS Aft with the TGP as SOI: zoom out', zoomTo('dmsA'), 'End');
  const toStp = cap('TGP to STPT', 'China Hat Aft Long: TGP to the steerpoint', tap('chA', true), 'C');
  const recage = cap('MAV recage', 'China Hat Aft Short with the MAV page as SOI: recage the Maverick', () => { if (hotas.soi === 'tgp') hotas.setSoi('mav'); hotas.tap('chA'); });
  const lssBtn = button({ label: 'LSS · OSB 6', size: 's', lamp: true, keepCase: true, ariaLabel: 'TGP page OSB 6: laser spot search', onClick: () => hotas.toggleLss() });
  const laserBtn = button({ label: 'Laser', size: 's', lamp: true, keepCase: true, keys: 'Insert', ariaLabel: 'Fire the laser: latch on or off (Insert: hold to fire)', onClick: () => hotas.toggleLaserLatch() });
  const wilcoBtn = button({ label: 'WILCO · OSB 19', size: 's', lamp: true, keepCase: true, ariaLabel: 'MSG page OSB 19: WILCO', onClick: () => { if (host.jtac()?.wilco()) log('WILCO: tasking accepted', 'ok'); } });
  const cntcoBtn = button({ label: 'CNTCO · OSB 7', size: 's', keepCase: true, ariaLabel: 'MSG page OSB 7: cannot comply', onClick: () => { if (host.jtac()?.cntco()) log('CNTCO: tasking refused'); } });
  const masterBtn = cap('M Master', 'Master mode NAV, GUNS, CCIP, CCRP', () => { log(`Master mode ${hotas.cycleMaster()}`); }, 'M');
  const profBtn = cap('Profile', 'DMS Right Short with the HUD as SOI: next weapon profile', tap('dmsR'), 'PageDown');
  // Weapon release is held: a bomb in CCRP drops when the cue reaches the reticle, letting go cancels.
  const releaseBtn = button({ label: 'Release', variant: 'primary', lamp: true, keys: 'RAlt+Space', onClick: e => { if (e.detail === 0) hotas.pressRelease(); } });
  bag.on<PointerEvent>(releaseBtn.el, 'pointerdown', e => { if (e.button !== 0) return; releaseBtn.el.setPointerCapture(e.pointerId); hotas.pressRelease(); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) bag.on(releaseBtn.el, ev, () => hotas.letGoRelease());
  const flareBtn = cap('CMS flares', 'Countermeasures: flares', () => cms());

  /** 3 × 3 slew pad with TMS Forward Short in the middle (one in the strip for touch, one in Controls). */
  const slewGrid = (cls: string) => h('div', { class: cls },
    h('span'), holdPad('▲', 'Slew up', v => { slew.up = v; }), h('span'),
    holdPad('◀', 'Slew left', v => { slew.left = v; }), cap('TMS', 'TMS Forward Short', tap('tmsF')).el, holdPad('▶', 'Slew right', v => { slew.right = v; }),
    h('span'), holdPad('▼', 'Slew down', v => { slew.down = v; }), h('span'));
  const touchPad = h('div', { class: 'ui-strip-block strk-touch' }, placard('Slew'), slewGrid('strk-pad'));
  // Two caps per row (the SOI row takes four short ones), so a label and its key chip always fit.
  const row = (...els: HTMLElement[]) => h('div', { class: `strk-row cas-a10-row${els.length > 2 ? ' cas-a10-row--4' : ''}` }, ...els);
  const slewPad = slewGrid('strk-pad cas-a10-pad');
  const controlRows = [
    placard('SOI (Coolie)'), row(soiHud.el, soiTad.el, soiTgp.el, soiMav.el), row(pageBtn.el, rPageBtn.el),
    placard('TMS'), row(tmsFs.el, tmsFl.el), row(tmsAs.el, tmsAl.el), row(tmsLs.el, tmsRs.el),
    placard('Slew'), slewPad,
    placard('China Hat · TGP · MAV'), row(slave.el, toStp.el), row(fovBtn.el, recage.el), row(zoomIn.el, zoomOut.el),
    placard('Laser'), row(lssBtn.el, laserBtn.el),
    ...(host.noMsg ? [] : [placard('MSG page'), row(wilcoBtn.el, cntcoBtn.el)]),
    placard('Weapons'), row(masterBtn.el, profBtn.el), row(flareBtn.el, mkBtn.el), releaseBtn.el,
  ];
  const binds = PROCEDURES.a10c.binds;
  const keyList = disclosure({
    title: 'A-10C II keys', id: 'cas-a10-keys',
    content: h('div', { class: 'strk-keys' },
      binds.map(b => keyHint({ label: `${b.keys}: ${b.action}`, keys: b.keyboard ?? (b.group === 'weapons' ? (b.keys === 'Weapon release' ? 'RAlt+Space' : 'Space') : 'none'), note: b.note })),
      keyHint({ label: 'LSS, WILCO, CNTCO: MFCD buttons (OSB 6, 19, 7)', keys: 'click', note: 'No keyboard default found.' }),
      host.cdu ? keyHint({ label: 'DMS Fwd / Aft with the HUD as SOI: next / previous steerpoint (STEER PT database)', keys: 'Home / End' }) : null,
      host.cdu ? keyHint({ label: 'CDU and AAP: buttons on the CDU camera view', keys: 'click', note: 'No verified DCS keyboard default. Typing on your keyboard after clicking the CDU screen is a trainer shortcut.' }) : null,
      keyHint({ label: 'Turn left / right (trainer steering)', keys: 'Left / Right' }),
      keyHint({ label: 'Nose down / nose up (trainer pitch)', keys: 'Up / Down' })),
  });
  const mRel = mobileAction(releaseBtn.el), mTms = mobileAction(tmsFs.el, 'TMS'), mSpi = mobileAction(tmsFl.el, 'SPI');
  bag.add(() => { mRel.destroy(); mTms.destroy(); mSpi.destroy(); });

  // ------------------------------------------------------------------ CDU and AAP
  const cduUi = cdu ? buildCdu(cdu) : null;

  /**
   * The CDU (screen, LSKs beside rows 3/5/7/9, FSKs, keypad) and the AAP (PAGE fixed at OTHER, STEER PT dial,
   * STEER toggle), research §1. Every key is a button; the hidden text input takes computer-keyboard typing.
   */
  function buildCdu(c: A10cCdu) {
    const canvas = h('canvas', { class: 'strk-canvas cas-cdu__canvas', 'aria-label': 'CDU screen. Click to type on your keyboard.' });
    const screen = new A10cCduScreen(canvas);
    bag.add(() => screen.dispose());
    const bezel = screenBezel({ id: 'cas-a10-cdu', label: 'CDU', aspect: String(CDU_ASPECT), content: canvas, class: 'cas-cdu__bezel' });
    const key = (label: string, aria: string, fn: () => void, cls?: string) =>
      button({ label, size: 's', keepCase: true, ariaLabel: aria, onClick: () => { sound.switchClick(); fn(); }, ...(cls ? { class: cls } : {}) }).el;
    const lskCol = (side: 'L' | 'R') => {
      const col = h('div', { class: `cas-cdu__lsks cas-cdu__lsks--${side.toLowerCase()}` });
      for (const r of [3, 5, 7, 9] as const) {
        const k = `${side}${r}` as CduLsk;
        const b = key('', `CDU line select key ${k}`, () => c.lsk(k), 'cas-cdu__lsk');
        b.title = k;
        b.style.top = `${(cduRowCentre(r) * 100).toFixed(3)}%`;
        col.append(b);
      }
      return col;
    };
    bezel.glass.append(lskCol('L'), lskCol('R'));
    const fsk = h('div', { class: 'cas-cdu__fsk' },
      (['SYS', 'NAV', 'WP', 'OSET', 'FPM', 'PREV'] as CduFsk[]).map(k => key(k, `CDU function select key ${k}`, () => c.fsk(k))));
    const digits = h('div', { class: 'cas-cdu__digits' },
      ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '/'].map(d => key(d, `CDU key ${d}`, () => c.key(d))));
    const letters = h('div', { class: 'cas-cdu__letters' },
      Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)).map(l => key(l, `CDU key ${l}`, () => c.key(l))));
    const fn = h('div', { class: 'cas-cdu__fn' },
      key('BCK', 'CDU BCK: backspace', () => c.bck()),
      key('SPC', 'CDU SPC: space', () => c.space()),
      key('CLR', 'CDU CLR: clear the scratchpad', () => c.clr()),
      key('FA', 'CDU FA: fault acknowledge, clears MARK', () => c.fa()),
      key('MK', 'CDU MK: overhead markpoint', () => { hotas.markOverhead(); }),
      key('± ▲', 'CDU ± rocker up', () => c.rocker(1)),
      key('± ▼', 'CDU ± rocker down', () => c.rocker(-1)));
    const unit = h('div', { class: 'cas-cdu__unit' }, h('div', { class: 'cas-cdu__head' }, bezel.el, fsk), h('div', { class: 'cas-cdu__pad' }, digits, letters), fn);

    const dial = segmented<SteerPtDial>({
      id: 'cas-cdu-steerpt', ariaLabel: 'AAP STEER PT dial', size: 's', fill: true, value: c.dial, class: 'cas-cdu__dial',
      options: (['FLT PLAN', 'MARK', 'MISSION'] as const).map(v => ({ value: v, label: v })),
      onChange: v => c.setDial(v),
    });
    const aap = h('div', { class: 'cas-cdu__aap', role: 'group', 'aria-label': 'AAP (Auxiliary Avionics Panel)' },
      placard('AAP · PAGE'),
      h('div', { class: 'cas-cdu__fixed', 'aria-label': 'AAP PAGE dial: OTHER (fixed)' }, 'OTHER'),
      h('p', { class: 'cas-cdu__note' }, 'POSITION, STEER and WAYPT info pages are not modelled.'),
      placard('AAP · STEER PT'), dial.el,
      placard('AAP · STEER'),
      h('div', { class: 'cas-cdu__steer' },
        key('▲', 'AAP STEER toggle up: next steerpoint', () => c.steer(1)),
        key('▼', 'AAP STEER toggle down: previous steerpoint', () => c.steer(-1))));

    // Trainer shortcut: a visually hidden text field takes keyboard typing while focused (click the screen).
    // bindKeys ignores keys typed in a text field, so the cockpit keys stay quiet. The CDU owns the text.
    const kbd = h('input', {
      type: 'text', class: 'cas-cdu__kbd', 'aria-label': 'CDU scratchpad keyboard entry',
      autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
    });
    bag.on(canvas, 'click', () => kbd.focus());
    // Focus ring on the screen while the keyboard entry is on.
    bag.on(kbd, 'focus', () => bezel.el.classList.add('is-typing'));
    bag.on(kbd, 'blur', () => bezel.el.classList.remove('is-typing'));
    bag.on<KeyboardEvent>(kbd, 'keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab') return;
      e.preventDefault();
      if (e.key === 'Escape') kbd.blur();
      else if (e.key === 'Backspace') c.bck();
      else if (e.key === 'Delete') c.clr();
      else if (e.key === ' ') c.space();
      else if (e.key.length === 1) c.key(e.key);
    });
    // Soft keyboards and IME commit text without usable key events: feed it to the CDU and keep the field empty.
    bag.on(kbd, 'input', () => {
      for (const ch of kbd.value) { if (ch === ' ') c.space(); else c.key(ch); }
      kbd.value = '';
    });
    // Clicking a CDU key while typing keeps the keyboard entry on (the key does not take the focus).
    bag.on<MouseEvent>(unit, 'mousedown', e => {
      if (document.activeElement === kbd && (e.target as Element | null)?.closest('button')) e.preventDefault();
    });
    const hint = h('p', { class: 'cas-cdu__hint' },
      'Click the screen to type on your keyboard (trainer shortcut, Esc to stop). The CDU keys have no verified keyboard default.');
    const panel = h('div', { class: 'cas-cdu', id: 'cas-a10-cdu-panel', role: 'group', 'aria-label': 'A-10C II CDU and AAP' }, unit, aap, hint, kbd);
    return {
      panel,
      draw(t: number) {
        screen.draw({ t, lines: c.lines(), cursorCol: c.cursorCol() });
        if (dial.value !== c.dial) dial.set(c.dial, false);
      },
    };
  }

  // ------------------------------------------------------------------ keys
  // bindKeys calls up() without an event when the window loses focus: drop the press rather than finish it.
  const hold = (sw: HotasSwitch) => ({ down: () => { sound.switchClick(); hotas.press(sw); }, up: (e?: KeyboardEvent) => (e ? hotas.release(sw) : hotas.cancel(sw)) });
  const slewKey = (k: keyof typeof slew) => ({ down: () => { slew[k] = 1; applySlew(); }, up: () => { slew[k] = 0; applySlew(); } });
  const keys: KeyMap = {
    'LCtrl+Up': hold('tmsF'), 'LCtrl+Down': hold('tmsA'), 'LCtrl+Left': hold('tmsL'), 'LCtrl+Right': hold('tmsR'),
    'Home': hold('dmsF'), 'End': hold('dmsA'), 'Delete': hold('dmsL'), 'PageDown': hold('dmsR'),
    'V': hold('chF'), 'C': hold('chA'),
    'U': hold('coolieU'), 'J': hold('coolieD'), 'H': hold('coolieL'), 'K': hold('coolieR'),
    ';': slewKey('up'), '.': slewKey('down'), ',': slewKey('left'), '/': slewKey('right'),
    'Insert': { down: () => hotas.setLaserHeld(true), up: () => hotas.setLaserHeld(false) },
    'M': () => { sound.switchClick(); log(`Master mode ${hotas.cycleMaster()}`); },
    'RAlt+Space': { down: () => { hotas.pressRelease(); }, up: () => hotas.letGoRelease(), inModal: false },
    'Space': { down: () => hotas.setTrigger(true), up: () => hotas.setTrigger(false), inModal: false },
    'Left': { down: () => steer(-2), repeat: true },
    'Right': { down: () => steer(2), repeat: true },
    'Up': { down: () => nosePress(-1), up: () => noseRelease(), repeat: true },
    'Down': { down: () => nosePress(1), up: () => noseRelease(), repeat: true },
  };
  const cmsKeys: Record<string, KeyHandler> = { '7': () => cms(), '8': () => cms(), '9': () => cms(), '0': () => cms() };

  function steer(deg: number): void { me().cmd.heading = me().cmd.heading + deg * D2R; }
  function cms(): void { if (world().flare(me().id)) log(`Flares: ${me().flares} left`); }

  // ------------------------------------------------------------------ mouse on the MFCDs
  function clickTad(e: MouseEvent): void {
    if (hotas.leftPage !== 'tad') return;
    const { x, y, s } = tad.toPage(e.clientX, e.clientY);
    const ac = me(), k = (s * TAD_RING) / (hotas.tadScaleNm * NM);
    const right = (x - s / 2) / k, fwd = (s / 2 - y) / k;
    const c = Math.cos(ac.heading), sn = Math.sin(ac.heading);
    const east = right * c + fwd * sn, north = -right * sn + fwd * c;
    hotas.setSoi('tad');
    hotas.cursor = { x: ac.pos.x + east, z: ac.pos.z - north };
  }
  function clickTgp(e: MouseEvent): void {
    const ac = me(), t = ac.ag?.tgp;
    if (!t?.on) return;
    const { x, y, s } = tgp.toPage(e.clientX, e.clientY);
    const fx = x / s - 0.5, fy = y / s - 0.5;
    const width = tgpViewWidthM(ac, t);
    const fwd = new Vector3(t.aim.x - ac.pos.x, 0, t.aim.z - ac.pos.z);
    const horiz = Math.max(1, fwd.length());
    fwd.normalize();
    const dep = Math.max(0.05, Math.atan2(ac.pos.y - t.aim.y, horiz));
    const along = -fy * width / Math.sin(dep), across = fx * width;
    hotas.setSoi('tgp');
    world().tgpPointAt(ac.id, { x: t.aim.x + fwd.x * along - fwd.z * across, z: t.aim.z + fwd.z * along + fwd.x * across });
  }

  // ------------------------------------------------------------------ views
  function angles(ac: Aircraft, p: { x: number; y: number; z: number }): { az: number; el: number } {
    const az = relBearing(ac.pos, ac.heading, _pos.set(p.x, p.y, p.z));
    const d = Math.hypot(p.x - ac.pos.x, p.z - ac.pos.z);
    return { az, el: Math.atan2(p.y - ac.pos.y, d) - ac.pitch };
  }
  function hudView(): A10cHudView {
    const w = world(), ac = me(), ag = ac.ag!, sel = ag.selected;
    const spec = sel ? AG_WEAPONS[sel] : null;
    const ballistic = spec?.guidance === 'ballistic';
    const imp = sel && ballistic && (hotas.master === 'GUNS' || hotas.master === 'CCIP') ? predictImpact(w, ac, sel) : null;
    const spi = hotas.spiXZ();
    const spiP = { x: spi.x, y: w.groundHeight(spi.x, spi.z), z: spi.z };
    const spiA = angles(ac, spiP);
    // The CCRP cue draws the same release solution that drops the bomb (A10cHotas.solution).
    const sol = hotas.solution();
    const ccrp: A10cHudView['ccrp'] = sol ? { ttrS: Math.max(0, sol.ttrS), errRad: sol.errDeg * D2R } : null;
    return {
      t: w.t, heading: ac.heading, pitch: ac.pitch, roll: ac.roll, speedKt: ac.vel.length() * KT, altFt: ac.pos.y * FT,
      master: hotas.master, soi: hotas.soi === 'hud',
      weapon: sel && spec ? { id: sel, label: spec.hudLabel, count: ag.stores[sel] ?? 0 } : null,
      pipper: imp ? angles(ac, imp) : null, releaseCue: null, ccrp,
      spi: Math.abs(spiA.az) < 0.35 && Math.abs(spiA.el) < 0.35 ? spiA : null,
      belowMinAlt: false, laserFiring: !!ag.tgp?.laserFiring, mav: hudMav(ac),
    };
  }
  function tgpView(image: CanvasImageSource | null): TgpPageView {
    const ac = me(), ag = ac.ag!, t = ag.tgp!;
    const r = t.on ? ac.pos.distanceTo(t.aim) : null;
    const spi = ag.spi;
    return {
      t: world().t, on: t.on, image: t.on ? image : null, fov: t.fov, zoom: t.zoom, track: t.track, lss: t.lss,
      lssCode: t.lssCode, laserCode: t.laserCode, laserFiring: t.laserFiring,
      rangeM: r, rangeSource: r == null ? null : t.laserFiring ? 'L' : t.track !== 'none' ? 'T' : 'E',
      soi: hotas.soi === 'tgp', isSpi: hotas.spiSource === 'tgp' && !!spi && spi.distanceTo(t.aim) < 5, units: 'imperial',
    };
  }
  function mavView(image: CanvasImageSource | null): MavPageView {
    const w = world(), ac = me(), ag = ac.ag!, m = ag.mav, sel = ag.selected;
    const profile = sel === 'agm65d' || sel === 'agm65h' || sel === 'agm65l' ? sel : null;
    const aim = m?.aim ?? null;
    const dh = (ag.stores.agm65d ?? 0) + (ag.stores.agm65h ?? 0);
    const band = profile ? { min: AG_WEAPONS[profile].rangeKm.min * 1000, max: AG_WEAPONS[profile].rangeKm.max * 1000 } : null;
    const isL = profile === 'agm65l';
    return {
      t: w.t, profile, image: profile && !isL && aim ? image : null,
      caged: isL ? false : !aim, locked: isL ? false : !!m?.lockedUnitId,
      sinceBreakS: m?.lastBreak ? w.t - m.lastBreak.t : null,
      status: isL ? ((ag.stores.agm65l ?? 0) > 0 ? 'RDY' : 'EMPTY') : dh > 0 ? 'RDY' : 'EMPTY',
      rangeM: isL ? (ag.tgp?.on ? ac.pos.distanceTo(ag.tgp.aim) : null) : aim ? ac.pos.distanceTo(aim) : null,
      dlz: band, laserCode: isL ? ag.laserCodes.agm65l ?? null : null,
      spotSeen: isL && !!spotFor(w, ac, 'agm65l'),
      soi: hotas.soi === 'mav', units: 'imperial',
    };
  }
  /** HUD Maverick cue: the seeker line of sight, the lock and the DLZ, with a D / H profile selected. */
  function hudMav(ac: Aircraft): HudMavCue | null {
    const ag = ac.ag!, m = ag.mav, sel = ag.selected;
    if (!m || !isDh(sel)) return null;
    const a = m.aim ? angles(ac, m.aim) : null;
    const rng = m.aim ? ac.pos.distanceTo(m.aim) : null;
    const band = { min: AG_WEAPONS[sel].rangeKm.min * 1000, max: AG_WEAPONS[sel].rangeKm.max * 1000 };
    return { los: a, locked: !!m.lockedUnitId, rangeM: rng, dlz: band, tooClose: rng != null && rng < band.min };
  }
  function tadView(): TadView {
    const w = world(), ac = me(), tk = host.jtac()?.tasking;
    const sp = steerpoint();
    return {
      t: w.t, own: { x: ac.pos.x, z: ac.pos.z, heading: ac.heading }, scaleNm: hotas.tadScaleNm,
      spi: hotas.spiXZ(), steerpoint: { x: sp.x, z: sp.z, name: sp.name },
      friendlies: host.friendlies().flatMap(f => { const u = w.groundUnits.get(f.id); return u?.alive ? [{ x: u.pos.x, z: u.pos.z, label: f.label }] : []; }),
      tasking: tk && tk.state !== 'cntco' ? { x: tk.pos.x, z: tk.pos.z, accepted: tk.state === 'wilco' } : null,
      newTasking: !!tk?.newShown, cursor: hotas.cursor, hooked: hotas.hooked, hookedMark: hotas.hookedMark,
      marks: hotas.marks, soi: hotas.soi === 'tad',
    };
  }
  function msgView(): MsgPageView | null {
    const tk = host.jtac()?.tasking;
    return tk ? { title: 'CAS 9-LINE', lines: tk.lines, state: tk.state } : null;
  }
  function storeText(withCode = true): string {
    const ag = me().ag!, sel = ag.selected;
    if (!sel) return 'none';
    const code = withCode ? ag.laserCodes[sel] : null;
    return `${AG_WEAPONS[sel].hudLabel} ×${ag.stores[sel] ?? 0}${code ? ` · ${code}` : ''} · ${hotas.master}`;
  }

  return {
    hotas, cdu, cduPanel: cduUi?.panel ?? null, steerpoint, hudBezel, leftBezel, tgpBezel, rwrBezel, touchPad, controlRows, keyList,
    mobileActions: [mRel.el, mTms.el, mSpi.el], releaseBtn, keys, cmsKeys,
    step(dt) {
      const ac = me();
      if (noseDir) { noseHeldS += dt; ac.cmd.altitude = ac.pos.y + noseDir * noseOffsetM(noseHeldS); }
      else if (holdGamma != null && ac.alive) ac.cmd.altitude = holdAngleAltitude(ac.pos.y, ac.vel.length(), holdGamma);
      hotas.step(dt);
    },
    resetInputs() {
      slew.up = slew.down = slew.left = slew.right = 0; noseDir = 0; noseHeldS = 0; holdGamma = null;
      hotas.reset();
      if (cdu && host.cdu) cdu.reset(host.cdu());
    },
    draw(podCam, showRwr, hudCam = null) {
      const ac = me(), t = ac.ag?.tgp, m = ac.ag?.mav;
      const onMav = hotas.rightPage === 'mav';
      if (tgpCanvas.hidden !== onMav) { tgpCanvas.hidden = onMav; mavCanvas.hidden = !onMav; }
      if (onMav) {
        // One camera: the right MFCD shows one page at a time, so it renders along the Maverick line of sight here.
        const live = !!(podCam && m?.aim && ac.alive && isDh(ac.ag?.selected));
        // Re-render at once when the page, the lock or the aim changes, so the video never shows a stale line of sight.
        const key = `${m?.lockedUnitId ?? ''}|${Math.round(m?.aim?.x ?? 0)}|${Math.round(m?.aim?.z ?? 0)}`;
        const fresh = mavRenderKey !== key || lastPage !== 'mav';
        mavRenderKey = key; lastPage = 'mav';
        if (live) { _dir.subVectors(m!.aim!, ac.pos).normalize(); podCam!.render(ac.pos, _dir, MAV_FOV_DEG[hotas.mavFov], fresh); }
        mav.draw(mavView(live ? podCam!.image : null));
      } else {
        if (podCam && t?.on && ac.alive) {
          _dir.subVectors(t.aim, ac.pos).normalize();
          podCam.render(ac.pos, _dir, tgpFovDeg(t), lastPage !== 'tgp');
        }
        lastPage = 'tgp';
        tgp.draw(tgpView(podCam && t?.on ? podCam.image : null));
      }
      const onTad = hotas.leftPage === 'tad';
      if (tadCanvas.hidden === onTad) { tadCanvas.hidden = !onTad; msgCanvas.hidden = onTad; }
      if (onTad) tad.draw(tadView()); else msg.draw(msgView());
      if (hudCam && ac.alive) {
        const aspect = Math.max(0.2, hudCanvas.clientWidth / Math.max(1, hudCanvas.clientHeight));
        hudCam.fitTo(hudCanvas);   // the picture fills the glass: same shape, or it is stretched
        _pos.set(ac.pos.x * UNIT_PER_M, ac.pos.y * UNIT_PER_M, ac.pos.z * UNIT_PER_M);
        hudCam.render(_pos, orientationQuaternion(ac.heading, ac.pitch, ac.roll, _q), vFovDeg(HUD_FOV, aspect), 0.5, HUD_BORE);
      }
      hud.draw(hudView(), hudCam && ac.alive ? hudCam.image : null);
      if (showRwr) rwr.draw(ac.rwr, world().t);
      leftBezel.el.querySelector('.ui-bezel__label')!.textContent = hotas.leftPage === 'tad' ? 'Left MFCD · TAD' : 'Left MFCD · MSG';
      tgpBezel.el.querySelector('.ui-bezel__label')!.textContent = onMav ? 'Right MFCD · MAV' : 'Right MFCD · TGP';
      if (cduUi?.panel.isConnected) cduUi.draw(world().t);
    },
    updateLamps() {
      const ac = me(), t = ac.ag?.tgp, tk = host.jtac()?.tasking;
      releaseBtn.setLit(hotas.holding || (hotas.master !== 'NAV' && world().canAgLaunch(ac.id).ok));
      lssBtn.setLit(!!t && t.lss !== 'off');
      lssBtn.setLabel(t && (t.lss === 'detect' || t.lss === 'track') ? 'LST · OSB 6' : 'LSS · OSB 6');
      laserBtn.setLit(!!t?.laserFiring);
      wilcoBtn.setLit(tk?.state === 'new');
      for (const [b, s] of [[soiHud, 'hud'], [soiTad, 'tad'], [soiTgp, 'tgp'], [soiMav, 'mav']] as const) b.setLit(hotas.soi === s);
    },
    storeText, hudView, tgpView, mavView, tadView, msgView,
  };
}
