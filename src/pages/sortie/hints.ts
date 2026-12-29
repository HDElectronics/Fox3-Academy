/**
 * In-flight coach: one "what to do now + why" line from a snapshot of the fight. Pure (the fly screen
 * builds the snapshot from the World and the radar picture). Priorities, highest first: a missile on
 * you (also just after it drops off the RWR), a launch or lock warning, supporting your own missile, being inside his Rne, the shot, the
 * approach, the search.
 */
import { ZONE_MARKS } from '../../data/zoneMarks';
import type { FighterId, RadarModeId, SamId, SeekerKind } from '../../data/types';
import { SAMS } from '../../data/sams';
import { fmtAlt, fmtRange, clockCode, type Units } from '../../app/format';
import { D2R } from '../../sim/math';
import type { RadarPicture } from '../../sim/types';
import { MOVE_KEYS, type Move } from './keys';
import { LOST_HOLD_S } from './threat';

export type HintTone = 'warning' | 'caution' | 'hi' | 'ok' | 'dim';
export interface Hint {
  text: string; why: string; tone: HintTone;
  /** The move to fly now: the page rings its button. */
  move?: Move;
}

export interface HintState {
  units: Units;
  alive: boolean;
  jet: { id: FighterId; hasTws: boolean; twsLaunch: boolean; /** FC3 Russian auto-lock fraction of Rmax, 0 = none. */ autoStt: number; gimbalDeg: number };
  keys: { designate: string | null; launch: string | null; mode: string | null; chaff: string | null; launchHoldS?: number };
  radarMode: RadarModeId;
  weapon: { name: string; seeker: SeekerKind; count: number } | null;
  missilesLeft: number;
  shootCue: boolean;
  /** The launch rules allow the shot although the cue is not lit (M-2000C TIR and JF-17 SHOOT light only inside Rne). */
  inRange?: boolean;
  cueLabel: string;
  blocked: string;
  contacts: number;
  primary: { label: string; range: number; rmax: number | null; rne: number | null } | null;
  /** Top RWR contact (the display's priority threat). bearing rad rel nose (+ right), elevation rad. */
  rwr: { state: 'search' | 'lock' | 'launch' | 'missile'; bearing: number; elevation: number; emitter: string; missile: string | null; seeker: SeekerKind | null; /** The emitter is a SAM site of this class. */ sam?: SamId | null } | null;
  /**
   * An active missile was on you and dropped off the RWR less than LOST_HOLD_S ago: its seeker lost you, but it still
   * flies and can find you again. `ago` s; bearing rad rel nose to where it was. From your own RWR, never truth.
   */
  lostMissile?: { ago: number; bearing: number } | null;
  /** Your missiles still flying, supported ones first. */
  own: { label: string; guidance: string; tta: number | null; tti: number | null; target: string; targetOffDeg: number | null }[];
  /** Bandits as the trainer GCI picture gives them (truth, not the datalink). bearing rad rel nose. */
  bandits: { name: string; range: number; bearing: number; alt: number; inRne: boolean; rne: number | null; hot: boolean }[];
  ownAlt: number;
  /** Jamming: strobes on the scope, an angle-only jam lock, a home-on-jam missile selected, your burn-through (m). */
  ecm?: { strobes: number; jamLock: boolean; hojWeapon: boolean; burnThrough: number };
  /**
   * Own IFF (data/iff.ts), never truth: `primaryUnidentified` = the designated / locked contact has no IFF answer
   * showing; `recentS` = seconds since you last interrogated (null: never); `wingman` = a friend is in the fight.
   */
  iff?: { mode: 'auto' | 'interrogate'; key: string | null; wingman: boolean; primaryUnidentified: boolean; recentS: number | null };
  /**
   * The jet's datalink picture (RadarPicture.datalink), never truth. `from`: 'AWACS' or the donor's callsign;
   * `correlated`: your own radar also holds it. bearing rad rel nose (+ right).
   */
  datalink?: { from: string; range: number; bearing: number; alt: number; correlated: boolean; sovereignty: 'friendly' | 'hostile' | 'unknown' }[];
}

/** The nearest datalink contact your own radar does not hold, friends left out. */
export function datalinkOnly(s: Pick<HintState, 'datalink'>): NonNullable<HintState['datalink']>[number] | null {
  return (s.datalink ?? []).filter(d => !d.correlated && d.sovereignty !== 'friendly').sort((a, b) => a.range - b.range)[0] ?? null;
}


type DlContact = RadarPicture['datalink'][number];
/** Who put a datalink track on your picture: the AWACS, or the donor by callsign. */
export const dlFrom = (d: Pick<DlContact, 'source' | 'donorLabel'>) => (d.source === 'awacs' ? 'AWACS' : d.donorLabel ?? 'Donor');

/** "Datalink: AWACS track, 65 nm, hostile, not on your radar". */
export function datalinkLine(d: Pick<DlContact, 'source' | 'donorLabel' | 'range' | 'sovereignty' | 'correlated'>, rng: (m: number) => string): string {
  return `Datalink: ${dlFrom(d)} track, ${rng(d.range)}, ${d.sovereignty}${d.correlated ? '' : ', not on your radar'}`;
}

/** Interrogations count as recent for this long (s): the Viper reply shows 2 s, but you asked. */
export const IFF_RECENT_S = 15;

const k = (keys: string | null) => (keys ? ` (${keys})` : '');
const deg = (rad: number) => Math.abs(rad / D2R);
/** The notch that needs the smaller turn: a threat on the right goes to 3 o'clock with a turn left. */
const notchFor = (bearing: number): Move => (bearing >= 0 ? 'notch-l' : 'notch-r');
const side = (bearing: number) => (bearing >= 0 ? 'right' : 'left');

export function flightHint(s: HintState): Hint {
  const marks = ZONE_MARKS[s.jet.id];
  const R = (m: number) => fmtRange(m, s.units, m < (s.units === 'metric' ? 10000 : 18520) ? 1 : 0);
  if (!s.alive) return { text: 'You are down. The debrief opens in a moment.', why: 'Watch the replay to see which missile got you and when you could have defended.', tone: 'warning' };

  const r = s.rwr;
  if (r?.state === 'missile') {
    const off = deg(r.bearing);
    const beam = off >= 75 && off <= 105;     // 3 or 9 o'clock, as the clock code rounds
    const below = r.elevation < -2 * D2R;
    if (beam && !below) return { text: `Missile on the beam at ${clockCode(r.bearing)}. Now dive below it and keep chaff going${k(s.keys.chaff)}.`, why: 'The seeker loses you in the notch only with ground behind you: be lower than the missile.', tone: 'warning' };
    if (beam) return { text: `Good notch: missile at ${clockCode(r.bearing)}, you are below it. Hold the beam and chaff${k(s.keys.chaff)}.`, why: 'Zero closure plus ground clutter hides you from its Doppler seeker; chaff only works while you sit in the notch.', tone: 'warning' };
    return { text: `Missile active at ${clockCode(r.bearing)}: turn to put it at ${r.bearing >= 0 ? '3' : '9'} o'clock, dive, chaff${k(s.keys.chaff)}. ${MOVE_KEYS[notchFor(r.bearing)]} flies it: Notch ${r.bearing >= 0 ? 'left' : 'right'}.`, why: 'An active seeker needs closure to see you. Beam it and it sees you as ground clutter.', tone: 'warning', move: notchFor(r.bearing) };
  }
  if (s.lostMissile && r?.state !== 'launch') {
    const b = s.lostMissile.bearing, off = deg(b), at = b >= 0 ? '3' : '9';
    return {
      text: off >= 50 && off <= 130
        ? `It lost you. Hold the beam, stay low and keep chaffing${k(s.keys.chaff)}: it can find you again.`
        : `It lost you, but it still flies. Put it back at ${at} o'clock (${MOVE_KEYS[notchFor(b)]}) and stay low.`,
      why: `The RWR is quiet because its seeker is blind, not because it is gone. Turn in now and it sees you again. Give it ${Math.max(1, Math.ceil(LOST_HOLD_S - s.lostMissile.ago))} s more, then look for him.`,
      tone: 'warning', move: notchFor(b),
    };
  }
  if (r?.sam && (r.state === 'launch' || r.state === 'lock')) {
    const site = SAMS[r.sam].nato.split(' ')[0];
    const beam = r.bearing >= 0 ? '3' : '9';
    if (r.state === 'launch') return { text: `${site} launch from ${clockCode(r.bearing)}: beam the site (${MOVE_KEYS[notchFor(r.bearing)]}: put it at ${beam} o'clock), dive and chaff${k(s.keys.chaff)}.`, why: `A SAM rides the site's track to impact. Break the track (notch plus chaff, terrain) and it goes dumb.${r.sam === 'sa10' ? ' The SA-10 is the hardest to notch: get low and leave its ring.' : ''}`, tone: 'warning', move: notchFor(r.bearing) };
    return { text: `${site} lock at ${clockCode(r.bearing)}: you are inside its ring. Turn out of it (${MOVE_KEYS.drag}), or beam the site and descend.`, why: `Its ring is about ${fmtRange(SAMS[r.sam].threatRingKm * 1000, s.units, 0)}. A launch follows the lock within seconds.`, tone: 'caution', move: 'drag' };
  }
  if (r?.state === 'launch') {
    if (r.seeker === 'sarh') return { text: `${r.emitter} launched ${r.missile ?? 'a missile'} from ${clockCode(r.bearing)}: notch HIS radar. Put him at ${r.bearing >= 0 ? '3' : '9'} o'clock (${MOVE_KEYS[notchFor(r.bearing)]}) and dive.`, why: 'A semi-active shot rides his lock. Break the lock and the missile goes dumb and ignores chaff.', tone: 'warning', move: notchFor(r.bearing) };
    return { text: `${r.emitter} launched ${r.missile ?? 'a missile'} from ${clockCode(r.bearing)}. Beam (${MOVE_KEYS[notchFor(r.bearing)]}) or turn cold (${MOVE_KEYS.drag}) now, before it goes active.`, why: 'Distance is life: every second cold or on the beam costs the missile energy.', tone: 'warning', move: notchFor(r.bearing) };
  }
  const threatB = s.bandits.find(b => b.inRne && b.hot);
  if (r?.state === 'lock') {
    if ((s.shootCue || s.inRange) && s.primary && s.weapon && s.missilesLeft > 0) {
      const hold = s.keys.launchHoldS ? ` held ${s.keys.launchHoldS} s` : '';
      return {
        text: `${r.emitter} has you locked, and your shot on ${s.primary.label} is valid: fire${s.keys.launch ? ` (${s.keys.launch}${hold})` : ''}, then crank or beam.`,
        why: 'His lock usually means his launch is close. Get your missile off first so he has to defend too.',
        tone: 'caution',
      };
    }
    if (threatB) return { text: `${r.emitter} has you locked and you are inside his estimated turn-and-run range. Beam (${MOVE_KEYS[notchFor(r.bearing)]}) or turn cold (${MOVE_KEYS.drag}) now.`, why: `The ${R(threatB.rne ?? 0)} estimate assumes you turn away at launch.`, tone: 'caution', move: notchFor(r.bearing) };
    return { text: `${r.emitter} has you locked at ${clockCode(r.bearing)}. A launch may follow.`, why: 'A lock (steady tone) is the step before a launch. Keep your shot timeline, be ready to beam.', tone: 'caution' };
  }

  const sup = s.own.find(m => m.guidance === 'datalink' || m.guidance === 'sarh');
  if (sup) {
    const off = sup.targetOffDeg ?? 0;
    const sarh = sup.guidance === 'sarh';
    const time = sarh ? (sup.tti !== null ? `impact in ${Math.round(sup.tti)} s` : 'hold the lock') : sup.tta !== null ? `active in ${Math.round(sup.tta)} s` : 'on datalink';
    if (off > s.jet.gimbalDeg - 8) return { text: `Easy: ${sup.target} is ${Math.round(off)}° off the nose, gimbal is ±${s.jet.gimbalDeg}°. Turn back toward him.`, why: `Past the gimbal the radar drops him and ${sup.label} loses ${sarh ? 'its illumination' : 'datalink'}.`, tone: 'caution' };
    if (off < 25) return { text: `Crank (${MOVE_KEYS.crank}): put ${sup.target} 40–50° off the nose. ${sup.label} ${time}.`, why: sarh ? 'A Fox 1 needs your lock to impact; cranking slows the closure while you hold it.' : 'Cranking keeps him in your scan while you fly less toward his missiles (bigger F-pole).', tone: 'hi', move: 'crank' };
    return { text: `Good crank, hold it. ${sup.label} ${time}.`, why: sarh ? 'Keep the lock until impact: a Fox 1 goes dumb without it.' : 'Keep the track until pitbull; after that the missile needs nothing from you.', tone: 'ok' };
  }
  const act = s.own.find(m => m.guidance === 'active');
  if (act && !threatB) return { text: `${act.label} is pitbull on ${act.target}: it needs nothing from you now. Go cold (${MOVE_KEYS.drag}) or take the next target.`, why: 'Once its own seeker is on, turning away costs the missile nothing and keeps you out of his range.', tone: 'ok', move: 'drag' };

  if (threatB && s.missilesLeft > 0 && !s.shootCue) return { text: `You are hot inside ${threatB.name}’s estimated turn-and-run range (${R(threatB.rne ?? 0)}). Shoot or turn cold (${MOVE_KEYS.drag}) now.`, why: 'Turning away alone may not be enough here.', tone: 'caution', move: 'drag' };
  if (s.missilesLeft === 0) return { text: `Winchester: nothing left to shoot. Turn cold (${MOVE_KEYS.drag}) and extend.`, why: 'With no missiles your only job is to survive: keep him behind you and outside his range.', tone: 'caution', move: 'drag' };
  if (!s.weapon) return { text: 'Select a missile.', why: 'The launch zone and the shoot cue need a selected weapon.', tone: 'dim' };

  const iff = s.iff;
  if (iff && iff.mode === 'interrogate' && iff.wingman && s.primary && iff.primaryUnidentified && (iff.recentS === null || iff.recentS > IFF_RECENT_S)) {
    return {
      text: `Interrogate before you shoot: an unidentified contact may be your wingman. ${iff.key ? `IFF: ${iff.key}.` : 'Press IFF.'}`,
      why: 'A friend answers IFF; no reply never proves hostile. The jet lets you fire on a friend it has not identified.',
      tone: 'caution',
    };
  }
  const ecm = s.ecm;
  if (ecm?.jamLock && s.primary) {
    const hold = s.keys.launchHoldS ? ` held ${s.keys.launchHoldS} s` : '';
    if (s.shootCue) return { text: `Jam lock on ${s.primary.label}: fire${s.keys.launch ? ` (${s.keys.launch}${hold})` : ''}. It homes on his jammer.`, why: `No range and no launch zone on a jam lock. Inside about ${R(ecm.burnThrough)} you burn through and get range back.`, tone: 'hi' };
    return { text: `Jam lock on ${s.primary.label}, no shot: ${s.blocked || 'wait'}.`, why: `Keep closing: inside about ${R(ecm.burnThrough)} the lock turns into an ordinary STT with range.`, tone: 'dim' };
  }
  if (s.shootCue && s.primary) {
    const fox1 = s.weapon.seeker === 'sarh';
    const hold = s.keys.launchHoldS ? ` held ${s.keys.launchHoldS} s` : '';
    return {
      text: `${s.cueLabel ? `${s.cueLabel} on` : 'Launch available on'} ${s.primary.label}: fire${s.keys.launch ? ` (${s.keys.launch}${hold})` : ''}.${fox1 ? ' Then hold the lock to impact.' : ''}`,
      why: `${R(s.primary.range)}, ${marks.rmax} ${s.primary.rmax ? R(s.primary.rmax) : '--'}, ${marks.rne} ${s.primary.rne ? R(s.primary.rne) : '--'}. Simplified estimates. You can still miss inside ${marks.rne}.`,
      tone: 'hi',
    };
  }
  if (s.primary) {
    if (s.inRange) {
      const hold = s.keys.launchHoldS ? ` held ${s.keys.launchHoldS} s` : '';
      return {
        text: `${s.primary.label} in range: you can fire now${s.keys.launch ? ` (${s.keys.launch}${hold})` : ''}. ${s.cueLabel} lights inside ${marks.rne}${s.primary.rne ? ` (${R(s.primary.rne)})` : ''}.`,
        why: `${R(s.primary.range)}, ${marks.rmax} ${s.primary.rmax ? R(s.primary.rmax) : '--'}. Compare with ${marks.rne}, the estimate for a turn away (simplified).`,
        tone: 'hi',
      };
    }
    if (s.jet.autoStt && s.radarMode === 'tws') {
      const lockAt = s.primary.rmax ? ` (about ${R(s.primary.rmax * s.jet.autoStt)})` : '';
      return { text: `${s.primary.label} designated: the radar locks him by itself at ${Math.round(s.jet.autoStt * 100)} % of Rmax${lockAt}. Keep closing, high and fast.`, why: 'His RWR may show search until the auto-lock; then he gets a lock warning, and your shot is on.', tone: 'dim' };
    }
    if (/lock|STT/i.test(s.blocked) && !s.jet.autoStt) return { text: `Lock ${s.primary.label} for the ${s.weapon.name}: designate again${k(s.keys.designate)}.`, why: s.blocked, tone: 'hi' };
    if (s.primary.rmax && s.primary.range > s.primary.rmax) return { text: `${s.primary.label} at ${R(s.primary.range)}, ${marks.rmax} ${R(s.primary.rmax)}: keep closing, climb and speed up.`, why: 'Shoot high and fast: altitude and Mach at launch stretch every missile in DCS.', tone: 'dim' };
    return { text: `${s.primary.label} designated. Wait for the shoot cue.`, why: s.blocked || 'The cue lights when the launch rules allow the shot.', tone: 'dim' };
  }
  if (ecm && ecm.strobes > 0 && s.contacts === 0) {
    return ecm.hojWeapon
      ? { text: `Strobe on the scope: he is jamming. Lock the strobe${k(s.keys.designate)} for a home-on-jam shot, or close to burn-through.`, why: `A jammer shows bearing only. Your radar gets range back inside about ${R(ecm.burnThrough)}.`, tone: 'hi' }
      : { text: `Strobe on the scope: he is jamming. Your ${s.weapon.name} cannot home on jam: close to burn-through.`, why: `A jammer shows bearing only. Your radar gets range back inside about ${R(ecm.burnThrough)}.`, tone: 'dim' };
  }
  const dlc = s.contacts === 0 ? datalinkOnly(s) : null;
  if (dlc) {
    const off = deg(dlc.bearing);
    return {
      text: `${dlc.from} has a contact your radar does not: point the scan at its bearing, ${off < 10 ? 'on the nose' : `${Math.round(off)}° ${side(dlc.bearing)}`}, ${R(dlc.range)}, ${fmtAlt(dlc.alt, s.units)}.`,
      why: 'Here you need your own radar on the contact. Check that your scan covers its bearing and altitude.',
      tone: 'dim',
    };
  }
  if (s.contacts > 0) {
    if (s.jet.hasTws && s.radarMode === 'rws') return { text: `Contacts on the scope. Go TWS${k(s.keys.mode)} and designate the nearest${k(s.keys.designate)}.`, why: s.jet.twsLaunch ? 'TWS tracks them without a lock warning, and your Fox 3 can leave from TWS silently.' : 'In TWS you track him without a lock warning until the radar locks for the shot.', tone: 'hi' };
    if (s.jet.autoStt) return { text: `Slew the cursor onto the nearest contact (or click it) and designate${k(s.keys.designate)}: the radar locks by itself at ${Math.round(s.jet.autoStt * 100)} % of Rmax.`, why: 'For one target, СНП switches to STT. For the MiG-29S two-target exception, see СНП2 in TWS.', tone: 'hi' };
    return { text: `Designate the nearest contact: click it on the radar${k(s.keys.designate)}.`, why: s.jet.hasTws ? 'Designate first, then the launch zone and cue come up.' : `No multi-target TWS here: you lock (STT) to shoot, and he hears it.`, tone: 'hi' };
  }
  const near = s.bandits.slice().sort((a, b) => a.range - b.range)[0];
  if (near) {
    const off = deg(near.bearing);
    return {
      text: `GCI (trainer picture): ${near.name} ${off < 10 ? 'on the nose' : `${Math.round(off)}° ${side(near.bearing)}`}, ${R(near.range)}. ${off > 30 ? `Turn toward him (${MOVE_KEYS.hot}) and search.` : 'Search: he will show in a frame or two.'}`,
      why: 'The radar only sees inside its scan: point the nose at him and check the bars cover his altitude.',
      tone: 'dim', ...(off > 30 ? { move: 'hot' as const } : {}),
    };
  }
  return { text: 'All bandits are down.', why: 'Splash. The debrief opens in a moment.', tone: 'ok' };
}
