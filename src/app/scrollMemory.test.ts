import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScrollMemory } from './scrollMemory';

/** A window that clamps like a browser: it cannot scroll past the page's height. */
describe('scroll position per history entry', () => {
  let y = 0, max = 5000, state: unknown = null;
  let grow: () => void = () => {};
  const listeners = new Map<string, () => void>();
  const page = {} as HTMLElement;
  beforeEach(() => {
    y = 0; max = 5000; state = null; listeners.clear();
    vi.useFakeTimers();
    vi.stubGlobal('window', {
      get scrollY() { return y; },
      scrollTo: (_x: number, to: number) => { y = Math.min(to, max); },
      addEventListener: (type: string, fn: () => void) => listeners.set(type, fn),
      removeEventListener: (type: string) => listeners.delete(type),
    });
    vi.stubGlobal('history', { get state() { return state; }, replaceState: (s: unknown) => { state = s; } });
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn() });
    vi.stubGlobal('ResizeObserver', class { constructor(fn: () => void) { grow = fn; } observe() {} disconnect() { grow = () => {}; } });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  /** Learn, scrolled to 1600, then a link to another page. */
  function learnThenAway() {
    const scroll = new ScrollMemory();
    expect(scroll.enter()).toBe(0);
    const learn = state;
    y = 1600;
    scroll.leave();
    state = null; // a followed link makes a new entry
    expect(scroll.enter()).toBe(0);
    scroll.top();
    expect(y).toBe(0);
    return { scroll, learn };
  }

  it('returns to where the entry was left, and keeps other history state', () => {
    const { scroll, learn } = learnThenAway();
    expect(state).toEqual({ entry: 2 });
    state = { ...(learn as object), refScroll: 7 };
    scroll.restore(scroll.enter(), page);
    expect(y).toBe(1600);
    expect(state).toEqual({ entry: 1, refScroll: 7 });
  });

  it('waits for a page that is still growing', () => {
    const { scroll, learn } = learnThenAway();
    state = learn; max = 300;
    scroll.restore(scroll.enter(), page);
    expect(y).toBe(300);
    max = 5000; grow();
    expect(y).toBe(1600);
  });

  it('lets go as soon as the reader scrolls, and after three seconds', () => {
    const { scroll, learn } = learnThenAway();
    state = learn; max = 300;
    scroll.restore(scroll.enter(), page);
    listeners.get('wheel')!();
    max = 5000; grow();
    expect(y).toBe(300);
    max = 300; scroll.restore(1600, page);
    vi.advanceTimersByTime(3000);
    max = 5000; grow();
    expect(y).toBe(300);
  });
});
