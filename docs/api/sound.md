# Lesson sound

`src/ui/sound/mixer.ts` exports `sound`, the shared Web Audio mixer. The router attaches `lessonSound` only to
lesson pages and Sortie. A click or key there unlocks audio. The top-bar speaker saves mute and the three
levels in `fox3.sound` in this browser. RWR and IR keep their own switches and feed the master directly;
active tones and radio lower effects, especially the engine bed. The page releases its tone nodes; router
cleanup cancels loads, clears delayed sounds, loops and calls, and closes the context.

- `sound.play(key, { at, gain, rate })` uses `sounds.json` levels. `at` is optional, in world metres.
  Set `sound.listener` to the camera eye and unit right vector. The distance delay is capped at 3 s;
  attenuation reaches zero at 30 km. Omit `at` for a local switch or warning. Pitch variation uses a private seed.
- A loop key updates the same voice. Use gain zero to fade out. On decode, trim 60 ms per end and overlap
  250 ms of tail and head at equal power. Pending and playing sources share 24 slots; effects give way to calls.
- `sound.radio(keys, valid, urgent)` takes `voice.json` keys in order, an optional validity check and an
  interrupt flag. Empty keys play the radio click. Recorded speech includes its own clicks.
- `sound.time(0)` silences a pause or scrub; 2× and above admits sparse one-shots only. Visibility is handled
  by the router. `reset()` cancels outstanding sounds between exercises without discarding decoded buffers.

Vite imports URLs only. The web build serves separate MP3s; the single HTML uses data URLs. Both fetch and
decode only the first time a sound is needed. The simulator has no audio dependency.

`radio.ts` maps the exact text from `JtacController.onCall` and `LSO_CALLS`. The pilot and smoke offsets
outside 120–220 m are click only. New lines default to a click; extend the coverage test with each scenario.
An abort interrupts speech. Check the current clearance, mark or laser before starting queued parts.
