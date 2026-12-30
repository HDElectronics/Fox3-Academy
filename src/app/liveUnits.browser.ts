/** Browser smoke test. In a fresh Vite tab at /#/hangar, run:
 * await (await import('/src/app/liveUnits.browser.ts')).checkLiveUnits()
 * Drives the actual top bar and cockpit controls; use a disposable browser profile.
 */
export async function checkLiveUnits(): Promise<void> {
  const el = (selector: string) => {
    const node = document.querySelector<HTMLElement>(selector);
    if (!node) throw new Error(`${location.hash}: missing ${selector}`);
    return node;
  };
  const check = (pass: boolean, detail: string) => {
    if (!pass) throw new Error(`${location.hash}: ${detail}`);
  };
  const waitFor = async (ready: () => boolean) => {
    const deadline = performance.now() + 12000;
    while (!ready()) {
      check(performance.now() < deadline, `timed out: ${ready}`);
      await new Promise(r => setTimeout(r, 50));
    }
  };
  const open = async (path: string) => {
    const previous = document.querySelector('.ui-lab');
    location.hash = '#/' + path;
    await waitFor(() => !previous?.isConnected && !!document.querySelector(`#outlet[data-page="${path.split('?')[0]}"] .ui-lab`));
  };
  const press = (code: string, target: EventTarget = window) => {
    for (const type of ['keydown', 'keyup']) target.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true }));
  };
  const button = (label: string) => {
    const legend = [...document.querySelectorAll('.ui-lab .ui-btn__legend')].find(n => n.textContent === label);
    if (!legend) throw new Error(`${location.hash}: missing ${label}`);
    return legend.closest('button')!;
  };
  const steps = () => [...document.querySelectorAll('.ui-step.is-done, .ui-step[aria-current], .atflir-steps [data-done=true]')]
    .map(n => `${n.getAttribute('aria-current') ?? 'done'}:${n.textContent}`).join('|');
  const toggle = async () => {
    const lab = el('.ui-lab'), before = steps(), units = el('#unitsBtn').textContent;
    el('#unitsBtn').click();
    await new Promise(requestAnimationFrame);
    check(el('#unitsBtn').textContent !== units, 'units did not change');
    check(lab.isConnected && steps() === before, 'run or checklist reset');
  };

  await open('jdam?ac=fa18c&lesson=troubleshoot');
  button('WPDSG').click();
  const start = button('Start aligned training pass');
  start.click();
  press('KeyR');
  await waitFor(() => !!document.querySelector('.atflir-steps [data-done=true]'));
  await toggle();
  check(start.disabled && /RDY.*WP2/.test(el('.atflir-state').innerText), 'JDAM pass or waypoint lost');

  await open('atflir?ac=fa18c&lesson=control');
  button('SCS Right').click();
  press('KeyI');
  await toggle();
  check(/TDC FLIR.*MFOV/.test(el('.atflir-state').innerText), 'FLIR assignment or FOV lost');

  await open('harm?ac=fa18c&lesson=sp');
  const arm = () => { press('KeyM'); press('Digit2'); };
  arm();
  await new Promise(requestAnimationFrame);
  check(!document.querySelector('.ui-step.is-done') && !el('#harm-panel').textContent?.includes('MASTER ARM: ARM'), 'guide accepted cockpit keys');
  button('Close: fly the drill').click();
  arm();
  await waitFor(() => document.querySelectorAll('.ui-step.is-done').length === 2);
  await toggle();
  check(el('#harm-panel').innerText.includes('MASTER ARM: ARM'), 'Master Arm reset');

  await open('strike?ac=su25t&lesson=bombs');
  press('Digit7');
  press('KeyD');
  await waitFor(() => !!document.querySelector('.ui-step.is-done') && el('#strk-ro').innerText.includes('×'));
  const stores = el('#strk-ro').innerText;
  await toggle();
  check(el('#strk-ro').innerText === stores, 'Strike store changed');

  for (const jet of ['su25t', 'a10c']) {
    await open(`cas?ac=${jet}&lesson=nine-line`);
    press('Backslash'); press('F4');
    await waitFor(() => !!document.querySelector('.ui-step.is-done'));
    const menu = el('#cas-radio').innerText;
    await toggle();
    check(!el('#cas-radio').hidden && menu.includes('JTAC') && el('#cas-radio').innerText === menu, 'radio menu reset');
  }

  await open('tgp?ac=a10c&lesson=laser');
  const input = el('#tgp-code-lss') as HTMLInputElement;
  input.focus(); input.value = '123'; press('Enter', input);
  check(document.activeElement === input && input.selectionEnd === 3, 'invalid code not selected for correction');
  input.value = '1511'; press('Enter', input);
  check(document.activeElement === el('#tgp-coach'), 'valid code kept keyboard focus');
  await toggle();
  check(el('#tgp-ro').innerText.includes('1511'), 'LSS code reset');

  await open('merge?ac=f16c&lesson=corner');
  el('#mrg-start').click(); el('#mrg-cam-top').click(); el('#mrg-pause').click();
  await waitFor(() => /paused/i.test(el('.mrg-pill').innerText));
  const time = el('.mrg-pill').innerText;
  await toggle();
  check(el('.mrg-pill').innerText === time && el('#mrg-cam-top').getAttribute('aria-checked') === 'true', 'clock or camera reset');
}
