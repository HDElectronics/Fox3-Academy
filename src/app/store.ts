/**
 * Global app state: selected jet, units, and per-viewer progress (localStorage, best effort).
 * `jet` is the picker selection (any role). `aircraft` is the fighter BVR pages fly: the jet when it is a
 * fighter, otherwise the last fighter picked. Routes that do not accept the jet's role show a gate panel.
 * Several tabs may be open: every save merges its one change into what is stored, and a 'storage' event brings the
 * lessons finished in another tab here.
 */
import type { AircraftId, FighterId, JetSpec } from '../data/types';
import { AIRCRAFT, isFighter } from '../data/aircraft';
import type { Units } from './format';

type Listener = (s: AppStore, what: 'aircraft' | 'units' | 'progress') => void;
const KEY = 'fox3academy:v1';
const LEGACY_KEY = 'fox3school:v1'; // pre-rename key: read as a fallback, dropped on the next save

type Progress = Record<string, number | boolean | string>;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function load(): Record<string, unknown> {
  try {
    const d: unknown = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY) ?? '{}');
    return isRecord(d) ? d : {};
  } catch { return {}; }
}
const progressOf = (d: Record<string, unknown>): Progress => (isRecord(d.progress) ? d.progress as Progress : {});
/** False when the browser refused (storage blocked or full). */
function save(data: Record<string, unknown>): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(data)); localStorage.removeItem(LEGACY_KEY); return true; } catch { return false; }
}
/** Can this browser save at all? */
function probe(): boolean {
  try { localStorage.setItem(KEY + ':probe', '1'); localStorage.removeItem(KEY + ':probe'); return true; } catch { return false; }
}

export class AppStore {
  jet: AircraftId;
  aircraft: FighterId;
  units: Units;
  private saved: boolean | null = null;
  private picked: boolean;
  private progress: Progress;
  private unitsOverride: boolean;
  private listeners = new Set<Listener>();
  private preview: { read: (key: string) => number | boolean | string | undefined; writes: Record<string, number | boolean | string> } | null = null;

  constructor() {
    const d = load();
    const known = (v: unknown): v is AircraftId => typeof v === 'string' && Object.hasOwn(AIRCRAFT, v);
    this.picked = known(d.aircraft);
    this.jet = known(d.aircraft) ? d.aircraft : 'su27';
    this.aircraft = isFighter(this.jet) ? this.jet : known(d.fighter) && isFighter(d.fighter) ? d.fighter : 'su27';
    this.unitsOverride = d.unitsOverride === true;
    this.units = this.unitsOverride && (d.units === 'metric' || d.units === 'imperial') ? d.units : AIRCRAFT[this.jet].units;
    this.progress = progressOf(d);
  }
  /** False when this browser refuses to save: Learn and the Flight log say so, before a lesson is lost. */
  get saving(): boolean { return this.saved ??= probe(); }

  /** Another tab saved: take over its finished lessons. The jet and units here stay, a lesson may be running. */
  watchTabs(win: Pick<Window, 'addEventListener'> = window) {
    win.addEventListener('storage', e => {
      if (e.key !== KEY) return;
      this.progress = { ...this.progress, ...progressOf(load()) };
      this.fire('progress');
    });
  }

  /** The fighter spec BVR pages use. */
  get spec() { return AIRCRAFT[this.aircraft]; }
  /** The selected jet's spec, any role. */
  get jetSpec(): JetSpec { return AIRCRAFT[this.jet]; }

  /** False only for someone who never picked a jet and has nothing saved: Learn then opens on the jet picker. */
  get chosen(): boolean { return this.picked || this.preview !== null || Object.keys(this.progress).length > 0; }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  setAircraft(id: AircraftId) {
    if ((id === this.jet && this.picked) || !Object.hasOwn(AIRCRAFT, id)) return;
    this.picked = true;
    this.jet = id;
    if (isFighter(id)) this.aircraft = id;
    if (!this.unitsOverride) this.units = AIRCRAFT[id].units;
    this.persist({ aircraft: this.jet, fighter: this.aircraft }); this.fire('aircraft');
  }

  setUnits(u: Units) {
    if (u === this.units) return;
    this.units = u; this.unitsOverride = true;
    this.persist({ units: u, unitsOverride: true }); this.fire('units');
  }

  /** Progress flags, e.g. getProgress('tws:f15c:done'). */
  getProgress(key: string): number | boolean | string | undefined {
    if (this.preview) return Object.hasOwn(this.preview.writes, key) ? this.preview.writes[key] : this.preview.read(key);
    return this.progress[key];
  }
  setProgress(key: string, value: number | boolean | string) {
    if (this.preview) { this.preview.writes[key] = value; this.fire('progress'); return; }
    this.progress = { ...this.progress, ...progressOf(load()), [key]: value };
    this.persist({ progress: this.progress }); this.fire('progress');
  }
  /**
   * Show fixture progress instead of the saved flags, for screenshots (dev-only `?progress=`, progressFixture.ts).
   * Reads come from `read`; writes stay in memory for the session and saved progress is never touched.
   */
  previewProgress(read: (key: string) => number | boolean | string | undefined) {
    this.preview = { read, writes: {} };
    this.fire('progress');
  }
  /** True while fixture progress is shown. */
  get previewing(): boolean { return this.preview !== null; }

  /** Write only what changed onto what is saved now, so two open tabs never undo each other. */
  private persist(patch: Record<string, unknown>) {
    this.saved = save({ ...load(), ...patch });
  }
  private fire(what: 'aircraft' | 'units' | 'progress') { for (const fn of this.listeners) fn(this, what); }
}
