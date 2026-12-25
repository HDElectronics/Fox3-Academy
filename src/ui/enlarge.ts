/**
 * Enlarge a cockpit screen: the bezel moves over the 3D view and the strip, as large as fits, and back with Escape or
 * the same button. It is the same element, so the display keeps drawing and its clicks keep working; it is no dialog, so the
 * page keys (radar cursor, lock, trigger) keep flying the lesson.
 */
import { h } from './dom';
import { releasePointerFocus } from './keys';

/** The one large screen per lab, so enlarging another puts the first one back. */
const open = new WeakMap<Element, () => void>();

/** The button for a bezel's head. `name` is the screen's label ('RADAR'), read out with the action. */
export function enlargeButton(bezel: HTMLElement, name: () => string): HTMLButtonElement {
  let close: (() => void) | null = null;
  const label = () => {
    const text = close ? 'Back to its place (Esc)' : 'Enlarge';
    btn.title = text;
    btn.setAttribute('aria-label', `${close ? 'Make small' : 'Enlarge'}: ${name()}`);
    btn.setAttribute('aria-expanded', String(!!close));
  };
  const show = (lab: HTMLElement) => {
    open.get(lab)?.();
    const r = bezel.getBoundingClientRect();
    const gap = h('button', { type: 'button', class: 'ui-bezel ui-bezel--away', style: { width: `${r.width}px`, height: `${r.height}px` }, onclick: () => close?.() }, 'Shown large · Esc');
    const layer = h('div', { class: 'ui-lab__large' });
    const refocus = document.activeElement === btn;
    bezel.replaceWith(gap);
    layer.append(bezel);
    lab.append(layer);
    // The page's own Escape (a radio menu, a drill) must not fire as well.
    const onKey = (e: KeyboardEvent) => {
      if (!bezel.isConnected) { window.removeEventListener('keydown', onKey, true); return; }
      if (e.key !== 'Escape' || document.querySelector('[aria-modal="true"]:not([hidden] *)')) return;
      e.preventDefault(); e.stopImmediatePropagation(); close?.();
    };
    const narrow = matchMedia('(max-width: 900px)');
    const onNarrow = () => close?.();
    close = () => {
      const focused = bezel.contains(document.activeElement);
      close = null;
      open.delete(lab);
      window.removeEventListener('keydown', onKey, true);
      narrow.removeEventListener('change', onNarrow);
      gap.replaceWith(bezel);
      layer.remove();
      label();
      if (focused) btn.focus({ preventScroll: true });
    };
    open.set(lab, close);
    window.addEventListener('keydown', onKey, true);
    narrow.addEventListener('change', onNarrow);
    if (refocus) btn.focus({ preventScroll: true });
  };
  const btn = h('button', {
    type: 'button', class: 'ui-bezel__grow', onclick: () => {
      const lab = bezel.closest<HTMLElement>('.ui-lab');
      releasePointerFocus(btn);
      if (close) close(); else if (lab) show(lab);
      label();
    },
  }, h('span', { class: 'ui-bezel__grow-mark', 'aria-hidden': 'true' }));
  label();
  return btn;
}
