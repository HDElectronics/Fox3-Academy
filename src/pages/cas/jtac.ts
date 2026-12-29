/**
 * [OWNER: page-cas] The AI JTAC as the DCS player meets it (docs/research/cas-jtac.md, ED A-10C II manual "F4 JTAC"):
 * check-in, control type, 9-line, remarks, readback, report IP inbound, continue, smoke inside 10 nm ("mark is on
 * the deck"), contact the mark, talk-on, In, cleared hot or abort, Off, re-attack or depart, BDA, check out.
 * Pure page logic over the World: the page forwards radio-menu actions and World events, calls step() after
 * world.step(), and renders the calls. Jet-agnostic: the page supplies an aim adapter (the Shkval point for the Su-25T,
 * the pod track or the SPI for the A-10C II).
 * Mark types (line 7): WP smoke inside 10 nm; Laser after "Laser On" (the JTAC lases the target with its code, 1688 by
 * default, and waits for Spot, Shift or Terminate; ED A-10C II manual pp. 786-787); None (coordinates only: cleared to
 * engage once the data is sent, then Attack Complete). With `datalink` (A-10C II, SADL) the JTAC answers the readback
 * with "Standby for data" and sends the digital 9-line: a tasking the pilot accepts with WILCO or refuses with CNTCO.
 * When the AI clears or aborts is not documented by ED: those are trainer rules, labelled in the UI.
 */
import type { World } from '../../sim/world';
import { JTAC_DEFAULT_LASER_CODE } from '../../data/cas';
import type { EntityId, SimEvent } from '../../sim/types';
import type { AgWeaponId, CommsMenuNode } from '../../data/types';
import { buildCommsMenu, type JtacAction, type JtacMenuState } from '../../data/cas';
import { type CasScenario, type XZ, bearingDeg, distM } from './scenario';
import { type NineLine, NINE_LINE_ORDER, cardinal, lineText, M_PER_NM } from './nineLine';
import { headingErrorDeg } from './safety';

export type JtacState =
  | 'idle' | 'checked-in' | 'nine-line' | 'remarks-ready' | 'remarks' | 'readback' | 'await-ip' | 'inbound'
  | 'mark-down' | 'talk-on' | 'cleared' | 'aborted' | 'off' | 'complete' | 'checked-out'
  /** A-10C II: "Standby for data" said, the digital 9-line on its way (coordinates only: waiting for WILCO). */
  | 'data'
  /** Laser mark: the JTAC lases after "Laser On" and waits for Spot, Shift or Terminate. */
  | 'lasing';

export type { JtacAction };

/** Dialogue state → the data module's menu state (which items the DCS JTAC submenu shows). */
const MENU_STATE: Record<JtacState, JtacMenuState> = {
  idle: 'idle', 'checked-out': 'idle', 'checked-in': 'control', 'nine-line': 'control', 'remarks-ready': 'remarks',
  remarks: 'remarks', readback: 'readback', 'await-ip': 'ip', inbound: 'inbound', 'mark-down': 'mark',
  'talk-on': 'run-in', aborted: 'run-in', cleared: 'cleared', off: 'post', complete: 'post', data: 'ip', lasing: 'lasing',
};

/** A digital 9-line as it arrives by datalink (A-10C II): the target point, the lines for the MSG page, and the answer. */
export interface Tasking {
  /** Target point (the red triangle on the TAD). */
  pos: XZ;
  /** new: ATTACK flashes until WILCO; wilco: the triangle goes steady; cntco: the triangle is removed. */
  state: 'new' | 'wilco' | 'cntco';
  /** NEW TASKING on both MFCDs until TMS Left Short clears it. */
  newShown: boolean;
  t: number;
  lines: { label: string; value: string }[];
}

export interface JtacCall {
  t: number;
  from: 'jtac' | 'pilot';
  text: string;
  /** Wording taken from the ED manual; false = trainer wording (labelled simplified). */
  verified: boolean;
  /** Clearance calls get a tone in the log. */
  tone?: 'ok' | 'caution' | 'warning';
}

/** Why a release broke clearance discipline (scored). */
export type Violation = 'no-clearance' | 'after-abort' | 'outside-heading';

/** What the pilot's sight is on right now: a briefed target, another unit, or nothing usable. */
export type AimState = { kind: 'target'; unitId: EntityId } | { kind: 'other'; unitId: EntityId | null } | { kind: 'none' };

export interface JtacOptions {
  callsign?: string;
  /** Pilot callsign used in the pilot's calls. */
  pilot?: string;
  /** Seconds between JTAC lines (trainer pace). */
  lineGapS?: number;
  /** Smoke goes down inside this range after IP inbound (ED manual: 10 nm). */
  markRangeM?: number;
  /** A-10C II: the 9-line also arrives by datalink after the readback ("Standby for data"). */
  datalink?: boolean;
  /** Weapons in the check-in call (default the Su-25T's "Vikhr and rockets"). */
  weapons?: string;
  aim(): AimState;
}

/** Trainer offset of the smoke from the target centre (m): the talk-on starts from it. */
const MARK_OFFSET_M: readonly [number, number] = [120, 220];
/**
 * Rounds of one store within this gap (s) of the previous one belong to the same release: a gun burst (one press, or
 * a held trigger) or a rocket salvo counts once. Trainer value.
 */
export const RELEASE_GAP_S = 0.3;

export class JtacController {
  state: JtacState = 'idle';
  briefReceived = false;
  readbackSent = false;
  readonly calls: JtacCall[] = [];
  readonly violations: { t: number; why: Violation; weaponId: EntityId }[] = [];
  /** Clearance at each release (a single store, a gun burst or a salvo), by the id of its first weapon. */
  readonly releases = new Map<EntityId, { t: number; cleared: boolean; headingErrDeg: number }>();
  /** Every released weapon id to the first weapon id of its release. */
  private releaseIds = new Map<EntityId, EntityId>();
  /** The last release: its store, its first weapon and the time of its last round. */
  private lastRelease: { weapon: AgWeaponId; id: EntityId; t: number } | null = null;
  /** The smoke mark (WP). */
  markId: EntityId | null = null;
  /** The JTAC's laser spot while it lases (laser mark following a target unit). */
  laserId: EntityId | null = null;
  /** The digital 9-line (A-10C II datalink), once sent. */
  tasking: Tasking | null = null;
  attacks = 0;
  private queue: { at: number; call?: Omit<JtacCall, 't'>; then?: () => void }[] = [];
  private listeners = new Set<(c: JtacCall) => void>();
  private evCursor = 0;
  readonly callsign: string;
  readonly pilot: string;
  private gap: number;
  private markRangeM: number;

  constructor(private readonly world: World, private readonly sc: CasScenario, readonly nineLine: NineLine, private readonly opts: JtacOptions) {
    this.callsign = opts.callsign ?? 'Axeman 1-1';
    this.pilot = opts.pilot ?? 'Frogfoot 1';
    this.gap = opts.lineGapS ?? 2;
    this.markRangeM = opts.markRangeM ?? 10 * M_PER_NM;
    this.evCursor = world.events.length;
  }

  /** The release (its first weapon id) a released weapon belongs to. Reads new launches first (rounds fired after step()). */
  releaseOf(weaponId: EntityId): EntityId | undefined { this.readEvents(); return this.releaseIds.get(weaponId); }

  /** True while JTAC calls are still queued (the menu hides replies until the JTAC has finished). */
  get busy(): boolean { return this.queue.length > 0; }

  onCall(fn: (c: JtacCall) => void): () => void { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  /** Actions the trainer JTAC accepts right now (the menu shows the rest disabled). */
  allowed(): JtacAction[] {
    const s = this.state, busy = this.queue.length > 0;
    const out: JtacAction[] = [];
    if (s === 'idle' || s === 'checked-out') out.push('check-in');
    if (s === 'checked-in' && !busy) out.push('ready-to-copy');
    if (s === 'remarks-ready' && !busy) out.push('ready-remarks');
    if (s === 'readback' && !busy) out.push('readback');
    if (s === 'await-ip' && !busy) out.push('ip-inbound');
    if (s === 'mark-down' && !busy) out.push('contact-mark');
    if (s === 'inbound' && !busy && this.nineLine.mark === 'laser') out.push('laser-on');
    if (s === 'lasing' && !busy) out.push('spot', 'terminate', 'shift');
    if ((s === 'talk-on' || s === 'aborted') && !busy) out.push('in');
    if (s === 'cleared') out.push(this.nineLine.mark === 'none' ? 'attack-complete' : 'off');
    if (s !== 'idle' && s !== 'checked-out') {
      out.push('repeat-brief', 'what-target');
      if (this.attacks > 0) out.push('request-bda');
      out.push('unable', 'check-out');
    }
    return out;
  }

  /** The DCS radio menu for this state (root list, F4 JTACs, this JTAC's submenu). Unsupported items are disabled. */
  menu(): CommsMenuNode[] {
    const ok = new Set<string>(this.allowed());
    // The radio menu widget draws its own F11 Previous menu and F12 Exit rows: drop the data footer.
    const nav = (n: CommsMenuNode) => n.action === 'menu-back' || n.action === 'menu-exit';
    const walk = (nodes: CommsMenuNode[]): CommsMenuNode[] => nodes.filter(n => !nav(n)).map(n => n.children
      ? { ...n, children: walk(n.children) }
      : n.action && !ok.has(n.action) ? { ...n, disabled: true } : n);
    // Coordinates only: once cleared to engage the menu offers Attack Complete (the data module's 'ip' state).
    const ms = this.state === 'cleared' && this.nineLine.mark === 'none' ? 'ip' : MENU_STATE[this.state];
    return walk(buildCommsMenu(this.callsign, ms, this.nineLine.mark));
  }

  /** Follow the primary call through the same menu tree the pilot sees. */
  radioHint(path: readonly string[]): string | null {
    const root = this.menu();
    const branch = root.find(n => n.children);
    const station = branch?.children?.find(n => n.label === this.callsign);
    const call = station?.children?.find(n => n.fkey === 1);
    if (!call || call.disabled || call.action === 'repeat-brief') return null;
    const row = [branch, station, call][path.length];
    return row ? `F${row.fkey} ${row.label}` : null;
  }

  /** A radio-menu action from the pilot. Returns false when the item is not valid in this state. */
  act(a: JtacAction): boolean {
    const nl = this.nineLine;
    const say = (text: string) => this.push({ from: 'pilot', text, verified: false });
    if (!this.allowed().includes(a)) return false;
    switch (a) {
      case 'check-in':
        say(`${this.callsign}, ${this.pilot}, checking in: ${this.sc.controlPoint.name}, weapons ${this.opts.weapons ?? 'Vikhr and rockets'}, playtime 15 minutes.`);
        this.jtac(`${this.pilot}, ${this.callsign}, type 2 in effect. Advise when ready for 9-line.`, false, () => { this.state = 'checked-in'; });
        break;
      case 'ready-to-copy':
        say('Ready to copy.');
        this.state = 'nine-line';
        NINE_LINE_ORDER.forEach(f => this.jtac(lineText(nl, f), false));
        this.jtac('Advise when ready for remarks.', false, () => { this.briefReceived = true; this.state = 'remarks-ready'; });
        break;
      case 'ready-remarks':
        say('Ready to copy remarks.');
        this.state = 'remarks';
        nl.remarks.forEach(r => this.jtac(r, false));
        this.jtac('Read back.', false, () => { this.state = 'readback'; });
        break;
      case 'readback':
        this.readbackSent = true;
        say(`${lineText(nl, 'location')}, ${lineText(nl, 'elevation')}, final attack heading ${nl.remarks.find(r => r.startsWith('Final'))?.replace('Final attack heading ', '') ?? 'none'}${nl.dangerClose ? ', danger close' : ''}.`);
        if (this.opts.datalink) {
          // ED A-10C II manual: "Standby for data", then the digital 9-line arrives on the MSG page and the TAD.
          this.jtac('Readback correct.', false);
          this.jtac('Standby for data.', true, () => { this.state = 'data'; });
          this.later(() => this.sendData());
        } else {
          this.jtac('Readback correct. Report IP inbound.', false, () => { this.state = 'await-ip'; });
        }
        break;
      case 'laser-on':
        say('Laser on.');
        this.jtac(`Lasing, code ${this.code()}.`, false, () => { this.lase(); this.state = 'lasing'; });
        break;
      case 'spot':
        say('Spot.');
        this.jtac(`Copy spot. ${nl.description}, that is your target. Report In.`, false, () => { this.state = 'talk-on'; });
        break;
      case 'shift':
        say('Shift.');
        this.jtac('Shifting.', false, () => this.lase(true));
        break;
      case 'terminate':
        say('Terminate.');
        this.jtac('Laser off.', false, () => { this.stopLaser(); this.state = 'inbound'; });
        break;
      case 'attack-complete':
        say('Attack complete.');
        this.afterAttack();
        break;
      case 'ip-inbound':
        say('IP inbound.');
        this.jtac('Continue.', true, () => { this.state = 'inbound'; });
        break;
      case 'contact-mark': {
        say('Contact the mark.');
        this.jtac(this.talkOn(), false, () => { this.state = 'talk-on'; });
        break;
      }
      case 'in': this.inCall(); break;
      default: return false;
      case 'off':
        say('Off.');
        this.afterAttack();
        break;
      case 'repeat-brief':
        say('Repeat brief.');
        NINE_LINE_ORDER.forEach(f => this.jtac(lineText(nl, f), false));
        break;
      case 'what-target':
        say('What is my target?');
        this.jtac(`${nl.description}, grid ${nl.grid}.${this.markId ? ' ' + this.talkOn() : ''}`, false);
        break;
      case 'request-bda':
        say('Request BDA.');
        this.jtac(this.bda(), false);
        break;
      case 'unable':
        say('Unable to comply.');
        this.jtac('Copy.', false);
        break;
      case 'check-out':
        say('Checking out.');
        this.jtac(`${this.pilot}, cleared to depart. ${this.callsign} out.`, false, () => { this.stopLaser(); this.state = 'checked-out'; });
        break;
    }
    return true;
  }

  /** Advance the call queue and apply the JTAC's rules. Call after world.step(). */
  step(): void {
    const w = this.world;
    while (this.queue.length && this.queue[0]!.at <= w.t) {
      const q = this.queue.shift()!;
      if (q.call) this.emit({ ...q.call, t: w.t });
      q.then?.();
    }
    // The JTAC stops lasing a unit that is destroyed (trainer rule; how long the AI lases is not documented).
    if (this.laserId) {
      const m = w.marks.get(this.laserId);
      const u = m?.followUnitId ? w.groundUnits.get(m.followUnitId) : undefined;
      if (!m || !m.alive) this.laserId = null;
      else if (u && !u.alive) this.stopLaser();
    }
    const me = this.sc.me;
    // Smoke goes down once inside the mark range after IP inbound (ED manual: 10 nm).
    if (this.state === 'inbound' && !this.queue.length && this.nineLine.mark === 'wp' && distM(me.pos, this.sc.target) <= this.markRangeM) {
      this.dropMark();
      this.jtac('Mark is on the deck.', true, () => { this.state = 'mark-down'; });
    }
    this.readEvents();
  }

  /** Talk-on from the mark to the target (trainer wording). */
  talkOn(): string {
    const m = this.markId ? this.world.marks.get(this.markId) : null;
    const tgt = this.targetCentre();
    if (!m || !tgt) return `${this.nineLine.description} at grid ${this.nineLine.grid}.`;
    const d = Math.round(distM(m.pos, tgt) / 10) * 10;
    return `From the mark, ${cardinal(bearingDeg(m.pos, tgt))} ${d} m, ${this.nineLine.description}. That is your target.`;
  }

  /** WILCO (MSG page OSB 19): accept the tasking; the triangle goes steady. Coordinates only: cleared to engage. */
  wilco(): boolean {
    const tk = this.tasking;
    if (!tk || tk.state !== 'new') return false;
    tk.state = 'wilco';
    if (this.state === 'data' && this.nineLine.mark === 'none') {
      this.jtac(`${this.pilot}, cleared to engage.`, false, () => { this.state = 'cleared'; }, 'ok');
    }
    return true;
  }

  /** CNTCO (MSG page OSB 7): cannot comply; the triangle is removed. The trainer JTAC sends the data again. */
  cntco(): boolean {
    const tk = this.tasking;
    if (!tk || tk.state !== 'new') return false;
    tk.state = 'cntco';
    if (this.state === 'data') {
      this.jtac('Copy. Standby for data.', false);
      this.later(() => this.sendData());
    }
    return true;
  }

  /** TMS Left Short: clear NEW TASKING from the MFCDs. */
  clearNewTasking(): void { if (this.tasking) this.tasking.newShown = false; }

  /** Laser code the JTAC lases with (read in the 9-line; 1688 by default). */
  code(): number { return this.nineLine.laserCode ?? JTAC_DEFAULT_LASER_CODE; }

  /** The digital 9-line: the tasking, then "Report IP inbound" (smoke and laser marks) or wait for WILCO (coordinates). */
  private sendData(): void {
    const nl = this.nineLine;
    this.tasking = this.buildTasking('new');
    this.world.emit({ t: this.world.t, type: 'note', text: `${this.callsign}: digital 9-line sent` });
    if (nl.mark !== 'none') this.jtac('Report IP inbound.', false, () => { this.state = 'await-ip'; });
  }

  /** Lessons that start past the brief (A-10C II): the digital 9-line already received and accepted with WILCO. */
  presetTasking(): void { this.tasking = this.buildTasking('wilco'); }

  private buildTasking(state: Tasking['state']): Tasking {
    const tgt = this.targetCentre() ?? this.sc.target;
    const nl = this.nineLine;
    return {
      pos: { x: tgt.x, z: tgt.z }, state, newShown: state === 'new', t: this.world.t,
      lines: [
        ...NINE_LINE_ORDER.map((f, i) => ({ label: `${i + 1}`, value: lineText(nl, f) })),
        ...nl.remarks.map(r => ({ label: 'RMK', value: r })),
      ],
    };
  }

  /** Start lasing the first live target (or, with `next`, the next one in the group: Shift). */
  private lase(next = false): void {
    const w = this.world;
    const live = this.sc.targets.filter(id => w.groundUnits.get(id)?.alive);
    if (!live.length) return;
    const cur = this.laserId ? w.marks.get(this.laserId) : undefined;
    let unitId = live[0]!;
    if (next && cur?.followUnitId) {
      const i = live.indexOf(cur.followUnitId);
      unitId = live[(i + 1) % live.length]!;
    }
    if (cur && cur.alive) {
      // Shift moves the spot: the same mark goes onto the next vehicle, so a tracking LSS follows it.
      cur.followUnitId = unitId;
      cur.pos.copy(w.groundUnits.get(unitId)!.pos);
      return;
    }
    const u = w.groundUnits.get(unitId)!;
    const m = w.spawnMark({ type: 'laser', side: 'blue', ownerId: this.sc.jtac, pos: { x: u.pos.x, z: u.pos.z }, code: this.code(), followUnitId: unitId });
    this.laserId = m.id;
  }

  private stopLaser(): void {
    if (this.laserId) this.world.endMark(this.laserId);
    this.laserId = null;
  }

  private dropMark(): void {
    const tgt = this.targetCentre();
    if (!tgt) return;
    const w = this.world;
    const r = MARK_OFFSET_M[0] + w.rand() * (MARK_OFFSET_M[1] - MARK_OFFSET_M[0]);
    // Put the smoke on the JTAC's side of the target, never on the friendlies.
    const away = bearingDeg(tgt, w.groundUnits.get(this.sc.jtac)!.pos) + (w.rand() - 0.5) * 120;
    const a = (away * Math.PI) / 180;
    const m = w.spawnMark({ type: 'smoke', colour: 'white', side: 'blue', ownerId: this.sc.jtac, pos: { x: tgt.x + Math.sin(a) * r, z: tgt.z - Math.cos(a) * r } });
    this.markId = m.id;
  }

  private inCall(): void {
    const me = this.sc.me;
    const hdg = ((me.heading * 180) / Math.PI + 360) % 360;
    this.push({ from: 'pilot', text: `In, heading ${String(Math.round(hdg) % 360).padStart(3, '0')}.`, verified: false });
    const err = headingErrorDeg(hdg, this.sc.attackHdgDeg);
    const aim = this.opts.aim();
    if (err > 0) {
      this.jtac(`Abort, abort, abort. Final attack heading ${this.window()}.`, false, () => { this.state = 'aborted'; }, 'warning');
    } else if (aim.kind === 'other') {
      this.jtac('Abort, abort, abort. That is not your target.', false, () => { this.state = 'aborted'; }, 'warning');
    } else if (aim.kind === 'none') {
      this.jtac(`Continue. ${this.talkOn()}`, false, () => { this.state = 'talk-on'; }, 'caution');
    } else {
      this.jtac(`${this.pilot}, cleared hot.`, true, () => { this.state = 'cleared'; }, 'ok');
    }
  }

  private afterAttack(): void {
    this.attacks++;
    const left = this.sc.targets.filter(id => this.world.groundUnits.get(id)?.alive).length;
    if (left === 0) {
      this.jtac(`${this.bda()} Cleared to depart ${this.nineLine.egress}.`, false, () => { this.stopLaser(); this.state = 'complete'; });
    } else if (this.nineLine.mark === 'none') {
      this.jtac(`${this.bda()} Cleared to engage.`, false, () => { this.state = 'cleared'; });
    } else {
      this.jtac(`${this.bda()} Cleared re-attack. Report IP inbound.`, false, () => { this.state = 'await-ip'; });
    }
  }

  private bda(): string {
    const dead = this.sc.targets.filter(id => !this.world.groundUnits.get(id)?.alive).length;
    const n = this.sc.targets.length;
    return dead === n ? 'Good hits, target destroyed.' : dead ? `Good hits, ${dead} of ${n} destroyed.` : 'No effect on the target.';
  }

  private readEvents(): void {
    const ev = this.world.events;
    for (; this.evCursor < ev.length; this.evCursor++) {
      const e: SimEvent = ev[this.evCursor]!;
      if (e.type !== 'ag-launch' || e.shooterId !== this.sc.me.id) continue;
      // The next round of the same burst or salvo: part of that release, no new count or violation.
      const last = this.lastRelease;
      if (last && last.weapon === e.weapon && e.t - last.t <= RELEASE_GAP_S) { last.t = e.t; this.releaseIds.set(e.weaponId, last.id); continue; }
      this.lastRelease = { weapon: e.weapon, id: e.weaponId, t: e.t };
      this.releaseIds.set(e.weaponId, e.weaponId);
      const hdg = ((this.sc.me.heading * 180) / Math.PI + 360) % 360;
      const err = headingErrorDeg(hdg, this.sc.attackHdgDeg);
      const cleared = this.state === 'cleared' && err === 0;
      this.releases.set(e.weaponId, { t: e.t, cleared, headingErrDeg: err });
      if (this.state === 'cleared' && err > 0) this.violations.push({ t: e.t, why: 'outside-heading', weaponId: e.weaponId });
      if (this.state === 'aborted') this.violations.push({ t: e.t, why: 'after-abort', weaponId: e.weaponId });
      else if (this.state !== 'cleared') this.violations.push({ t: e.t, why: 'no-clearance', weaponId: e.weaponId });
      // Players report this call on a release without clearance (not verified wording).
      if (!cleared && !this.queue.some(q => q.call?.tone === 'warning')) this.jtac('Abort, abort, abort. You do not have permission to fire.', false, () => { if (this.state !== 'complete') this.state = 'aborted'; }, 'warning');
    }
  }

  private window(): string {
    const [a, b] = this.sc.attackHdgDeg, p = (d: number) => String(Math.round(d) % 360).padStart(3, '0');
    return `${p(a)} to ${p(b)}`;
  }

  private targetCentre(): XZ | null {
    let x = 0, z = 0, n = 0;
    for (const id of this.sc.targets) { const u = this.world.groundUnits.get(id); if (u?.alive) { x += u.pos.x; z += u.pos.z; n++; } }
    return n ? { x: x / n, z: z / n } : null;
  }

  /** Queue an action (no call) one gap after the previous call. */
  private later(then: () => void): void {
    const last = this.queue.at(-1)?.at ?? this.world.t;
    this.queue.push({ at: Math.max(last, this.world.t) + this.gap, then });
  }

  /** Queue a JTAC call after the previous one (trainer pace). */
  private jtac(text: string, verified: boolean, then?: () => void, tone?: JtacCall['tone']): void {
    const last = this.queue.at(-1)?.at ?? this.world.t;
    this.queue.push({ at: Math.max(last, this.world.t) + this.gap, call: { from: 'jtac', text, verified, ...(tone ? { tone } : {}) }, then });
  }

  private push(c: Omit<JtacCall, 't'>): void { this.emit({ ...c, t: this.world.t }); }

  private emit(c: JtacCall): void {
    this.calls.push(c);
    this.world.emit({ t: c.t, type: 'note', text: `${c.from === 'jtac' ? this.callsign : this.pilot}: ${c.text}` });
    for (const fn of this.listeners) fn(c);
  }
}
