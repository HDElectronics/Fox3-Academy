import type { Recording } from './mixer';

// Exact subtitle text. Never substitute a similar clearance, weapon, grid or distance.
const lines = new Map<string, Recording[]>();
const add = (text: string, ...keys: Recording[]) => lines.set(text, keys);
for (const [pilot, id] of [['Hawg 1', 'hawg'], ['Frogfoot 1', 'frog']] as const) {
  add(`${pilot}, Axeman 1-1, type 2 in effect. Advise when ready for 9-line.`, `type2-${id}`);
  add(`${pilot}, cleared hot.`, `hot-${id}`);
  add(`${pilot}, cleared to depart. Axeman 1-1 out.`, `depart-${id}`);
}
add('IP ASH', 'nl-ip');
add('045', 'nl-heading');
add('5.4 nm', 'nl-distance');
add('570 ft MSL', 'nl-elevation');
add('3 tanks', 'nl-description');
add('GH 5000 4999', 'nl-location');
add('WP', 'nl-mark-wp');
add('None', 'nl-mark-none');
add('Laser, code 1688', 'nl-mark-laser');
add('southeast 900 m', 'nl-friendlies-900');
add('southeast 300 m', 'nl-friendlies-300');
add('Egress PINE', 'nl-egress');
add('Advise when ready for remarks.', 'remarks-ready');
add('Weapon: Vikhr, or rockets on the smoke talk-on', 'rm-frog');
add('Weapon: GBU-12 or APKWS, find the target with the pod', 'rm-pod');
add('Weapon: GBU-12 or APKWS on your own laser', 'rm-own');
add('Weapon: GBU-12 or AGM-65L on my laser', 'rm-mine');
add('Laser code 1688', 'rm-code');
add('Final attack heading 020 to 070', 'rm-heading');
add('Danger close', 'rm-danger');
add('Threat: SA-15 north of the target, ZSU-23-4 near the column', 'rm-threat');
add('Read back.', 'read-back');
add('Readback correct.', 'rb-correct');
add('Readback correct. Report IP inbound.', 'rb-correct-ip');
add('Standby for data.', 'standby-data');
add('Copy. Standby for data.', 'copy-standby');
add('Report IP inbound.', 'report-ip');
add('Lasing, code 1688.', 'lasing');
add('Copy spot. 3 tanks, that is your target. Report In.', 'copy-spot');
add('Shifting.', 'shifting');
add('Laser off.', 'laser-off');
add('Continue.', 'continue');
add('Copy.', 'copy');
add('Mark is on the deck.', 'mark-deck');
add('Hawg 1, cleared to engage.', 'engage-hawg');
add('Abort, abort, abort. Final attack heading 020 to 070.', 'abort-heading');
add('Abort, abort, abort. That is not your target.', 'abort-target');
add('Abort, abort, abort. You do not have permission to fire.', 'abort-permission');
for (const [text, key] of [['Good hits, target destroyed.', 'hits-all'], ['Good hits, 1 of 3 destroyed.', 'hits-1'],
  ['Good hits, 2 of 3 destroyed.', 'hits-2'], ['No effect on the target.', 'no-effect']] as const) {
  add(text, key);
  add(`${text} Cleared to depart PINE.`, key, 'depart-pine');
  add(`${text} Cleared to engage.`, key, 'engage');
  add(`${text} Cleared re-attack. Report IP inbound.`, key, 'reattack');
}
const grid = '3 tanks, grid GH 5000 4999.';
add(grid, 'target-grid');
function talk(text: string, ...keys: Recording[]) {
  add(text, ...keys); add(`Continue. ${text}`, 'continue', ...keys); add(`${grid} ${text}`, 'target-grid', ...keys);
}
talk('3 tanks at grid GH 5000 4999.', 'target-grid');
for (const dir of ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'] as const) {
  for (const m of [120, 130, 140, 150, 160, 170, 180, 190, 200, 210, 220] as const) {
    talk(`From the mark, ${dir} ${m} m, 3 tanks. That is your target.`, `mark-${dir}`, `mark-${m}`);
  }
}
add('Roger ball', 'lso-ball');
add('Power', 'lso-power');
add("You're high", 'lso-high');
add('Right for lineup', 'lso-right');
add('Come left', 'lso-left');
add('Wave off', 'lso-waveoff');
add('Bolter, bolter, bolter', 'lso-bolter');
add('Easy with the nose', 'lso-nose');
add('Easy with your wings', 'lso-wings');
add('Easy with it', 'lso-it');

/** [] = intentionally click only. Undefined = new wording: click at runtime, fail coverage in tests. */
export function recordings(text: string, from: 'pilot' | 'jtac' | 'lso'): readonly Recording[] | undefined {
  if (from === 'pilot') return [];
  const match = lines.get(text);
  if (match) return match;
  // The centre moves after a kill: no recording for a distance outside the original smoke offset.
  if (/^(?:Continue\. |3 tanks, grid GH 5000 4999\. )?From the mark, [a-z]+ \d+ m, 3 tanks\. That is your target\.$/.test(text)) return [];
  return undefined;
}
