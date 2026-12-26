/**
 * [OWNER: page-radar-lab] World glue shared by the page and its tests (no DOM): build a scene's World,
 * apply a scan preset, track when each target was painted, and turn the World into an exercise Snap.
 */
import { World } from '../../sim/world';
import type { Aircraft, EntityId } from '../../sim/types';
import type { FighterId } from '../../data/types';
import { AIRCRAFT } from '../../data/aircraft';
import { radarLab } from '../../sim/scenarios';
import { burnThroughRange, explainDetection, iffReply, isJammed, revisitTime, scanElevationLimits } from '../../sim/radar';
import { fighterSpec, fighterType } from '../../sim/jet';
import { D2R, R2D, groundRange } from '../../sim/math';
import type { Units } from '../../app/format';
import { buildRadarPicture } from '../../sim/picture';
import type { DlSnap, IffSnap, JamSnap, Scene, ScanPreset, Snap, TargetSnap } from './exercises';
import { coverageAt } from './geometry';

export const PLAYER = 'player';

/** How far behind the player the exercise AWACS orbits (m). */
export const AWACS_BEHIND_M = 120_000;

export interface PaintRec { first: number | null; firstRange: number | null; last: number | null; seen: boolean }

export interface LabWorld { world: World; me: Aircraft; targetIds: EntityId[] }

/** A fresh World for the scene, own radar set to the preset (MAN centring: the scan stays where it is put). */
export function buildLabWorld(ac: FighterId, units: Units, scene: Scene, preset: ScanPreset, seed = 7): LabWorld {
  const world = new World(seed);
  const lab = radarLab(world, ac, scene.targets, { playerAlt: scene.playerAlt, playerMach: scene.playerMach, units, playerStores: {} });
  const me = world.get(PLAYER);
  if (!me) throw new Error('radar lab: no player');
  applyPreset(world, ac, preset);
  // Jammers: the scenario flag (setJamming refuses a jet without a jammer in DCS, so the scene picks one that has it).
  scene.targets.forEach((t, i) => { if (t.jamming) world.setJamming(lab.targetIds[i], true); });
  // Friends: the scenario spawns every target red; a friendly one flies for the player's side and answers his IFF.
  scene.targets.forEach((t, i) => { const a = t.friendly ? world.get(lab.targetIds[i]) : undefined; if (a) a.side = me.side; });
  // A friend with his radar on (datalink donor): flown straight by the script with a fixed search ahead, no AI scan
  // pattern, so his tracks go out from the start of the scene.
  scene.targets.forEach((t, i) => {
    const a = world.get(lab.targetIds[i]);
    if (!a || !t.friendly || !t.radar || t.radar === 'off') return;
    a.controller = 'script';
    world.setRadarMode(a.id, t.radar);
    world.setScan(a.id, { autoCenter: false, azHalf: 30 * D2R, bars: 2, azCenter: 0, elCenter: 0 });
  });
  // Datalink: a friendly AWACS orbit 120 km behind the player (not an entity); FC3 jets start with the radar off.
  if (scene.awacs) world.setAwacs(me.side, { x: me.pos.x - Math.sin(me.heading) * AWACS_BEHIND_M, y: 9000, z: me.pos.z + Math.cos(me.heading) * AWACS_BEHIND_M });
  if (scene.radarOff) world.setRadarMode(PLAYER, 'off');
  return { world, me, targetIds: lab.targetIds };
}

export function applyPreset(world: World, ac: FighterId, p: ScanPreset): void {
  const r = AIRCRAFT[ac].radar;
  world.setRadarMode(PLAYER, r.modes.includes(p.mode) ? p.mode : 'rws');
  world.setScan(PLAYER, {
    autoCenter: false, azHalf: p.azHalfDeg * D2R, bars: p.bars, azCenter: p.azCenterDeg * D2R, elCenter: p.elCenterDeg * D2R,
    rangeScale: p.rangeScaleM, cursor: { az: 0, range: p.cursorM },
    expectedRange: p.expectedRangeM ?? p.cursorM,
  });
}

export function readScan(me: Aircraft): ScanPreset {
  const st = me.radar;
  return {
    // Search modes survive a scene restart; STT / ACM / off go back to search.
    mode: st.mode === 'tws' || st.mode === 'vs' ? st.mode : 'rws',
    azHalfDeg: Math.round(st.azHalf * R2D), bars: st.bars, azCenterDeg: st.azCenter * R2D, elCenterDeg: st.elCenter * R2D,
    rangeScaleM: st.rangeScale, cursorM: st.cursor.range,
    ...(st.expectedRange !== null ? { expectedRangeM: st.expectedRange } : {}),
  };
}

/** Sim time of the latest paint of a target: its RWS brick or its track's last hit. */
export function lastPaintOf(me: Aircraft, id: EntityId): number | null {
  const st = me.radar;
  let last: number | null = null;
  for (const b of st.bricks) if (b.targetId === id && (last === null || b.t > last)) last = b.t;
  const tr = st.tracks.find(x => x.targetId === id);
  // A jam lock's track is a bearing-only placeholder, not a paint.
  const jamLocked = st.mode === 'stt' && !!st.stt.hoj && st.stt.targetId === id;
  if (tr && !jamLocked && (last === null || tr.lastHit > last)) last = tr.lastHit;
  return last;
}

export type PaintEvent = { kind: 'first' | 'lost' | 'back'; target: Aircraft; range: number; reason: string };

/** Short pilot reason a target is not on the scope right now. */
export function shortReason(world: World, me: Aircraft, tg: Aircraft): string {
  const ex = explainDetection(world, me, tg);
  if (!ex.inGimbal) return 'outside the gimbal';
  if (isJammed(me, tg)) return 'jamming: strobe only';
  if (!ex.inAzimuth) return 'outside the azimuth';
  if (!ex.inBars) return 'outside the bars';
  if (ex.range > ex.detectRange) return 'beyond range';
  if (ex.notched) return 'in the notch';
  if (me.radar.mode === 'vs' && ex.reasons.some(x => /^VS only/.test(x))) return 'not closing (VS)';
  return 'no fresh paint';
}

/** Update paint records; "seen" = painted within the last revisit + 1 s (the brick life). */
export function updatePaints(world: World, me: Aircraft, ids: EntityId[], paint: Map<EntityId, PaintRec>, onEvent?: (e: PaintEvent) => void): void {
  const hold = revisitTime(me.radar) + 1;
  for (const id of ids) {
    const tg = world.get(id);
    let rec = paint.get(id);
    if (!rec) { rec = { first: null, firstRange: null, last: null, seen: false }; paint.set(id, rec); }
    if (!tg) continue;
    const last = lastPaintOf(me, id);
    if (last !== null && (rec.last === null || last > rec.last)) {
      rec.last = last;
      if (rec.first === null) {
        rec.first = last;
        rec.firstRange = groundRange(me.pos, tg.pos);
        onEvent?.({ kind: 'first', target: tg, range: rec.firstRange, reason: '' });
      }
    }
    const seen = tg.alive && rec.last !== null && world.t - rec.last <= hold;
    if (rec.seen && !seen) onEvent?.({ kind: 'lost', target: tg, range: groundRange(me.pos, tg.pos), reason: shortReason(world, me, tg) });
    else if (!rec.seen && seen && rec.first !== null && rec.first !== rec.last) onEvent?.({ kind: 'back', target: tg, range: groundRange(me.pos, tg.pos), reason: '' });
    rec.seen = seen;
  }
}

export function snapTarget(world: World, me: Aircraft, id: EntityId, role: string, rec: PaintRec | undefined, inspected: boolean): TargetSnap | null {
  const tg = world.get(id);
  if (!tg || !tg.alive) return null;
  const ex = explainDetection(world, me, tg);
  return {
    id, role, callsign: tg.callsign,
    range: ex.range, groundRange: groundRange(me.pos, tg.pos), alt: tg.pos.y, az: ex.az * R2D, el: ex.el * R2D,
    inGimbal: ex.inGimbal, inAz: ex.inGimbal && ex.inAzimuth, inBars: ex.inBars, beyond: ex.range > ex.detectRange,
    notched: ex.notched, detectable: ex.detectable, detectRange: ex.detectRange, radial: ex.radialSpeed,
    groundSpeed: Math.hypot(tg.vel.x, tg.vel.z),
    seenNow: !!rec?.seen, lastPaint: rec?.last ?? null, firstSeenRange: rec?.firstRange ?? null, inspected,
  };
}

/** Where the scan coverage is read (m): the expected range on the FC3 Russian HUDs, which their aiming keys set; else the cursor. */
export function readRange(st: Aircraft['radar']): number { return st.expectedRange ?? st.cursor.range; }

/** Coverage (m, absolute) at that range. */
export function coverageNow(me: Aircraft): { top: number; bottom: number; range: number } {
  const st = me.radar;
  const lim = scanElevationLimits(fighterSpec(me), st);
  const at = readRange(st);
  return { ...coverageAt(me.pos.y, at, lim.top * R2D, lim.bottom * R2D), range: at };
}

export function buildSnap(
  world: World, me: Aircraft, units: Units, scene: Scene, ids: EntityId[], paint: Map<EntityId, PaintRec>,
  inspected: ReadonlySet<EntityId>, selected: EntityId | null,
): Snap {
  const st = me.radar;
  const cov = coverageNow(me);
  return {
    t: world.t, ac: fighterType(me), units, mode: st.mode, ownAlt: me.pos.y, frame: st.frameTime, revisit: revisitTime(st), bars: st.bars,
    azHalfDeg: Math.round(st.azHalf * R2D), azCenterDeg: st.azCenter * R2D, elCenterDeg: st.elCenter * R2D,
    readRange: cov.range, covTop: cov.top, covBottom: cov.bottom, selectedId: selected,
    targets: ids.map((id, i) => snapTarget(world, me, id, scene.targets[i]?.role ?? '', paint.get(id), inspected.has(id)))
      .filter((x): x is TargetSnap => !!x),
    jam: jamSnap(world, me, ids.find((_, i) => scene.targets[i]?.jamming)),
    iff: iffSnap(world, me, ids.find((_, i) => scene.targets[i]?.friendly), ids.find((_, i) => scene.targets[i]?.role === 'hostile'), paint),
    dl: scene.awacs ? dlSnap(world, me, units) : undefined,
  };
}

/** The own datalink picture as the display gets it, and what the radar holds in STT (datalink exercise). */
export function dlSnap(world: World, me: Aircraft, units: Units): DlSnap | undefined {
  const pic = buildRadarPicture(world, me.id, { units });
  if (!pic) return undefined;
  const st = me.radar;
  const tracks = pic.datalink.map(d => ({
    targetId: d.targetId, source: d.source, donorLabel: d.donorLabel, az: d.az * R2D, range: d.range, correlated: d.correlated, age: d.age,
  }));
  const held = st.mode === 'stt' && st.stt.lostFor === 0 && !st.stt.hoj ? st.stt.targetId : null;
  const on = held ? tracks.filter(x => x.targetId === held) : [];
  return {
    radarOn: st.mode !== 'off', tracks,
    lock: !held ? null : on.some(x => x.source !== 'ppli') ? 'dl' : on.length ? 'ppli' : 'other',
  };
}

/** What the own IFF holds on the IFF exercise's friend and hostile, and which of them is locked. */
export function iffSnap(world: World, me: Aircraft, friendId: EntityId | undefined, hostileId: EntityId | undefined, paint: Map<EntityId, PaintRec>): IffSnap | undefined {
  const fr = friendId ? world.get(friendId) : undefined, ho = hostileId ? world.get(hostileId) : undefined;
  if (!friendId || !hostileId || !fr?.alive || !ho?.alive) return undefined;
  const st = me.radar;
  const raw = (id: EntityId) => st.iff.find(x => x.targetId === id);
  const fRaw = raw(friendId);
  const holding = st.mode === 'stt' && st.stt.lostFor === 0 ? st.stt.targetId : null;
  return {
    friendId, hostileId,
    friendSeen: !!paint.get(friendId)?.seen, hostileSeen: !!paint.get(hostileId)?.seen,
    friendAz: explainDetection(world, me, fr).az * R2D, hostileAz: explainDetection(world, me, ho).az * R2D,
    friendReply: !!iffReply(world, me, friendId)?.friend,
    replyAge: fRaw?.friend ? world.t - fRaw.t : null,
    hostileAsked: !!raw(hostileId),
    stt: holding === friendId ? 'friend' : holding === hostileId ? 'hostile' : null,
  };
}

/** What the own radar holds on the scene's jammer (bearing, strobe, jam lock, ordinary lock). */
export function jamSnap(world: World, me: Aircraft, id: EntityId | undefined): JamSnap | undefined {
  const tg = id ? world.get(id) : undefined;
  if (!id || !tg || !tg.alive) return undefined;
  const st = me.radar;
  const on = st.mode === 'stt' && st.stt.targetId === id;
  return {
    targetId: id, jamming: tg.jamming, az: explainDetection(world, me, tg).az * R2D,
    range: me.pos.distanceTo(tg.pos), burnThrough: burnThroughRange(me),
    strobe: st.strobes.some(x => x.targetId === id),
    hoj: on && !!st.stt.hoj,
    stt: on && !st.stt.hoj && st.stt.lostFor === 0,
  };
}

/** Would the scene restart now: over time, or a closing target inside the minimum range. */
export function needsRestart(world: World, me: Aircraft, ids: EntityId[], scene: Scene): boolean {
  if (world.t > scene.maxTime) return true;
  return ids.some(id => {
    const tg = world.get(id);
    if (!tg || !tg.alive) return false;
    const closing = (tg.pos.x - me.pos.x) * (tg.vel.x - me.vel.x) + (tg.pos.z - me.pos.z) * (tg.vel.z - me.vel.z) < 0;
    return closing && groundRange(me.pos, tg.pos) < scene.minRange;
  });
}
