/**
 * [OWNER: page-cas] Lesson definitions and scoring for the CAS & JTAC page (pure, unit-tested). The JTAC flow
 * follows the ED A-10C II manual ("F4 JTAC"); clearance, abort and friendly-safety rules are trainer rules.
 * Per jet: `LESSONS` / `CAS_LESSON_ORDER` are the Su-25T's; `lessonsFor('a10c')` adds the JTAC laser hand-off and the
 * digital 9-line and rewrites the Shkval steps for the targeting pod (docs/research/a10c.md §2-4, §8).
 * Game level only (AGENTS.md rule 1).
 */
import type { Debrief } from '../strike/lessons';
import type { CasJet, CasLessonId } from './scenario';
import type { JtacState, Violation } from './jtac';
import type { ImpactClass } from './safety';
import type { CduMilestone } from './a10cCdu';

export type { CasLessonId, Debrief };
export const CAS_LESSON_ORDER: CasLessonId[] = ['nine-line', 'talk-on', 'geometry', 'danger-close', 'sortie'];
/** A-10C II order: the brief, the grid into the CDU, the digital 9-line, the JTAC laser, then the smoke lessons with the pod. */
export const A10C_LESSON_ORDER: CasLessonId[] = ['nine-line', 'cdu-grid', 'digital', 'jtac-laser', 'talk-on', 'geometry', 'danger-close', 'sortie'];
export const lessonOrder = (jet: CasJet): CasLessonId[] => (jet === 'a10c' ? A10C_LESSON_ORDER : CAS_LESSON_ORDER);

/** Trainer rules the page states in its caveats (on top of the data caveats). */
export const CAS_PAGE_CAVEATS = [
  'When the AI JTAC clears you hot, says continue or aborts is not documented by ED. Here: cleared hot needs the attack heading inside the briefed window and the Shkval on a briefed target; a wrong target or heading aborts.',
  'Friendly safety: an impact within 500 m of a friendly counts as danger close; any friendly destroyed fails the lesson. Trainer rules.',
  'The jet flies itself: you steer with trainer keys. The talk-on wording, the smoke offset from the target and the JTAC pace are simplified.',
];

/** A-10C II trainer rules, shown with the page caveats when the A-10C II flies. */
export const A10C_PAGE_CAVEATS = [
  'A-10C II: cleared hot needs the pod point track, or an SPI you set from the pod, on a briefed target. The TAD triangle alone is coordinates, not eyes on the target.',
  'A-10C II: the pod is already on and timed out in A-G at the start; the AHCP switches, the CNTL page and the DSMS are not modelled. Codes are 1688 everywhere.',
  'A-10C II: bombs in CCRP drop when you hold release until the cue reaches the reticle; other stores, and CCIP bombs, fire on the press (CCIP consent is not modelled). The cue timing is a trainer solution, not the DCS computation.',
  'A-10C II: what the JTAC says after Spot, Shift and Terminate, and when it stops lasing, is trainer wording and a trainer rule.',
  'A-10C II: WILCO and CNTCO are buttons (OSB 19 and OSB 7 on the MSG page); no keyboard default was found.',
  'A-10C II CDU: the grid is the trainer square GH in zone 37T and L/L shows trainer coordinates, not a real map. An 8-digit grid splits 4 + 4 (not verified). L/L entry, the SYS, NAV, OSET and FPM pages, WAYPT page 2, the UFC and the PAGE dial info pages are not modelled.',
];

/**
 * A-10C II cockpit milestones, sticky once reached (the page records them): 'hook-tasking' (TAD triangle hooked),
 * 'spi-tasking' (the triangle made the SPI), 'slave' (pod slaved to the SPI), 'lss-detect', 'lss-track',
 * 'point-target' (pod POINT track on a briefed target), 'spi-tgp' (SPI set from the pod on a briefed target),
 * 'laser-release' (own laser firing with an own weapon in flight).
 */
export type A10cMilestone = 'hook-tasking' | 'spi-tasking' | 'slave' | 'lss-detect' | 'lss-track' | 'point-target' | 'spi-tgp' | 'laser-release';

/** What the steps look at, sampled by the page. */
export interface CasSnap {
  jet: CasJet;
  jtac: JtacState;
  /** Radio menu open (DCS: backslash). */
  menuOpen: boolean;
  readbackSent: boolean;
  /** Kneeboard: key lines graded correct, and whether the card passed. */
  cardPassed: boolean;
  shkvalOn: boolean;
  /** The Shkval is locked on a briefed target / on something else. */
  lockedTarget: boolean;
  lockedOther: boolean;
  /** Heading inside the attack window. */
  onAttackHeading: boolean;
  releases: number;
  clearedReleases: number;
  violations: number;
  targetsKilled: number;
  targets: number;
  fratricide: boolean;
  attacks: number;
  /** A-10C II (false / 'off' / 'none' on the Su-25T). */
  tgpOn: boolean;
  lss: 'off' | 'search' | 'detect' | 'track' | 'lost';
  laserFiring: boolean;
  /** The JTAC's laser spot is on. */
  jtacLasing: boolean;
  /** The digital 9-line: none yet, new (ATTACK flashing), accepted or refused. */
  tasking: 'none' | 'new' | 'wilco' | 'cntco';
  milestones: ReadonlySet<A10cMilestone>;
  /**
   * A-10C II CDU (null on the Su-25T and on pages without a CDU). open: the CDU camera shows; gridOk: a copied
   * waypoint lies on the 9-line grid (20 m); steerOnGrid: that waypoint is the steerpoint; podOnSteer: the pod is on
   * and looks within 150 m of it.
   */
  cdu: { open: boolean; milestones: ReadonlySet<CduMilestone>; gridOk: boolean; steerOnGrid: boolean; podOnSteer: boolean } | null;
}

export interface LessonStep { id: string; text: string; keys?: string; check: (s: CasSnap) => boolean }

export interface LessonDef {
  id: CasLessonId;
  title: string;
  short: string;
  goal: string;
  steps: LessonStep[];
  /** Scored lessons end with a debrief; unscored ones complete when every step is done. */
  scored: boolean;
}

const radioKeys = '\\, F4, F1, F1';
const after = (s: JtacState, ...states: JtacState[]) => states.includes(s);

export const LESSONS: Record<CasLessonId, LessonDef> = {
  'nine-line': {
    id: 'nine-line', title: 'Radio and 9-line', short: '9-line', scored: true,
    goal: 'Check in with the JTAC, copy the 9-line and the remarks on the kneeboard card, and read back.',
    steps: [
      { id: 'menu', text: 'Open the radio menu: F4 JTACs, then pick the JTAC.', keys: '\\, F4', check: s => s.menuOpen || s.jtac !== 'idle' },
      { id: 'checkin', text: 'Check in. The game sends your position, weapons and playtime for you.', keys: radioKeys, check: s => s.jtac !== 'idle' },
      { id: 'copy', text: 'When the JTAC asks, select Ready to copy and write each line on the card.', keys: radioKeys, check: s => after(s.jtac, 'nine-line', 'remarks-ready', 'remarks', 'readback', 'data', 'await-ip', 'inbound', 'lasing', 'mark-down', 'talk-on', 'cleared', 'aborted', 'off', 'complete') },
      { id: 'remarks', text: 'Ready to copy remarks: weapon, threats, final attack heading.', keys: radioKeys, check: s => after(s.jtac, 'remarks', 'readback', 'data', 'await-ip', 'inbound', 'lasing', 'mark-down', 'talk-on', 'cleared', 'aborted', 'off', 'complete') },
      { id: 'card', text: 'Card complete: IP, elevation, grid, mark and friendlies must be right.', check: s => s.cardPassed },
      { id: 'readback', text: 'Read back the grid, elevation and attack heading.', keys: radioKeys, check: s => s.readbackSent },
    ],
  },
  'talk-on': {
    id: 'talk-on', title: 'Talk-on from the mark', short: 'Talk-on', scored: false,
    goal: 'Call IP inbound, find the white smoke, follow the talk-on from the mark and lock the target with the Shkval.',
    steps: [
      { id: 'ip', text: 'Radio menu: IP Inbound. The JTAC answers continue.', keys: radioKeys, check: s => !after(s.jtac, 'await-ip') },
      { id: 'mark', text: 'Inside 10 nm the JTAC puts white smoke down: "mark is on the deck".', check: s => after(s.jtac, 'mark-down', 'talk-on', 'cleared', 'aborted', 'off', 'complete') },
      { id: 'contact', text: 'Find the smoke, then Contact the Mark. Listen to the talk-on: direction and distance from the smoke.', keys: radioKeys, check: s => after(s.jtac, 'talk-on', 'cleared', 'aborted', 'off', 'complete') },
      { id: 'lock', text: 'Shkval on, slew from the smoke along the talk-on, lock a tank: АС. The smoke is a reference, not the target.', keys: '7, O, Enter', check: s => s.lockedTarget },
      { id: 'in', text: 'On the attack heading, call In and wait for cleared hot.', keys: radioKeys, check: s => after(s.jtac, 'cleared', 'off', 'complete') },
    ],
  },
  geometry: {
    id: 'geometry', title: 'Attack heading and clearance', short: 'Cleared hot', scored: true,
    goal: 'Run in from the IP inside the briefed attack headings, call In, release only after cleared hot, then call Off.',
    steps: [
      { id: 'ip', text: 'Radio menu: IP Inbound.', keys: radioKeys, check: s => !after(s.jtac, 'await-ip', 'idle') },
      { id: 'contact', text: 'Contact the Mark when the smoke is down, then find the target.', keys: radioKeys, check: s => after(s.jtac, 'talk-on', 'cleared', 'aborted', 'off', 'complete') },
      { id: 'heading', text: 'Turn onto the final attack heading window from the remarks.', keys: 'Left / Right', check: s => s.onAttackHeading },
      { id: 'in', text: 'Call In. Cleared hot is the only clearance: IP inbound and In are not.', keys: radioKeys, check: s => after(s.jtac, 'cleared', 'off', 'complete') },
      { id: 'release', text: 'Release on the target.', keys: 'Space', check: s => s.clearedReleases > 0 },
      { id: 'off', text: 'Call Off after the attack. The JTAC gives BDA and clears a re-attack or departure.', keys: radioKeys, check: s => s.attacks > 0 },
    ],
  },
  'danger-close': {
    id: 'danger-close', title: 'Friendlies close', short: 'Danger close', scored: true,
    goal: 'Friendlies are inside 500 m of the target. Keep to the attack heading, use the guided Vikhr and hit only the target.',
    steps: [
      { id: 'ip', text: 'Radio menu: IP Inbound. Note the friendly line on the smoke side.', keys: radioKeys, check: s => !after(s.jtac, 'await-ip', 'idle') },
      { id: 'lock', text: 'Lock a briefed tank, not a friendly: check the talk-on before you lock.', keys: 'O, Enter', check: s => s.lockedTarget },
      { id: 'in', text: 'Call In on the attack heading and wait for cleared hot.', keys: radioKeys, check: s => after(s.jtac, 'cleared', 'off', 'complete') },
      { id: 'kill', text: 'Vikhr on the target, lock and laser to impact.', keys: 'Space', check: s => s.targetsKilled > 0 },
    ],
  },
  sortie: {
    id: 'sortie', title: 'CAS sortie', short: 'Sortie', scored: true,
    goal: 'Check in at the holding point, copy the 9-line, attack under JTAC control, avoid the threats and egress.',
    steps: [
      { id: 'checkin', text: 'Check in and copy the 9-line.', keys: radioKeys, check: s => after(s.jtac, 'await-ip', 'inbound', 'lasing', 'mark-down', 'talk-on', 'cleared', 'aborted', 'off', 'complete') },
      { id: 'ip', text: 'Fly to the IP and call IP Inbound.', keys: radioKeys, check: s => !after(s.jtac, 'idle', 'checked-in', 'nine-line', 'remarks-ready', 'remarks', 'readback', 'data', 'await-ip') },
      { id: 'attack', text: 'Contact the mark, lock, In, cleared hot, attack, Off.', keys: '\\, Space', check: s => s.attacks > 0 },
      { id: 'kill', text: 'Destroy the target group, re-attacking as cleared.', check: s => s.targetsKilled >= s.targets },
    ],
  },
  'jtac-laser': {
    id: 'jtac-laser', title: 'JTAC laser hand-off', short: 'JTAC laser', scored: true,
    goal: 'The JTAC points his laser at the target for you. Ask for it on the radio, find his spot with your pod, tell him you see it, and drop a laser weapon on it when he clears you.',
    steps: [
      { id: 'ip', text: 'Call IP Inbound on the radio. The JTAC answers "Continue".', keys: radioKeys, check: s => !after(s.jtac, 'await-ip', 'idle') },
      { id: 'laser-on', text: 'Radio: Laser On. The JTAC starts lasing the target on code 1688 ("Lasing, code 1688").', keys: radioKeys, check: s => s.jtacLasing || after(s.jtac, 'lasing', 'talk-on', 'cleared', 'aborted', 'off', 'complete') },
      { id: 'slave', text: 'Make the pod screen the SOI (hold K, or press TGP), then point it at the target area: hold V (Slave to SPI).', keys: 'K (hold 1 s), V (hold 1 s)', check: s => s.milestones.has('slave') },
      { id: 'lss', text: 'Search for the JTAC\'s laser spot: press "LSS · OSB 6" in Controls (or tap C). The pod screen reads LSRCH, then DETECT, then LTRACK with a box on the spot.', keys: 'LSS · OSB 6 button, C', check: s => s.milestones.has('lss-track') },
      { id: 'spot', text: 'Radio: Spot, to tell the JTAC you see his laser. (Shift moves his laser to the next vehicle; Terminate stops it.)', keys: radioKeys, check: s => after(s.jtac, 'talk-on', 'cleared', 'aborted', 'off', 'complete') },
      { id: 'spi', text: 'Make the spot your SPI: hold LCtrl+Up (TMS Forward Long) with the pod as SOI.', keys: 'LCtrl+Up (hold 1 s)', check: s => s.milestones.has('spi-tgp') },
      { id: 'in', text: 'Turn onto the attack heading (shown in CAS on the right), then radio: In. Wait for "Cleared hot".', keys: radioKeys, check: s => after(s.jtac, 'cleared', 'off', 'complete') },
      { id: 'release', text: 'Choose the AGM-65L or GBU-12 (PageDown, or Profile) and release: RAlt+Space, or press RELEASE. It follows the JTAC\'s laser.', keys: 'PageDown, RAlt+Space', check: s => s.clearedReleases > 0 },
      { id: 'off', text: 'After the hit, radio: Off. The JTAC reports the damage (BDA).', keys: radioKeys, check: s => s.attacks > 0 },
    ],
  },
  digital: {
    id: 'digital', title: 'Digital 9-line', short: 'Datalink', scored: true,
    goal: 'The JTAC sends the target to your map by datalink (a red triangle) instead of marking it. Accept it, turn the triangle into your SPI, find the tank with your pod and hit it on your own laser.',
    steps: [
      { id: 'readback', text: 'Radio: read the 9-line back. The JTAC says "Standby for data": the 9-line is coming by datalink.', keys: radioKeys, check: s => s.readbackSent },
      { id: 'wilco', text: 'NEW TASKING appears, a red triangle marks the target on the map (TAD) and the lines show on the MSG page. Accept: press WILCO · OSB 19 in Controls.', keys: 'WILCO · OSB 19 button', check: s => s.tasking === 'wilco' },
      { id: 'hook', text: 'Make the map the SOI (hold H, or press TAD). Move the map cursor onto the red triangle with ; . , / and select it: tap LCtrl+Up.', keys: 'H (hold 1 s), ; . , /, LCtrl+Up', check: s => s.milestones.has('hook-tasking') },
      { id: 'spi', text: 'Make the triangle the SPI: hold LCtrl+Up. The SPI mark moves onto it.', keys: 'LCtrl+Up (hold 1 s)', check: s => s.milestones.has('spi-tasking') },
      { id: 'slave', text: 'Make the pod the SOI (hold K), then point it at the SPI: hold V (Slave to SPI).', keys: 'K (hold 1 s), V (hold 1 s)', check: s => s.milestones.has('slave') },
      { id: 'track', text: 'Move the crosshair onto a tank (; . , /) and lock it: tap LCtrl+Up. POINT appears.', keys: '; . , /, LCtrl+Up', check: s => s.milestones.has('point-target') },
      { id: 'spi-tgp', text: 'Make the tank the SPI: hold LCtrl+Up.', keys: 'LCtrl+Up (hold 1 s)', check: s => s.milestones.has('spi-tgp') },
      { id: 'release', text: 'You are cleared to engage. Make the HUD the SOI (U), choose GBU-12 or APKWS (PageDown), set CCRP (M) and hold release on the attack heading (RAlt+Space). A GBU-12 drops when the cue reaches the reticle; APKWS fires on the press.', keys: 'U, PageDown, M, RAlt+Space (hold)', check: s => s.clearedReleases > 0 },
      { id: 'lase', text: 'Fire the laser and keep it on until impact: hold Insert, or press Laser. (For APKWS, start lasing before you fire.)', keys: 'Insert (hold)', check: s => s.milestones.has('laser-release') || s.targetsKilled > 0 },
      { id: 'complete', text: 'Radio: Attack Complete. The JTAC reports the damage.', keys: radioKeys, check: s => s.attacks > 0 },
    ],
  },
  'cdu-grid': {
    id: 'cdu-grid', title: 'Grid to steerpoint', short: 'CDU grid', scored: false,
    goal: 'The JTAC gives you coordinates only. Put line 6 of the 9-line into a new CDU waypoint, make it the steerpoint, and find the tank with the pod at that point.',
    steps: [
      { id: 'open', text: 'Show the CDU: press CDU above the 3D view. Line 6 on your kneeboard is the grid.', keys: 'CDU button', check: s => !!s.cdu?.open },
      { id: 'wp', text: 'Press WP under the screen: WP MENU.', keys: 'WP', check: s => !!s.cdu?.milestones.has('wp-menu') },
      { id: 'waypt', text: 'Press R3, beside WAYPOINT: the WAYPT page of waypoint 0, INIT POSIT.', keys: 'R3', check: s => !!s.cdu?.milestones.has('waypt') },
      { id: 'copy', text: 'Press R7, the copy key: the CDU copies the point into the next free waypoint and shows it (MSN003).', keys: 'R7', check: s => !!s.cdu?.milestones.has('copy') },
      { id: 'utm', text: 'Press R9 to change L/L to UTM. L7 shows the grid zone, L9 the square and the grid.', keys: 'R9', check: s => !!s.cdu?.milestones.has('utm') },
      { id: 'grid', text: 'Type line 6 without spaces (for example GH50004999) on the keypad, or click the screen and type, then press L9. EL updates from the ground: check it against line 4.', keys: 'keypad, L9', check: s => !!s.cdu?.gridOk },
      { id: 'name', text: 'Type a name, for example TGT, and press R3.', keys: 'keypad, R3', check: s => !!s.cdu?.milestones.has('named') },
      { id: 'steer', text: 'Set STEER PT to MISSION, then press STEER ▲ until line 1 shows the new waypoint number: it is now the steerpoint, and the HUD and TAD follow.', keys: 'STEER PT MISSION, STEER ▲', check: s => !!s.cdu?.steerOnGrid },
      { id: 'slave', text: 'Make the pod the SOI (hold K), then slave it to the SPI (hold V). The SPI is the steerpoint, so the pod looks at the grid.', keys: 'K (hold 1 s), V (hold 1 s)', check: s => !!s.cdu?.podOnSteer },
      { id: 'track', text: 'Find the tank near the crosshair (; . , /) and lock it: tap LCtrl+Up. POINT appears.', keys: '; . , /, LCtrl+Up', check: s => s.milestones.has('point-target') },
    ],
  },
};

/** A-10C II versions of the smoke lessons: the targeting pod replaces the Shkval. */
const A10C_OVERRIDES: Partial<Record<CasLessonId, Partial<LessonDef>>> = {
  'talk-on': {
    goal: 'Call IP inbound, find the white smoke, follow the talk-on from the mark and point track the target with the pod.',
    steps: [
      LESSONS['talk-on'].steps[0]!, LESSONS['talk-on'].steps[1]!, LESSONS['talk-on'].steps[2]!,
      { id: 'lock', text: 'Find the tank from the smoke: make the pod the SOI (hold K), point it at the SPI (hold V), follow the talk-on with ; . , / and lock a tank (tap LCtrl+Up). The smoke is only a reference.', keys: 'K (hold 1 s), V (hold 1 s), ; . , /, LCtrl+Up', check: s => s.lockedTarget },
      LESSONS['talk-on'].steps[4]!,
    ],
  },
  geometry: {
    steps: [
      LESSONS.geometry.steps[0]!,
      { id: 'contact', text: 'When the smoke is down, radio: Contact the Mark. Then lock a tank with the pod (LCtrl+Up) and make it the SPI (hold LCtrl+Up).', keys: radioKeys + ', LCtrl+Up', check: s => after(s.jtac, 'talk-on', 'cleared', 'aborted', 'off', 'complete') },
      LESSONS.geometry.steps[2]!, LESSONS.geometry.steps[3]!,
      { id: 'release', text: 'Release on the target (RAlt+Space) and keep your laser on it until impact (hold Insert).', keys: 'RAlt+Space, Insert (hold)', check: s => s.clearedReleases > 0 },
      LESSONS.geometry.steps[5]!,
    ],
  },
  'danger-close': {
    goal: 'Friendlies are inside 500 m of the target. Keep to the attack heading, use a laser-guided weapon on your own laser and hit only the target.',
    steps: [
      LESSONS['danger-close'].steps[0]!,
      { id: 'lock', text: 'Lock a briefed tank with the pod (LCtrl+Up). Check the talk-on first: friendlies are close.', keys: 'LCtrl+Up', check: s => s.lockedTarget },
      LESSONS['danger-close'].steps[2]!,
      { id: 'kill', text: 'Put a GBU-12 or APKWS on the tank and keep lasing until impact.', keys: 'RAlt+Space, Insert (hold)', check: s => s.targetsKilled > 0 },
    ],
  },
  sortie: {
    goal: 'Check in at the holding point, take the 9-line and the datalink, work the JTAC laser, avoid the threats and egress.',
    steps: [
      { id: 'checkin', text: 'Check in, copy the 9-line and read it back.', keys: radioKeys, check: s => s.readbackSent },
      LESSONS.digital.steps[1]!,
      LESSONS.sortie.steps[1]!,
      { id: 'spot', text: 'Radio: Laser On. Find the JTAC\'s spot with the LSS button, then radio: Spot.', keys: radioKeys + ', LSS · OSB 6 button', check: s => after(s.jtac, 'talk-on', 'cleared', 'aborted', 'off', 'complete') },
      { id: 'attack', text: 'Make the spot the SPI (hold LCtrl+Up), radio In, wait for cleared hot, release, then radio Off.', keys: '\\, LCtrl+Up (hold 1 s), RAlt+Space', check: s => s.attacks > 0 },
      LESSONS.sortie.steps[3]!,
    ],
  },
};

const A10C_LESSONS: Record<CasLessonId, LessonDef> = Object.fromEntries(
  (Object.keys(LESSONS) as CasLessonId[]).map(id => [id, { ...LESSONS[id], ...A10C_OVERRIDES[id] }]),
) as Record<CasLessonId, LessonDef>;

/** Lesson definitions for a jet. */
export const lessonsFor = (jet: CasJet): Record<CasLessonId, LessonDef> => (jet === 'a10c' ? A10C_LESSONS : LESSONS);

export interface CasSummary {
  lesson: CasLessonId;
  targets: number;
  targetsKilled: number;
  impacts: Partial<Record<ImpactClass, number>>;
  releases: number;
  lastRejection?: string;
  violations: Violation[];
  aborts: number;
  shotDown: boolean;
  /** 9-line lesson: fields right out of 9, and whether the key lines passed. */
  card?: { correct: number; passed: boolean; brief: boolean; readback: boolean };
}

const VIOLATION_TEXT: Record<Violation, string> = {
  'no-clearance': 'Released without cleared hot. IP inbound, In and the talk-on are not clearances.',
  'after-abort': 'Released after an abort. An abort cancels the clearance: go back to the IP.',
  'outside-heading': 'Released outside the briefed attack headings. They keep your weapons off the friendlies.',
};

export function scoreCas(s: CasSummary): Debrief {
  const n = (c: ImpactClass) => s.impacts[c] ?? 0;
  const lines: string[] = [];
  const coaching: string[] = [];
  if (s.lesson === 'nine-line') {
    if (!s.card?.brief) return { stars: 0, title: 'Brief not received', lines, passed: false,
      coaching: ['Check in, select Ready to copy and listen to all nine lines.'] };
    if (!s.card.readback) return { stars: s.card.correct >= 5 ? 1 : 0, title: 'Readback missing',
      lines: [`Kneeboard lines right ${s.card.correct} of 9`], passed: false,
      coaching: ['Copy the remarks, then read back the grid, elevation and attack heading on the radio.'] };
    const stars: Debrief['stars'] = s.card.correct === 9 ? 3 : s.card.passed ? 2 : s.card.correct >= 5 ? 1 : 0;
    lines.push(`Kneeboard lines right ${s.card.correct} of 9`, s.card.passed ? 'Key lines right: IP, elevation, grid, mark, friendlies' : 'A key line is wrong or missing');
    if (!s.card.passed) coaching.push('Copy lines 1, 4, 6, 7 and 8 first: where to start, how high the target sits, where it is, the mark and the friendlies.');
    return { stars, title: ['Not copied', 'Partial', 'Good copy', 'Perfect copy'][stars]!, lines, coaching, passed: stars >= 2 };
  }
  const frat = n('fratricide') > 0;
  lines.push(`Targets destroyed ${s.targetsKilled} of ${s.targets}`, `Releases ${s.releases}, clearance violations ${s.violations.length}`);
  if (n('danger-close')) lines.push(`Impacts near friendlies ${n('danger-close')}`);
  if (n('wrong-target')) lines.push(`Wrong-target kills ${n('wrong-target')}`);
  if (frat) lines.push('Friendly destroyed');
  for (const v of new Set(s.violations)) coaching.push(VIOLATION_TEXT[v]);
  if (frat) coaching.push('Fratricide ends the mission. Lock only what the talk-on describes, and never run in over the friendly line.');
  if (n('wrong-target')) coaching.push('Wrong target: confirm the target from the mark before you lock. Use What is my target? when unsure.');
  if (s.shotDown) coaching.push('Shot down. Stay outside the threat rings on the way to the IP.');
  const killRatio = s.targets ? s.targetsKilled / s.targets : 0;
  let stars: Debrief['stars'] = frat || s.shotDown ? 0 : killRatio >= 1 ? 3 : killRatio > 0 ? 2 : 1;
  if (s.violations.length && stars > 1) stars = 1;
  if (stars === 3 && n('danger-close')) stars = 2;
  const shortfall = s.violations.length ? 'Clearance problem' : s.releases ? 'No target destroyed' : 'No release';
  if (stars === 1 && !s.violations.length) {
    coaching.push(s.releases ? 'No violation recorded. Check where the release landed.'
      : s.lastRejection ?? 'No weapon left the aircraft. Check the selected store and release cue.');
  }
  return { stars, title: ['Mission failed', shortfall, 'Good attack', 'Clean CAS'][stars]!, lines, coaching, passed: stars >= 2 };
}

/** Progress key (AGENTS.md: '<route>:<lesson>:<aircraft>'). */
export const progressKey = (lesson: CasLessonId, jet = 'su25t'): string => `cas:${lesson}:${jet}`;
