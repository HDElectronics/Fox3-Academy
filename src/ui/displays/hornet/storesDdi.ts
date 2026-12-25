/**
 * [OWNER: displays] HornetStoresDdi: the F/A-18C stores page of the bomb lessons (JDAM and laser-guided bombs), drawn from
 * a plain view so each lesson keeps its own logic. ED F/A-18C guide fig. 173 (82LG, p322) and pp. 331-334 (J-82). One
 * loaded station; the wing outline and the spacing are the trainer's layout, the same as on the HARM stores page.
 */
import type { Theme } from '../../theme';
import { MfcdPage } from '../a10c/mfcd';
import { drawHornetLegend, drawHornetOsbTicks, type LegendOpts, type Osb } from './ddi';

export interface HornetStoresView {
  legends: ({ pb: Osb; text: string } & LegendOpts)[];
  masterArm: boolean;
  /** The bomb on station 3, or null once released; `code` is the laser code under it, `status` its readiness. */
  store: null | { label: string; boxed: boolean; code?: string; status?: string };
  /** Free text, centre at (x, y) in % of the page. */
  notes: { text: string; x: number; y: number }[];
}

export class HornetStoresDdi extends MfcdPage<HornetStoresView> {
  protected paint(s: number, th: Theme): void {
    const g = this.g, u = g.u, v = this.view;
    drawHornetOsbTicks(g, th, s);
    if (!v) return;
    for (const { pb, text, ...o } of v.legends) drawHornetLegend(g, th, s, pb, text, o);
    g.ink(th.symDim, 0.5, 0.4, 1);
    g.segs([50 * u, 30 * u, 50 * u, 70 * u, 47 * u, 46 * u, 12 * u, 52 * u, 53 * u, 46 * u, 88 * u, 52 * u,
      47 * u, 52 * u, 14 * u, 54 * u, 53 * u, 52 * u, 86 * u, 54 * u, 43 * u, 66 * u, 57 * u, 66 * u]);
    const text = (label: string, x: number, y: number, size = 3.2) => {
      g.ink(th.sym, 1, 0.3, 1);
      g.font(size, 700, 8);
      g.text(label, x * u, y * u, 'center', 'middle');
    };
    text(v.masterArm ? 'ARM' : 'SAFE', 50, 24, 5);
    text('3', 36, 60);
    if (v.store) {
      const { label, boxed, code, status } = v.store;
      text(label, 36, 65);
      if (boxed) g.rect(30 * u, 62.5 * u, 12 * u, 5 * u);
      if (code ?? status) text((code ?? status)!, 36, 72);
    }
    for (const n of v.notes) text(n.text, n.x, n.y, 3);
  }
}
