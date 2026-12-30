"""All sounds and radio lines of the full set. Voice lines: key -> spoken text (say) for the text shown in the app (see voice.json written here)."""
import json
from pathlib import Path
N = {0: 'zero', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine'}
digits = lambda s: ' '.join(N[int(c)] for c in str(s))
V = {
 'type2-hawg': 'Hog one, Axeman one one. Type two in effect. Advise when ready for nine line.', 'type2-frog': 'Frogfoot one, Axeman one one. Type two in effect. Advise when ready for nine line.',
 'nl-ip': 'I.P., Ash.', 'nl-heading': 'Zero four five.', 'nl-distance': 'Five point four.', 'nl-elevation': 'Five seven zero feet, M.S.L.', 'nl-description': 'Three tanks.',
 'nl-location': 'Golf Hotel. Five zero zero zero. Four nine nine nine.', 'nl-mark-wp': 'Mark, W.P.', 'nl-mark-none': 'No mark.', 'nl-mark-laser': 'Laser. Code, one six eight eight.',
 'nl-friendlies-900': 'Southeast, nine hundred meters.', 'nl-friendlies-300': 'Southeast, three hundred meters.', 'nl-egress': 'Egress, Pine.',
 'remarks-ready': 'Advise when ready for remarks.', 'rm-frog': 'Weapon. Vikhr, or rockets on the smoke talk-on.', 'rm-pod': 'Weapon. G.B.U. twelve, or A.P.K.W.S. Find the target with the pod.',
 'rm-own': 'Weapon. G.B.U. twelve, or A.P.K.W.S., on your own laser.', 'rm-mine': 'Weapon. G.B.U. twelve, or Maverick Lima, on my laser.', 'rm-code': 'Laser code, one six eight eight.',
 'rm-heading': 'Final attack heading, zero two zero to zero seven zero.', 'rm-danger': 'Danger close.', 'rm-threat': 'Threat. S.A. fifteen, north of the target. Z.S.U. twenty three four, near the column.',
 'read-back': 'Read back.', 'rb-correct': 'Readback correct.', 'rb-correct-ip': 'Readback correct. Report I.P. inbound.', 'standby-data': 'Stand by for data.', 'copy-standby': 'Copy. Stand by for data.', 'report-ip': 'Report I.P. inbound.',
 'lasing': 'Lasing. Code, one six eight eight.', 'copy-spot': 'Copy spot. Three tanks, that is your target. Report in.', 'shifting': 'Shifting.', 'laser-off': 'Laser off.', 'continue': 'Continue.', 'copy': 'Copy.',
 'target-grid': 'Three tanks. Grid, Golf Hotel. Five zero zero zero. Four nine nine nine.', 'depart-hawg': 'Hog one, cleared to depart. Axeman one one, out.', 'depart-frog': 'Frogfoot one, cleared to depart. Axeman one one, out.',
 'hot-hawg': 'Hog one, cleared hot.', 'hot-frog': 'Frogfoot one, cleared hot.', 'engage-hawg': 'Hog one, cleared to engage.', 'engage': 'Cleared to engage.',
 'abort-heading': 'Abort, abort, abort! Final attack heading, zero two zero to zero seven zero.', 'abort-permission': 'Abort, abort, abort! You do not have permission to fire.',
 'hits-1': 'Good hits. One of three destroyed.', 'hits-2': 'Good hits. Two of three destroyed.', 'no-effect': 'No effect on the target.', 'depart-pine': 'Cleared to depart, Pine.', 'reattack': 'Cleared re-attack. Report I.P. inbound.',
 'lso-ball': 'Roger ball.', 'lso-power': 'Power!', 'lso-high': "You're high.", 'lso-right': 'Right for lineup.', 'lso-left': 'Come left.', 'lso-waveoff': 'Wave off! Wave off!', 'lso-bolter': 'Bolter, bolter, bolter!', 'lso-nose': 'Easy with the nose.', 'lso-wings': 'Easy with your wings.', 'lso-it': 'Easy with it.',
}
for d in ('north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'): V['mark-' + d] = f'From the mark, {d}.'
for m in range(120, 221, 10): V[f'mark-{m}'] = f'{digits(m).capitalize()} meters. Three tanks. That is your target.'
B = 'music, voice, speech, beep, alarm'
S = {  # key: (seconds, prompt, negative)
 'wind': (5, 'Steady air rush around a jet cockpit canopy at high speed, soft wide wind noise with low rumble, constant loudness, seamless loop', B + ', gusts, whistling melody'),
 'engine-heavy': (5, 'Constant thick jet engine thrust noise, very deep and wide, exactly the same loudness and tone from the first to the last moment, stationary source, seamless loop, realistic', B + ', propeller, fade out, explosion'),
 'engine-fan': (5, 'Slow attack jet with big turbofan engines flying beside the listener, constant hollow howling whine with soft rush, steady, seamless loop, realistic', B + ', propeller, fade out, helicopter'),
 'engine-prop': (5, 'Four engine turboprop transport aircraft in cruise close by, constant heavy droning propellers, steady, seamless loop, realistic', B + ', helicopter chop, fade out'),
 'engine-idle': (5, 'Jet fighter engines idling on the ground, constant high turbine whine over a low rumble, steady, seamless loop, realistic', B + ', propeller, fade out'),
 'gun-gau8': (3, 'Extremely fast rotary cannon burst heard from the ground below, one single continuous deep tearing buzz like a giant zipper lasting one and a half seconds without any gaps, then a rolling echo, realistic', B + ', single shots, laser'),
 'gun-single': (3, 'Fast heavy single barrel aircraft cannon burst, hard thudding shots in rapid row for one second, then short echo, realistic', B + ', laser, pistol'),
 'gun-aaa': (4, 'Distant four barrel anti aircraft gun firing two bursts across open country, dull rapid pops with echo, realistic', B + ', laser, fireworks'),
 'rockets': (3, 'Salvo of small unguided rockets leaving a pod under an aircraft wing, six very fast overlapping whooshes, heard from the cockpit, realistic', B + ', laser, firework whistle, explosion'),
 'release': (2, 'Bomb drops from an aircraft wing pylon, one heavy metal clunk with a short thump through the airframe, dry, heard from the cockpit', B + ', explosion'),
 'eject': (4, 'Missile is pushed off an aircraft with a hard metallic thump, half a second later its rocket ignites and rushes away with a fading crackling roar, heard from the cockpit', B + ', laser, firework whistle'),
 'sam-launch': (5, 'Large rocket launches from the ground one kilometer away, booming ignition, long rising roar moving into the sky, open country, realistic', B + ', laser, firework whistle, countdown'),
 'chaff': (2, 'Two very short dull mechanical pops of an aircraft countermeasure dispenser, dry, heard from the cockpit', B + ', explosion, fizz'),
 'hit-own': (3, 'Violent metal bang as an aircraft is hit by fragments, cracking and rattling airframe, short rumble, heard from inside the cockpit', B + ', glass shatter, car crash'),
 'splash': (4, 'Heavy object hits the sea at high speed, huge deep water burst, falling spray and bubbles, open sea, realistic', B + ', swimming pool, stream'),
 'crash': (5, 'Aircraft crashes into the ground some distance away, heavy boom, tearing metal, burning rumble dying away, open country, realistic', B + ', glass, car skid'),
 'fire': (5, 'Large vehicle fire outdoors, constant deep crackling flames with low roar, steady, seamless loop, realistic', B + ', explosion, fireplace cosy, fade out'),
 'gear': (4, 'Aircraft landing gear lowers, electric hydraulic whine for two seconds, rushing air grows, ending with two solid locking clunks, heard from the cockpit', B + ', car door'),
 'flaps': (3, 'Aircraft wing flaps extend, steady hydraulic motor whine for two seconds with a soft stop, heard from the cockpit', B + ', drill'),
 'buffet': (4, 'Airframe shaking in rough airflow, constant low rattling rumble inside a fighter cockpit, steady, seamless loop', B + ', fade out, car'),
 'trap': (4, 'Jet lands on an aircraft carrier: hard slam on steel deck, screaming arresting cable pulling out, engine roar, sudden stop with metal rattle, heard from the cockpit', B + ', car skid'),
 'deck': (5, 'Aircraft carrier flight deck at sea, constant wind, distant jet engines, low ship rumble and faint sea, steady, seamless loop', B + ', seagulls, fade out'),
 'probe': (2, 'Refuelling hose connects with an aircraft probe, one solid metallic clunk followed by a short soft fluid rush, heard from the cockpit', B + ', gas station'),
 'switch': (1, 'One small cockpit toggle switch click, dry and close', B + ', double click, echo'),
 'done': (2, 'Soft short confirmation sound of a flight simulator, two gentle low clicks and a warm tone, subtle', 'voice, speech, melody, song, bells'),
}
if __name__ == '__main__':
    Path('voice.json').write_text(json.dumps(V, indent=1)); print(len(V), 'lines', sum(len(t) for t in V.values()), 'letters;', len(S), 'sounds', sum(s[0] for s in S.values()), 's')
