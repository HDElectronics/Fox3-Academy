import { cleanup, h } from '../dom';
import { sound } from './mixer';

export function lessonSound(root: HTMLElement) {
  if (typeof document === 'undefined') return () => {};
  const bag = cleanup();
  const visibility = () => sound.visibility(document.hidden);
  const gesture = (e: Event) => {
    if (e.isTrusted && (e.target === document.body || root.contains(e.target as Node))) sound.unlock();
  };
  visibility();
  bag.on(document, 'visibilitychange', visibility);
  bag.on(window, 'pagehide', () => sound.visibility(true));
  bag.on(window, 'pageshow', visibility);
  for (const type of ['pointerdown', 'keydown', 'click']) bag.on(document, type, gesture, true);
  return () => { bag.dispose(); sound.dispose(); };
}

export function speaker() {
  const button = h('button', { class: 'units-btn sound-toggle', type: 'button', 'aria-controls': 'soundPanel' });
  const mute = h('input', { type: 'checkbox', checked: sound.levels.muted });
  const update = () => {
    const off = sound.levels.muted || sound.levels.master === 0;
    button.title = off ? 'Sound: muted' : 'Sound: on';
    button.setAttribute('aria-label', button.title);
    button.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
      <path d="M2 9h4l6-5v16l-6-5H2z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
      d="${off ? 'M16 9l6 6m0-6-6 6' : 'M15 9q3 3 0 6m3-9q6 6 0 12'}"/></svg>`;
  };
  const row = (key: 'master' | 'effects' | 'radio', label: string) => {
    const input = h('input', { type: 'range', min: 0, max: 100, value: Math.round(sound.levels[key] * 100), 'aria-label': label });
    const value = h('span', null, input.value);
    input.oninput = () => {
      value.textContent = input.value;
      sound.configure({ [key]: Number(input.value) / 100 }); update();
    };
    return h('label', null, label, input, value);
  };
  const panel = h('div', { id: 'soundPanel', class: 'sound-panel', hidden: true },
    h('label', null, 'Mute', mute), row('master', 'Volume'), row('effects', 'Effects'), row('radio', 'Radio'));
  const control = h('div', { class: 'sound-control' }, button, panel);
  const open = (show: boolean) => { panel.hidden = !show; button.setAttribute('aria-expanded', String(show)); };
  mute.onchange = () => { sound.configure({ muted: mute.checked }); update(); };
  button.onclick = () => open(!!panel.hidden);
  control.onkeydown = e => {
    if (e.key === 'Escape') { open(false); button.focus(); }
    e.stopPropagation();
  };
  const outside = (e: Event) => { if (!control.contains(e.target as Node)) open(false); };
  document.addEventListener('pointerdown', outside);
  document.addEventListener('focusin', outside);
  open(false); update();
  return control;
}
