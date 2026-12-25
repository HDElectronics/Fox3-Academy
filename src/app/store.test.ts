import { afterEach, describe, expect, it } from 'vitest';
import { AppStore } from './store';

const KEY = 'fox3academy:v1';
const LEGACY_KEY = 'fox3school:v1';

/** Minimal localStorage stand-in: the test environment is node, so there is no DOM. */
function fakeStorage(seed: Record<string, string> = {}) {
  const data = new Map(Object.entries(seed));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v); },
    removeItem: (k: string) => { data.delete(k); },
    has: (k: string) => data.has(k),
    read: (k: string) => JSON.parse(data.get(k) ?? 'null'),
  };
}

function install(seed: Record<string, string> = {}) {
  const store = fakeStorage(seed);
  (globalThis as { localStorage?: unknown }).localStorage = store;
  return store;
}

afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; });

describe('saved state across the Fox3 Academy rename', () => {
  const saved = JSON.stringify({ aircraft: 'f15c', units: 'imperial', unitsOverride: true, progress: { 'tws:f15c:done': true } });

  it('reads progress saved under the old key', () => {
    install({ [LEGACY_KEY]: saved });
    const app = new AppStore();
    expect(app.aircraft).toBe('f15c');
    expect(app.units).toBe('imperial');
    expect(app.getProgress('tws:f15c:done')).toBe(true);
  });

  it('moves that state to the new key on the next save', () => {
    const storage = install({ [LEGACY_KEY]: saved });
    new AppStore().setProgress('radar:f15c:done', true);
    expect(storage.has(LEGACY_KEY)).toBe(false);
    expect(storage.read(KEY).progress).toEqual({ 'tws:f15c:done': true, 'radar:f15c:done': true });
  });

  it('prefers the new key when both exist', () => {
    install({ [LEGACY_KEY]: saved, [KEY]: JSON.stringify({ aircraft: 'su27' }) });
    expect(new AppStore().aircraft).toBe('su27');
  });

  it('falls back to defaults when nothing is stored', () => {
    install();
    expect(new AppStore().aircraft).toBe('su27');
  });
});

describe('has the pilot picked a jet?', () => {
  it('not on a first visit; yes once one is picked, the default one included', () => {
    const storage = install();
    const app = new AppStore();
    expect(app.chosen).toBe(false);
    app.setUnits('imperial');
    expect(app.chosen).toBe(false);
    const events: string[] = [];
    app.subscribe((_, what) => events.push(what));
    app.setAircraft('su27');
    expect(app.chosen).toBe(true);
    expect(events).toEqual(['aircraft']);
    expect(storage.read(KEY).aircraft).toBe('su27');
    expect(new AppStore().chosen).toBe(true);
  });
  it('yes for anybody with saved progress or a saved jet', () => {
    install({ [KEY]: JSON.stringify({ progress: { 'tws:su27:done': true } }) });
    expect(new AppStore().chosen).toBe(true);
    install({ [LEGACY_KEY]: JSON.stringify({ aircraft: 'f15c' }) });
    expect(new AppStore().chosen).toBe(true);
  });
});

describe('two tabs on one storage', () => {
  it('keeps the lessons, jet and units each tab saved', () => {
    const storage = install();
    const lesson = new AppStore(), reference = new AppStore();
    lesson.setAircraft('fa18c');
    lesson.setProgress('harm:radars:fa18c', true);
    reference.setUnits('imperial');
    reference.setProgress('reference:su27:done', true);
    expect(storage.read(KEY)).toEqual({ aircraft: 'fa18c', fighter: 'fa18c', units: 'imperial', unitsOverride: true,
      progress: { 'harm:radars:fa18c': true, 'reference:su27:done': true } });
    expect(reference.getProgress('harm:radars:fa18c')).toBe(true);
  });

  it("shows another tab's finished lesson when the storage event arrives, and keeps its own jet", () => {
    install();
    const events = new EventTarget();
    const here = new AppStore(), other = new AppStore();
    here.watchTabs(events as unknown as Window);
    const seen: string[] = [];
    here.subscribe((_, what) => seen.push(what));
    other.setAircraft('f16c');
    other.setProgress('tws:f16c:done', true);
    events.dispatchEvent(Object.assign(new Event('storage'), { key: KEY }));
    expect(here.getProgress('tws:f16c:done')).toBe(true);
    expect(here.jet).toBe('su27');
    expect(seen).toEqual(['progress']);
  });
});

describe('storage that cannot be used', () => {
  it('keeps progress for the session and says it is not saving', () => {
    const storage = install();
    storage.setItem = () => { throw new Error('QuotaExceededError'); };
    const app = new AppStore();
    expect(app.saving).toBe(false);
    app.setProgress('tws:su27:done', true);
    expect(app.getProgress('tws:su27:done')).toBe(true);
    expect(app.saving).toBe(false);
  });

  it('ignores saved progress that is not a set of flags', () => {
    install({ [KEY]: JSON.stringify({ aircraft: 'f15c', progress: 'abc' }) });
    const app = new AppStore();
    app.setProgress('tws:f15c:done', true);
    expect(app.aircraft).toBe('f15c');
    expect(app.getProgress('tws:f15c:done')).toBe(true);
    expect(app.saving).toBe(true);
  });
});

describe('progress preview for screenshots', () => {
  it('shows fixture progress without reading or writing saved progress', () => {
    const storage = install({ [KEY]: JSON.stringify({ aircraft: 'f15c', progress: { 'tws:f15c:done': true } }) });
    const app = new AppStore();
    const events: string[] = [];
    app.subscribe((_, what) => events.push(what));
    app.previewProgress(key => (key === 'radar:f15c:done' ? true : undefined));
    expect(app.previewing).toBe(true);
    expect(events).toEqual(['progress']);
    expect(app.getProgress('radar:f15c:done')).toBe(true);
    expect(app.getProgress('tws:f15c:done')).toBeUndefined();
    app.setProgress('missiles:f15c:done', true);
    expect(app.getProgress('missiles:f15c:done')).toBe(true);
    expect(storage.read(KEY).progress).toEqual({ 'tws:f15c:done': true });
    app.setAircraft('su27');
    expect(storage.read(KEY).progress).toEqual({ 'tws:f15c:done': true });
  });
});
