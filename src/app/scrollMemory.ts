/**
 * Where each history entry was scrolled to. The browser's own restoration runs while the next page is still loading and
 * the document is short, so Back always landed at the top. Each entry gets an id in history.state; the position is
 * noted when the entry is left and put back once its page is built. Session storage carries it over a reload.
 */
const KEY = 'fox3academy:scroll';
const GIVE_UP_MS = 3000;

const hasWindow = () => typeof window !== 'undefined' && typeof window.scrollTo === 'function';

export class ScrollMemory {
  private at = new Map<number, number>();
  private entry: number | null = null;
  private cancel: () => void = () => {};

  constructor() {
    if (!hasWindow()) return;
    try { history.scrollRestoration = 'manual'; } catch { /* sandboxed: the page just opens at the top */ }
    try { this.at = new Map(JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as [number, number][]); } catch { /* start empty */ }
    window.addEventListener('pagehide', () => {
      this.leave();
      try { sessionStorage.setItem(KEY, JSON.stringify([...this.at].slice(-50))); } catch { /* storage blocked */ }
    });
  }

  /** Before the page changes: remember where the entry on screen is scrolled to. */
  leave() {
    if (hasWindow() && this.entry !== null) this.at.set(this.entry, window.scrollY);
  }

  /** The browser is on another entry (or the same one, remounted): its position, 0 for a new entry. */
  enter(): number {
    if (!hasWindow()) return 0;
    const state = (history.state && typeof history.state === 'object' ? history.state : {}) as Record<string, unknown>;
    if (typeof state.entry === 'number') { this.entry = state.entry; return this.at.get(state.entry) ?? 0; }
    this.entry = Math.max(0, ...this.at.keys(), this.entry ?? 0) + 1;
    try { history.replaceState({ ...state, entry: this.entry }, ''); } catch { /* sandboxed */ }
    return 0;
  }

  top() {
    this.cancel();
    if (hasWindow()) window.scrollTo(0, 0);
  }

  /** Scroll to y now, or as soon as the page is tall enough (parts of it may load late), unless the reader moves first. */
  restore(y: number, page: HTMLElement) {
    this.cancel();
    if (!hasWindow()) return;
    const go = () => { window.scrollTo(0, y); return Math.abs(window.scrollY - y) < 2; };
    if (go() || typeof ResizeObserver === 'undefined') return;
    const grown = new ResizeObserver(() => { if (go()) stop(); });
    const timer = setTimeout(() => stop(), GIVE_UP_MS);
    const moves = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
    const stop = () => {
      grown.disconnect(); clearTimeout(timer);
      for (const m of moves) window.removeEventListener(m, stop);
      this.cancel = () => {};
    };
    for (const m of moves) window.addEventListener(m, stop, { passive: true });
    grown.observe(page);
    this.cancel = stop;
  }
}
