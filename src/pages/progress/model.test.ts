import { afterEach, describe, expect, it, vi } from 'vitest';
import { AIRCRAFT_ORDER, FIGHTER_ORDER } from '../../data/aircraft';
import { FLIGHT_OPS } from '../../data/flightOps';
import { AppStore } from '../../app/store';
import { SINGLE_FLAG_ROUTES, progressKeys, type ProgressReader } from '../../app/learningProgress';
import { lessonSteps, routeOf } from '../../app/lessonPath';
import { routeFor } from '../../app/routes';
import { jetAllowed } from '../../app/roleGate';
import { progressKey as flightKey } from '../flight-ops/logic';
import { aarProgressKey } from '../flight-ops/aarLesson';
import { LESSON_ORDER, progressKey as strikeKey } from '../strike/lessons';
import { SORTIE_PROGRESS } from '../strike/sortie';
import { CAS_LESSON_ORDER } from '../cas/lessons';
import { continuePath, fleetProgress, goalName, jetProgress, pathProgress, progressHref, progressTotals, previewProgress } from './model';

const read = (values: Record<string, number | boolean | string> = {}): ProgressReader => key => values[key];
afterEach(() => vi.unstubAllGlobals());

describe('fleet progress', () => {
  it('counts JDAM lessons only for the Hornet', () => {
    const goals = jetProgress('fa18c', read({ 'jdam:delivery:fa18c': true })).goals.filter(g => g.id.startsWith('jdam-'));
    expect(goals).toHaveLength(3); expect(goals.filter(g=>g.done).map(g=>g.id)).toEqual(['jdam-delivery']);
    expect(jetProgress('f16c', read()).goals.some(g=>g.id.startsWith('jdam-'))).toBe(false);
  });
  it('counts the seven Hornet ATFLIR exercises independently', () => {
    const goals = jetProgress('fa18c', read({ 'atflir:track:fa18c': true })).goals.filter(g => g.id.startsWith('atflir-'));
    expect(goals).toHaveLength(7);
    expect(goals.filter(g => g.done).map(g => g.id)).toEqual(['atflir-track']);
    expect(goals[0]!.href).toBe('#/atflir?lesson=control&ac=fa18c');
    expect(jetProgress('f16c', read()).goals.some(g => g.id.startsWith('atflir-'))).toBe(false);
  });
  it('keeps screenshot fixtures separate from real saved progress', () => {
    expect(previewProgress(null)).toBeNull();
    expect(previewProgress('unknown')).toBeNull();
    expect(progressTotals(fleetProgress(previewProgress('empty')!)).completed).toBe(0);
    const complete = progressTotals(fleetProgress(previewProgress('complete')!));
    expect(complete.completed).toBe(complete.total);
    expect(complete.finished).toBe(AIRCRAFT_ORDER.length);
    const mixed = progressTotals(fleetProgress(previewProgress('mixed')!));
    expect(mixed.completed).toBeGreaterThan(0);
    expect(mixed.completed).toBeLessThan(mixed.total);
  });

  it('shows every jet once, excludes reference visits, and starts with zero completions', () => {
    const jets = fleetProgress(read({ 'reference:su27:done': true, 'sortie:su27:setup': '{}' }));
    expect(jets.map(j => j.id)).toEqual(AIRCRAFT_ORDER);
    expect(progressTotals(jets)).toMatchObject({ completed: 0, started: 0, finished: 0 });
    expect(jets.every(j => j.total > 0 && j.next !== null)).toBe(true);
    expect(jets.flatMap(j => j.goals).some(g => g.id === 'reference')).toBe(false);
  });

  it('counts the same legacy completion flags as Learn without double counting', () => {
    const jet = jetProgress('f15c', read({ 'radar:f15c:done': true, 'radar-lab:f15c:done': true,
      'missile-lab:f15c:done': true, 'rwr-trainer:f15c:done': 'true', 'tws:f15c:done': 'false' }));
    expect(jet.completed).toBe(3);
    expect(jet.next?.id).toBe('tws');
    expect(jet.goals.find(g => g.id === 'tws')?.done).toBe(false);
  });

  it('only includes supported carrier and refuelling lessons for every fighter', () => {
    for (const id of FIGHTER_ORDER) {
      const jet = jetProgress(id, read());
      expect(jet.goals.some(g => g.id === 'flight-carrier')).toBe(!!FLIGHT_OPS[id].carrier);
      expect(jet.goals.some(g => g.id === 'flight-launch')).toBe(!!FLIGHT_OPS[id].launch);
      expect(jet.goals.some(g => g.id === 'flight-aar')).toBe(!!FLIGHT_OPS[id].aar);
      expect(jet.goals.some(g => g.id === 'flight-takeoff')).toBe(true);
    }
  });

  it('reads exact flight-ops keys, without combining carrier passes with runway passes', () => {
    const id = 'su33';
    const values = { [flightKey(id, 'carrier')]: true, [flightKey(id, 'launch')]: true,
      [flightKey(id, 'takeoff')]: true, [aarProgressKey(id)]: true };
    const jet = jetProgress(id, read(values));
    expect(jet.completed).toBe(4);
    expect(jet.goals.find(g => g.id === 'flight-done')?.done).toBe(false);
    expect(jet.goals.find(g => g.id === 'flight-launch')?.href).toContain('start=skiJump');
  });

  it('gives the Su-25T its eight strike lessons, then the CAS lessons, and counts its distinct sortie key', () => {
    expect(strikeKey('sortie')).toBe(SORTIE_PROGRESS);
    const jet = jetProgress('su25t', read({ [SORTIE_PROGRESS]: true, 'sortie:su25t:done': true, 'tws:su25t:done': true, 'cas:talk-on:su25t': true }));
    expect(jet.goals.map(g => g.id)).toEqual([...LESSON_ORDER, ...CAS_LESSON_ORDER.map(l => `cas-${l}`)]);
    expect(jet.completed).toBe(2);
    expect(jet.total).toBe(8 + CAS_LESSON_ORDER.length);
    expect(jet.goals.slice(0, 8).every(g => g.href.startsWith('#/strike?'))).toBe(true);
    expect(jet.goals.slice(8).every(g => g.href.startsWith('#/cas?'))).toBe(true);
  });

  it('links select the matching aircraft and resolve to a supported lesson route', () => {
    for (const jet of fleetProgress(read())) {
      expect(new Set(jet.goals.map(g => g.id)).size).toBe(jet.total);
      for (const goal of jet.goals) {
        const [path, query] = goal.href.slice(2).split('?');
        expect(new URLSearchParams(query).get('ac')).toBe(jet.id);
        expect(routeFor(path!).path).toBe(path);
        expect(jetAllowed(routeFor(path!), jet.id)).toBe(true);
      }
    }
    expect(progressHref('radar?ex=low', 'jf17')).toBe('#/radar?ex=low&ac=jf17');
  });

  it('does not invent a completion from a score and labels RWR and sortie scores in their own units', () => {
    const jet = jetProgress('jf17', read({ 'rwr:jf17:best': 14, 'sortie:jf17:best': 78 }));
    expect(jet.completed).toBe(0);
    expect(jet.scores).toEqual([{ label: 'Best RWR run', short: 'RWR', value: '14 correct' }, { label: 'Best winning sortie', short: 'Sortie', value: '78/100' }]);
    expect(jetProgress('f15c', read({ 'sortie:f15c:best': Infinity, 'rwr:f15c:best': -1 })).scores).toEqual([]);
  });

  it('names goals without their page, unique within the page', () => {
    expect(goalName({ label: 'HARM: TOO: pick one radar out of two' })).toBe('TOO');
    expect(goalName({ label: 'HARM: SP shot on an SA-6' })).toBe('SP shot');
    expect(goalName({ label: 'Carrier landing' })).toBe('Carrier landing');
    for (const jet of fleetProgress(read())) for (const step of pathProgress(jet.id, read()).steps) {
      const names = step.goals.map(goalName);
      expect(new Set(names).size, `${jet.id} ${step.link.label}`).toBe(names.length);
    }
  });

  it('reads persisted progress without writing, changing aircraft, or completing another jet', () => {
    const setItem = vi.fn(), removeItem = vi.fn();
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ aircraft: 'su25t', fighter: 'f15c',
      progress: { 'tws:f15c:done': true, [strikeKey('shkval')]: true } }), setItem, removeItem });
    const app = new AppStore();
    const jets = fleetProgress(k => app.getProgress(k));
    expect(jets.find(j => j.id === 'f15c')?.completed).toBe(1);
    expect(jets.find(j => j.id === 'su25t')?.completed).toBe(1);
    expect(jets.find(j => j.id === 'su27')?.completed).toBe(0);
    expect(app.jet).toBe('su25t');
    expect(app.aircraft).toBe('f15c');
    expect(setItem).not.toHaveBeenCalled();
    expect(removeItem).not.toHaveBeenCalled();
  });

  it('finishes a jet only when every supported goal is complete, then offers no next goal', () => {
    const id = 'f14b';
    const values: Record<string, boolean> = {};
    for (const route of SINGLE_FLAG_ROUTES) values[progressKeys(route, id)[0]!] = true;
    for (const kind of ['pattern', 'takeoff', 'carrier', 'launch'] as const) values[flightKey(id, kind)] = true;
    values[aarProgressKey(id)] = true;
    const jet = jetProgress(id, read(values));
    expect(jet.completed).toBe(jet.total);
    expect(jet.next).toBeNull();
    expect(progressTotals([jet])).toMatchObject({ finished: 1, started: 1 });
  });
});

describe('path progress: one model for the Learn bar, the Learn home and Progress', () => {
  it('has one step per lesson-path entry, each with the goals of its page', () => {
    for (const id of AIRCRAFT_ORDER) {
      const p = pathProgress(id, read());
      expect(p.steps.map(s => s.link)).toEqual(lessonSteps(id));
      for (const s of p.steps) {
        expect(s.total, `${id} ${s.link.path}`).toBeGreaterThan(0);
        for (const g of s.goals) expect(routeOf(g.path), `${id} ${g.id}`).toBe(routeOf(s.link.path));
      }
    }
  });
  it('counts the same goals as the progress page, in path order with the BVR sortie last', () => {
    for (const id of AIRCRAFT_ORDER) {
      const fromPath = pathProgress(id, read()).steps.flatMap(s => s.goals.map(g => g.id));
      const all = jetProgress(id, read()).goals.map(g => g.id);
      expect(all, id).toEqual((FIGHTER_ORDER as readonly string[]).includes(id) ? [...fromPath, 'sortie'] : fromPath);
    }
  });
  it('names a one-lesson page the way the Learn bar and the home name it', () => {
    for (const s of pathProgress('f15c', read()).steps.filter(x => x.total === 1)) expect(s.goals[0]!.label).toBe(s.link.label);
    expect(jetProgress('su27', read({ 'radar:su27:done': true, 'tws:su27:done': true, 'missiles:su27:done': true })).next?.label).toBe('Defense');
  });
  it('completes a step only when every goal on its page is done', () => {
    const hornet = pathProgress('fa18c', read({ 'flight-ops:fa18c:done': true }));
    const pattern = hornet.steps.find(s => s.link.path === 'flight-ops')!;
    expect(pattern.done).toBe(1);
    expect(pattern.complete).toBe(false);
    expect(pattern.next?.id).toBe('flight-takeoff');
    const tws = pathProgress('f15c', read({ 'tws:f15c:done': true })).steps[1]!;
    expect(tws.complete).toBe(true);
  });
  it('continues with the first step left, opening the first lesson left on that page', () => {
    const fresh = pathProgress('su25t', read());
    expect(fresh.status.next.index).toBe(0);
    expect(continuePath(fresh)).toBe('strike?lesson=shkval');
    const strikeDone = (key: string) => (key.startsWith('strike:') ? true : undefined);
    const cas = pathProgress('su25t', strikeDone);
    expect(cas.status).toMatchObject({ doneCount: 1, total: 2 });
    expect(continuePath(cas)).toBe('cas?lesson=nine-line');
    expect(continuePath(pathProgress('f15c', read({ 'radar:f15c:done': true })))).toBe('tws');
  });
  it('hands a finished path to Fly and reads each jet\'s own sortie', () => {
    const values: Record<string, boolean> = {};
    for (const route of SINGLE_FLAG_ROUTES) values[`${route}:jf17:done`] = true;
    for (const key of ['done', 'takeoff', 'carrier', 'launch', 'aar']) values[`flight-ops:jf17:${key}`] = true;
    const jf17 = pathProgress('jf17', read(values));
    expect(jf17.status.complete).toBe(true);
    expect(continuePath(jf17)).toBe('sortie');
    expect(jf17.fly.done).toBe(true);
    expect(pathProgress('su25t', read({ [strikeKey('sortie')]: true })).fly.done).toBe(true);
    expect(pathProgress('a10c', read({ 'cas:sortie:a10c': true })).fly).toMatchObject({ path: 'cas?lesson=sortie', done: true });
  });
});
