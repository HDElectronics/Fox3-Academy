/**
 * Hash router: '#/tws?x=1'. Remounts the current page when the aircraft or the units change; a route with
 * `liveUnits` re-renders the units itself and keeps its state (a flight in progress) across a units change.
 * A query change on the same route goes to the page's optional `update(params)` first (lesson pickers, Back):
 * true keeps the page, false remounts.
 * Scroll and focus follow the page: a new history entry opens at the top, Back and Forward return to where that entry
 * was left (scrollMemory.ts), and keyboard focus that went away with the old page lands on the new page's title.
 */
import { routeFor, type RouteDef } from './routes';
import { AIRCRAFT } from '../data/aircraft';
import type { AircraftId } from '../data/types';
import { queryIdentity } from './navigation';
import { jetAllowed, roleGatePanel } from './roleGate';
import type { NavigateOptions, Page, PageFactory } from './page';
import { ScrollMemory } from './scrollMemory';
import type { AppStore } from './store';
import { lessonSound } from '../ui/sound/controls';
import { LESSON_LINKS, routeOf } from './lessonPath';
import { h } from '../ui/dom';

export class Router {
  private current: { route: RouteDef; query: string; page: Page } | null = null;
  private stopSound?: () => void;
  private token = 0;
  private scroll = new ScrollMemory();
  /** The route on screen, a gate or an error panel included. */
  private shown: RouteDef | null = null;
  onChange: (route: RouteDef, params: URLSearchParams) => void = () => {};

  constructor(private outlet: HTMLElement, private app: AppStore) {
    window.addEventListener('hashchange', () => this.resolve());
    app.subscribe((_, what) => {
      if (what === 'aircraft' || (what === 'units' && !this.current?.route.liveUnits)) this.resolve(true);
    });
  }

  /** New graphics level chosen: pictures and models load with the page, so mount it again, except in Flight Ops. */
  graphicsChanged(): void { if (this.current?.route.path !== 'flight-ops') void this.resolve(true); }

  navigate(path: string, opts: NavigateOptions = {}) {
    const target = '#/' + path.replace(/^#?\/?/, '');
    if (opts.replace) {
      // No hashchange fires for replaceState: resolve now, so the page (update) and the chrome follow the URL.
      if (location.hash !== target) history.replaceState(history.state, '', target);
      void this.resolve();
      return;
    }
    if (location.hash === target) this.resolve(true); else location.hash = target;
  }

  async resolve(force = false) {
    if (this.current) this.scroll.leave();
    const raw = location.hash.replace(/^#\/?/, '');
    const [path, query = ''] = raw.split('?');
    const route = routeFor(path ?? '');
    const params = new URLSearchParams(query);
    // A deep link may select a jet once. Remove it before store notifications remount the page.
    const aircraft = params.get('ac');
    if (aircraft !== null) {
      params.delete('ac');
      const qs = params.toString();
      history.replaceState(history.state, '', '#/' + path + (qs ? '?' + qs : ''));
      if (Object.hasOwn(AIRCRAFT, aircraft) && (aircraft !== this.app.jet || !this.app.chosen)) {
        this.app.setAircraft(aircraft as AircraftId);
        return;
      }
    }
    const queryKey = queryIdentity(params);
    const back = this.scroll.enter();
    if (!force && this.current?.route === route && this.current.query === queryKey) return;
    // Same route, new query (a lesson picker link, Back): the page may apply it in place instead of a remount.
    const here = this.current;
    if (!force && here?.route === route && here.page.update) {
      let applied = false;
      try { applied = here.page.update(params) === true; } catch (e) { console.error(e); }
      if (applied) {
        here.query = queryKey;
        this.onChange(route, params);
        return;
      }
    }
    const token = ++this.token;
    // Focus that leaves with the page (a followed card, a jet picked on the page) has to land somewhere.
    const refocus = (this.shown !== null && this.shown !== route) || (typeof document !== 'undefined' && this.outlet.contains(document.activeElement));
    this.shown = route;
    if (this.current) {
      try { this.current.page.unmount(); } catch (e) { console.error(e); }
      this.stopSound?.(); this.stopSound = undefined;
      this.current = null;
    }
    // The selected jet's role does not fit this route (the Su-25T on a BVR page): offer the jets that do.
    if (!jetAllowed(route, this.app.jet)) {
      this.outlet.dataset.page = route.path;
      this.outlet.replaceChildren(roleGatePanel(route, this.app));
      this.onChange(route, params);
      this.scroll.top();
      return;
    }
    this.outlet.replaceChildren(h('div', { class: 'page-loading', role: 'status' }, 'Loading ' + route.label + '…'));
    this.onChange(route, params);
    let mod: { default: PageFactory };
    try {
      mod = await route.load();
    } catch (e) {
      // Usually a network failure or a stale chunk after a redeploy (code-split build only).
      console.error(e);
      if (token === this.token) this.showError(route, 'Could not load ' + route.label + '. Check the connection and retry.');
      return;
    }
    if (token !== this.token) return;
    try {
      const page = mod.default();
      this.outlet.replaceChildren();
      this.outlet.dataset.page = route.path;
      this.current = { route, query: queryKey, page };
      this.scroll.top();
      if (route.path === 'sortie' || LESSON_LINKS.some(link => routeOf(link.path) === route.path)) this.stopSound = lessonSound(this.outlet);
      const mounted = page.mount({ root: this.outlet, app: this.app, params, navigate: (p, o) => this.navigate(p, o) });
      if (back) this.scroll.restore(back, this.outlet);
      if (refocus) focusTitle(this.outlet);
      await mounted;
    } catch (e) {
      console.error(e);
      if (token === this.token) this.showError(route, route.label + ' failed to start: ' + String(e));
    }
  }

  private showError(route: RouteDef, message: string) {
    this.outlet.dataset.page = route.path;
    const text = h('p', null, message);
    const retry = h('button', { type: 'button', class: 'ui-btn ui-btn--primary', onclick: async () => {
      retry.disabled = true;
      if (!(await reloadApp())) text.textContent = 'Still no connection. ' + message;
      retry.disabled = false;
    } }, 'Retry');
    this.outlet.replaceChildren(h('div', { class: 'page-error', role: 'alert' }, text, h('div', { class: 'page-error__actions' }, retry)));
  }
}

/**
 * A page file that failed once stays failed until the document reloads (Chromium does not ask for it again), so trying
 * again means reloading: the address and the saved progress bring the pilot back to the same page. Only once the site
 * answers, or the browser's own offline page would take the app's place. False when it does not answer.
 */
async function reloadApp(): Promise<boolean> {
  if (location.protocol.startsWith('http')) {
    try { await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' }); } catch { return false; }
  }
  location.reload();
  return true;
}

/** Focus that was lost with the old page goes to the new page's title, so it is read out and Tab goes on from there. */
export function focusTitle(outlet: HTMLElement, force = false) {
  if (typeof document === 'undefined' || (!force && document.activeElement && document.activeElement !== document.body)) return;
  const title = outlet.querySelector<HTMLElement>('h1') ?? outlet;
  if (!title.hasAttribute('tabindex')) title.setAttribute('tabindex', '-1');
  title.focus({ preventScroll: !force });
}
