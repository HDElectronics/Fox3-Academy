/**
 * Learn, below the lesson path, for a fighter: the 3D scan-volume hero with the BVR data page, what the jet can and
 * cannot do, its missiles, and what this app simplifies. A chunk of its own (index.ts imports it when the path is on
 * screen), because the hero brings three.js.
 */
import type { AircraftSpec } from '../../data/types';
import type { Units } from '../../app/format';
import { Stage } from '../../render';
import { button, consolePanel, cx, h, readouts, screenBezel, setText, type Child } from '../../ui';
import { mountHero } from './hero3d';
import { aboutHeading, notesSection } from './notes';
import {
  capFacts, detectSource, detectionScale, fmtR, primaryRadarMissile, rangeNum,
  refLegend, scaleFrac, weaponCols, weaponFacts, weaponScale, weaponsSummary,
  type Scale, type WeaponFacts,
} from './facts';

export interface FighterAbout {
  sections: HTMLElement[];
  /** Start the 3D hero; call it once the sections are in the page. */
  start(): void;
  dispose(): void;
}

export function fighterAbout(fighter: AircraftSpec, units: Units, navigate: (path: string) => void): FighterAbout {
  const hero = heroSection(fighter, units);
  const about = h('section', { class: 'hg-about', id: 'hg-about', 'aria-labelledby': 'hg-about-h' },
    aboutHeading(fighter), hero.el, rulesBand(fighter, units, () => navigate('tws')));
  let heroGl: ReturnType<typeof mountHero> | null = null;
  return {
    sections: [about, weaponsSection(fighter, units), notesSection(fighter,
      'Radars and missiles here are game mechanics tuned to what DCS shows you: launch-table ranges, pitbull ' +
      'distances, notch and chaff rules, RWR cues. They are not models of the real weapons. The 3D scan volume above ' +
      'is drawn short so the jet and the volume fit in one frame.')],
    start() {
      // Pauses offscreen via the Stage's IntersectionObserver.
      heroGl = mountHero(hero.canvasHost, fighter, {
        units, reducedMotion: Stage.prefersReducedMotion(),
        onScan: s => setText(hero.scanLive, `BAR ${s.bar}/${s.bars}   AZ ${s.beamAzDeg >= 0 ? '+' : ''}${s.beamAzDeg}°`),
      });
      if (!heroGl.ok) hero.el.classList.add('is-nogl');
    },
    dispose() { heroGl?.dispose(); },
  };
}

function heroSection(spec: AircraftSpec, units: Units) {
  const cap = capFacts(spec, units);
  const s = cap.scan;

  // Viewport with a glass overlay that names what the volume is.
  const canvasHost = h('div', { class: 'hg-hero__canvas' });
  const scanLive = h('span', { class: 'hg-ov__live', 'aria-hidden': 'true' }, `BAR 1/${s.bars}`);
  const view = h('div', { class: 'hg-hero__view' },
    canvasHost,
    h('div', { class: 'hg-ov hg-ov--tl' },
      h('div', { class: 'hg-ov__title' }, `${cap.radarName} · ${s.modeLabel}`),
      h('div', { class: 'hg-ov__line' },
        spec.display === 'ru-hud' ? `60° window · ${s.bars} bars · ${s.frameS} s frame` : `±${s.azHalfDeg}° · ${s.bars} bars · ${s.frameS} s frame`),
      scanLive),
    h('div', { class: 'hg-ov hg-ov--br' },
      h('span', { class: 'hg-ov__long' }, `Not to scale: the volume is drawn short. The radar sees a fighter at about ${fmtR(cap.detectHeadOnM, units)} head-on.`),
      h('span', { class: 'hg-ov__short', 'aria-hidden': 'true' }, 'Not to scale')));

  // Capability readout: a black-glass data page.
  const modes = h('div', { class: 'hg-modes', role: 'list', 'aria-label': 'Radar modes as the cockpit labels them' },
    cap.modes.map(m => h('span', {
      role: 'listitem',
      class: cx('hg-mode', m.mode === 'rws' && 'is-on', m.missing && 'is-missing', m.limited && 'is-limited'),
      title: m.missing ? 'This radar has no track-while-scan mode'
        : m.limited ? `${m.label}: tracks one target while scanning, for awareness only. Missiles fire from ${spec.radar.modeLabels.stt ?? 'STT'}. Not modelled in this app.`
        : `${m.label}: ${m.generic}`,
    }, h('b', null, m.label), h('small', null, m.generic))));
  const ro = readouts({
    variant: 'glass',
    rows: [
      { id: 'tracks', label: 'TWS tracks', value: cap.twsTracks, title: 'Track files the radar keeps in TWS' },
      {
        id: 'targets', label: 'Targets at once', value: cap.targetsAtOnce,
        title: spec.radar.tws?.capConfidence === 'unpublished'
          ? `ED gives no cap on AIM-120s in the air; the ${spec.radar.tws.maxTracks} TWS track files are used here`
          : 'Targets your radar can guide missiles at, at the same time',
      },
      { id: 'twsl', label: 'Launch in TWS', value: cap.tws.answer },
      { id: 'gimbal', label: 'Gimbal (crank limit)', value: `±${cap.gimbalDeg}°`, title: 'Antenna azimuth limit: crank to just inside it while you support a shot' },
      { id: 'rwr', label: 'RWR', value: cap.rwrName },
      { id: 'cms', label: 'Chaff / flares', value: `${cap.chaff} / ${cap.flares}` },
    ],
  });
  if (!cap.tws.yes) ro.setTone('twsl', 'hi');
  if (cap.twsTracks === 'none') ro.setTone('tracks', 'dim');

  const ds = detectionScale(units);
  const det = h('div', { class: 'hg-det' },
    h('div', { class: 'hg-det__head' }, h('span', null, 'Detection, fighter target'), h('span', null, detectSource(spec))),
    barRow('Head-on', cap.detectHeadOnM, ds, units, false),
    barRow('Tail', cap.detectTailM, ds, units, true),
    axis(ds));

  const card = screenBezel({
    label: `${cap.radarName} · BVR data`,
    status: spec.short,
    class: 'hg-card',
    content: h('div', { class: 'hg-card__page' },
      modes, ro.el,
      h('p', { class: 'hg-card__rule' }, cap.tws.rule),
      det),
  });

  const el = h('div', { class: 'hg-hero' },
    view,
    h('div', { class: 'hg-hero__side' }, h('p', { class: 'hg-blurb' }, spec.blurb), card.el));
  return { el, canvasHost, scanLive };
}

function barRow(label: string, m: number, s: Scale, units: Units, dim: boolean): HTMLElement {
  return h('div', { class: cx('hg-bar', dim && 'hg-bar--dim') },
    h('span', { class: 'hg-bar__label' }, label),
    h('span', { class: 'hg-bar__track', 'aria-hidden': 'true' },
      h('span', { class: 'hg-bar__fill', style: { width: (scaleFrac(m, s, units) * 100).toFixed(1) + '%' } })),
    h('span', { class: 'hg-bar__val' }, rangeNum(m, units), h('small', null, ' ' + s.unit)));
}

function axis(s: Scale): HTMLElement {
  return h('div', { class: 'hg-axis', 'aria-hidden': 'true' },
    s.ticks.map(t => h('span', { class: 'hg-axis__tick', style: { left: ((t / s.max) * 100).toFixed(2) + '%' } }, String(t))));
}

function rulesBand(spec: AircraftSpec, units: Units, openTws: () => void): HTMLElement {
  const tws = spec.radar.tws;
  const cap = capFacts(spec, units);
  let twsBody: Child;
  if (tws) {
    twsBody = h('p', null, tws.howTo);
  } else {
    const m = primaryRadarMissile(spec);
    const list = cap.modes.filter(x => !x.missing && !x.limited).map(x => `${x.label} (${x.generic})`);
    const modes = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list.join('');
    twsBody = [
      h('p', null, `The ${spec.radar.name} has ${modes} here. ${cap.tws.rule}`),
      m ? h('p', null, `${m.name}: ${m.guidanceRule}`) : null,
    ];
  }
  return h('div', { class: 'hg-band', id: 'hg-band', role: 'group', 'aria-label': 'What it can and cannot do' },
    h('div', { class: 'hg-band__tws' },
      h('h3', null, tws ? `TWS in the ${spec.short}, as DCS plays it` : `No ${spec.radar.singleTargetTws ? 'multi-target ' : ''}TWS in the ${spec.short}`),
      twsBody,
      button({ label: tws ? 'Fly the TWS lesson' : 'See what TWS would change', variant: 'ghost', onClick: openTws }).el),
    h('div', { class: 'hg-band__list' },
      h('h3', null, 'Strong in BVR'),
      h('ul', { class: 'hg-list hg-list--plus' }, spec.strengths.map(s => h('li', null, s)))),
    h('div', { class: 'hg-band__list' },
      h('h3', null, 'Watch out for'),
      h('ul', { class: 'hg-list hg-list--minus' }, spec.limits.map(s => h('li', null, s)))));
}

function weaponsSection(spec: AircraftSpec, units: Units): HTMLElement {
  const scale = weaponScale(spec, units);
  const cards = weaponFacts(spec, units).map(w => weaponCard(w, scale, units));
  const grid = h('div', { class: 'hg-wgrid' }, cards);
  // Custom properties need setProperty (h() assigns style keys, which drops '--cols').
  grid.style.setProperty('--cols', String(weaponCols(cards.length)));
  return h('section', { class: 'hg-weapons', id: 'hg-weapons', 'aria-labelledby': 'hg-weapons-h' },
    h('header', { class: 'hg-sechead' },
      h('h2', { id: 'hg-weapons-h' }, `What the ${spec.short} carries`),
      h('p', null, weaponsSummary(spec))),
    grid,
    h('p', { class: 'hg-caption' }, refLegend(units)));
}

function weaponCard(w: WeaponFacts, scale: Scale, units: Units): HTMLElement {
  const ro = readouts({
    rows: [
      { id: 'seeker', label: 'Seeker', value: w.seeker },
      { id: 'mid', label: 'Midcourse', value: w.midcourse },
      { id: 'pit', label: 'Pitbull', value: w.pitbull },
      { id: 'loft', label: 'Lofts', value: w.loft },
      { id: 'load', label: 'Default load', value: w.loadCount ? `×${w.loadCount}` : 'none' },
    ],
  });
  const chart = h('div', { class: 'hg-rng', role: 'img', 'aria-label': `Launch-table ranges: ${w.ranges.map(r => `${r.label} ${rangeNum(r.m, units)} ${scale.unit}`).join(', ')}` },
    w.ranges.map(r => barRow(r.label, r.m, scale, units, r.key !== 'high')),
    axis(scale));
  const panel = consolePanel({
    title: h('span', { class: 'hg-wtitle' }, w.name, w.nato ? h('small', null, w.nato) : null),
    actions: h('span', { class: 'hg-fox', dataset: { fox: String(w.fox) } }, `Fox ${w.fox}`),
    dense: true,
    class: 'hg-wcard',
    children: [
      ro.el,
      chart,
      h('div', { class: 'hg-must' }, h('span', { class: 'ui-placard' }, 'To guide it'), h('p', null, w.rule)),
      h('details', { class: 'hg-more' },
        h('summary', null, `DCS notes (${w.notes.length})`),
        h('ul', null, w.notes.map(n => h('li', null, n)))),
    ],
  });
  return panel.el;
}
