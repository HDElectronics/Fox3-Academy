import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Just enough of an element tree for enlarge.ts: the test environment has no DOM. */
class El {
  children: El[] = []; parent: El | null = null; attrs: Record<string, string> = {}; title = '';
  constructor(readonly cls = '', readonly onclick?: () => void) {}
  append(...els: El[]) { for (const e of els) { e.remove(); e.parent = this; this.children.push(e); } }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); this.parent = null; }
  replaceWith(e: El) { const p = this.parent!, i = p.children.indexOf(this); e.remove(); p.children.splice(i, 1, e); e.parent = p; this.parent = null; }
  contains(e: El | null): boolean { return !!e && (e === this || this.children.some(c => c.contains(e))); }
  closest(): El | null { for (let e: El | null = this; e; e = e.parent) if (e.cls === 'ui-lab') return e; return null; }
  get isConnected(): boolean { return this.closest() !== null; }
  getBoundingClientRect() { return { width: 224, height: 260 }; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  focus() { (globalThis as unknown as { document: { activeElement: El } }).document.activeElement = this; }
}
vi.mock('./dom', () => ({ h: (_tag: string, a: { class?: string; onclick?: () => void }) => new El(a.class, a.onclick) }));
vi.mock('./keys', () => ({ releasePointerFocus: () => {} }));
import { enlargeButton } from './enlarge';

describe('enlarging a cockpit screen', () => {
  let lab: El, strip: El, radar: El, rwr: El, keys: ((e: object) => void)[];
  const button = (bezel: El, name: string) => { const b = enlargeButton(bezel as unknown as HTMLElement, () => name) as unknown as El; bezel.append(b); return b; };
  const escape = () => { const e = { key: 'Escape', preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() }; for (const k of [...keys]) k(e); return e; };
  beforeEach(() => {
    keys = [];
    vi.stubGlobal('document', { activeElement: null, querySelector: () => null });
    vi.stubGlobal('window', {
      addEventListener: (_t: string, fn: (e: object) => void) => { keys.push(fn); },
      removeEventListener: (_t: string, fn: (e: object) => void) => { keys = keys.filter(k => k !== fn); },
    });
    vi.stubGlobal('matchMedia', () => ({ addEventListener() {}, removeEventListener() {} }));
    lab = new El('ui-lab'); strip = new El('strip'); radar = new El('radar'); rwr = new El('rwr');
    lab.append(strip); strip.append(radar, rwr);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('moves the same element out, leaves its place, and Escape puts it back', () => {
    const b = button(radar, 'RADAR');
    b.onclick!();
    expect(radar.parent!.cls).toBe('ui-lab__large');
    expect(strip.children.map(c => c.cls)).toEqual(['ui-bezel ui-bezel--away', 'rwr']);
    expect(b.attrs['aria-label']).toBe('Make small: RADAR');
    const e = escape();
    expect(e.stopImmediatePropagation).toHaveBeenCalled();   // the page's own Escape stays out of it
    expect(strip.children).toEqual([radar, rwr]);
    expect(lab.children).toEqual([strip]);
    expect(b.attrs['aria-expanded']).toBe('false');
    expect(keys).toHaveLength(0);
  });

  it('shows one screen at a time', () => {
    const a = button(radar, 'RADAR'), b = button(rwr, 'RWR');
    a.onclick!(); b.onclick!();
    expect(strip.children[0]).toBe(radar);
    expect(rwr.parent!.cls).toBe('ui-lab__large');
    expect(a.attrs['aria-expanded']).toBe('false');
  });

  it('leaves Escape alone once the page is gone', () => {
    button(radar, 'RADAR').onclick!();
    vi.spyOn(radar, 'isConnected', 'get').mockReturnValue(false);
    expect(escape().preventDefault).not.toHaveBeenCalled();
    expect(keys).toHaveLength(0);
  });
});
