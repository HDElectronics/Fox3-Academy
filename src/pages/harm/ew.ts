/**
 * [OWNER: page-harm displays] EwPage: the Hornet EW page (ALR-67 azimuth display, S1 fig. 231, p409-410) drawn from an
 * EwView, and the three RWR lamps (AI, CW, SAM). Rings, ticks, own-ship symbol and pushbuttons (ASPJ 6, ALR-67 7, ALE-47
 * 8, ARM 9, HUD 14, MODE 19, STEP 20) are those of fig. 231. Codes that would overlap are spread along their ring like
 * the ALR-67 scope of the other lessons (spreadOnRings).
 *
 * A radar that locked you sits on the outermost ring, the ALR-67's critical band, and searching ones inside it: the same
 * order as the ALR-67 scope (scopeRadius; ED and Heatblur, docs/research/hornet-viper.md). Simplified to those two rings.
 * Lamp colours are not verified.
 */
import { MfcdPage } from '../../ui/displays/a10c/mfcd';
import { lamp } from '../../ui/panels';
import { h } from '../../ui/dom';
import type { Theme } from '../../ui/theme';
import { decorate, drawHornetLegend, drawHornetOsbTicks, hornetOsbAnchor, lineText } from '../../ui/displays/hornet/ddi';
import { spreadOnRings } from '../../ui/displays/geometry';
import { drawOsbHint, pickOsb } from './ddi';
import type { EwView, Osb } from './types';

/** Radii in % of the page side: where searching and locked emitters sit, and the three drawn circles (S1 fig. 231). */
export const EW_RING_R: Readonly<[number, number]> = [16, 31];
const EW_CIRCLES = [36, 20.5, 6.4] as const;

/** Page position (in % of the side) of an emitter at bearing `azDeg` on ring `ring`: 0° at the top, clockwise. */
export function ewPoint(azDeg: number, ring: 0 | 1): { x: number; y: number } {
  const a = (azDeg * Math.PI) / 180, r = EW_RING_R[ring];
  return { x: 50 + Math.sin(a) * r, y: 52 - Math.cos(a) * r };
}

/** Top-row legends: name over state (trainer layout). */
const TOP: { osb: Osb; name: string; state: string }[] = [
  { osb: 6, name: 'ASPJ', state: 'OFF' },
  { osb: 7, name: 'ALR-67', state: 'RCV' },
  { osb: 8, name: 'ALE-47', state: 'MAN 1' },
  { osb: 9, name: 'ARM', state: '' },
];

export class EwPage extends MfcdPage<EwView> {
  private onOsb: ((n: Osb) => void) | null;
  private onClick = (e: Event): void => {
    if (!this.onOsb) return;
    const me = e as MouseEvent;
    const { x, y, s } = this.toPage(me.clientX, me.clientY);
    const n = pickOsb(x, y, s);
    if (n != null) this.onOsb(n);
  };

  constructor(canvas: HTMLCanvasElement, onOsb?: (n: Osb) => void) {
    super(canvas);
    this.onOsb = onOsb ?? null;
    if (onOsb) canvas.addEventListener('click', this.onClick);
  }

  override dispose(): void {
    if (this.onOsb) this.canvas.removeEventListener('click', this.onClick);
    this.onOsb = null;
    super.dispose();
  }

  protected paint(s: number, th: Theme): void {
    const g = this.g, u = g.u, v = this.view;
    drawHornetOsbTicks(g, th, s);

    // Top row: name over state.
    for (const t of TOP) {
      const a = hornetOsbAnchor(t.osb, s);
      g.font(2.6, 700, 7);
      g.ink(th.sym, 1, 0.3, 1);
      g.text(t.name, a.x, a.y, 'center', 'middle');
      if (t.state) g.text(t.state, a.x, a.y + 3.4 * u, 'center', 'middle');
    }
    drawHornetLegend(g, th, s, 20, 'STEP', { size: 3 });
    drawHornetLegend(g, th, s, 19, 'MODE', { size: 3 });
    drawHornetLegend(g, th, s, 14, 'HUD', { boxed: !!v?.hudOn });

    // Azimuth display (fig. 231): three circles, a tick every 30° outside the outer one, own ship in the middle.
    const cx = 50 * u, cy = 52 * u, R0 = EW_CIRCLES[0] * u;
    g.ink(th.sym, 0.5, 0.24, 0.75);
    for (const r of EW_CIRCLES) g.circle(cx, cy, r * u);
    const tk: number[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      tk.push(cx + Math.sin(a) * (R0 + 0.8 * u), cy - Math.cos(a) * (R0 + 0.8 * u), cx + Math.sin(a) * (R0 + 2.6 * u), cy - Math.cos(a) * (R0 + 2.6 * u));
    }
    g.segs(tk);
    g.ink(th.sym, 1, 0.3, 1);
    g.segs([cx, cy - 4 * u, cx, cy + 3.6 * u, cx - 3.4 * u, cy - 1 * u, cx + 3.4 * u, cy - 1 * u, cx - 1.2 * u, cy + 2.8 * u, cx + 1.2 * u, cy + 2.8 * u]);

    if (!v) return;
    // The cued (boxed) emitter keeps its place; one on the same bearing slides along the ring beside it.
    const order = [...v.emitters].sort((a, b) => Number(b.boxed) - Number(a.boxed) || Number(b.lockedYou) - Number(a.lockedYou));
    g.font(3.4, 700, 8);
    const gap = Math.max(...order.map(e => g.measure(e.label)), 0) + 1.2 * u;
    const at = spreadOnRings(order.map(e => ({ bearing: (e.azDeg * Math.PI) / 180, radius: EW_RING_R[e.ring] * u })), gap);
    for (const [i, e] of order.entries()) {
      const p = { x: cx + at[i].x, y: cy + at[i].y };
      g.font(3.4, 700, 8);
      g.ink(th.sym, 1, 0.3, 1);
      const b = lineText(g, e.label, p.x, p.y, 'center');
      if (e.lockedYou) {
        const ly = b.y0 - 0.6 * u;
        g.line(b.x0, ly, b.x1, ly);
        b.y0 = ly;
      }
      if (e.boxed) decorate(g, b, true, false);
    }
    if (v.hintOsb != null) drawOsbHint(g, th, s, v.hintOsb);
  }
}

/**
 * The ALR-67 threat lamps AI, CW and SAM as DOM annunciators (ui lamp). Lamp colours are the trainer's choice
 * (not verified).
 */
export function createRwrLamps(): { el: HTMLElement; set(l: EwView['lamps']): void } {
  const ai = lamp({ label: 'AI', tone: 'warning', title: 'AI: a radar has locked you' });
  const cw = lamp({ label: 'CW', tone: 'warning', title: 'CW: a missile is being guided at you' });
  const sam = lamp({ label: 'SAM', tone: 'caution', title: 'SAM threat lamp' });
  const el = h('div', { class: 'harm-lamps', role: 'group', 'aria-label': 'RWR lamps' }, ai.el, cw.el, sam.el);
  return {
    el,
    set(l) { ai.set(l.ai); cw.set(l.cw); sam.set(l.sam); },
  };
}
