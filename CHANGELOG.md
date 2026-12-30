# Changelog

## Unreleased

### Improvement round, December 2026

- Lesson path: RWR comes before Defense, so you can read the warning before you react to it. The quiz questions about what
  to do now join when Defense is done; a switch brings them in earlier.
- Sound: 37 engine, weapon, hit and cockpit sounds with distance and direction, and 81 spoken JTAC and LSO lines, in the
  lessons, the Sortie and its replays. The speaker button in the top bar has mute and three volumes. The audio was made
  with AI tools.
- A realistic look for everything: sun, sky, volumetric clouds, sea and coast, land with plains, forest, valleys and towns,
  fields with hedges and furrows close by, sun shadows, fire, smoke, dust and water. A shot-down jet burns until it hits
  the ground. No model wears a side colour any more; name tags and markers show the sides.
- Graphics setting in the top bar: Auto, High or Low. Low is for laptops without a graphics card. In the four lessons
  measured without one it ran faster than the version before.
- All 70 models are redrawn with painted panel lines, light wear and markings: 15 aircraft, 38 weapons and pods, 17
  vehicles and buildings. The Su-33 and the F/A-18C fold their wings, parked on the carriers and on the 3D models page.
- Lessons: 58 corrections from two reviews. Changing units keeps the exercise, CAS needs the radio call, a partial landing
  keeps its score without credit, first cards explain their words, and facts follow the current DCS manuals.
- The single-file build opens from disk with every model painted at a size of about 20 MB. It needs a browser from 2023 or
  later (DecompressionStream).
- First visit: while no jet was ever chosen, Learn opens on "Pick your jet", one screen with all twelve aircraft and
  one sentence saying what the app is. Learn names every lesson on its card, the Flight log is one table for the
  whole fleet, Back returns to the same spot, and several open tabs no longer erase each other's progress.
- The lesson radar sits large beside the 3D view (340 px at 1440 × 900, 395 px in TWS, before 188 to 224 px) and every
  cockpit screen has an Enlarge button. Text, panels and displays grow with large windows; laptop sizes stay.
- Aircraft: the F-15C, Su-27, J-11A, Su-33, F/A-18C, F-16C, F-14B, M-2000C and JF-17 are redrawn from three-view
  drawings (the JF-17 outline is an estimate) with two-tone paint and markings. The detailed jet stays on screen
  while gear, flaps, brakes and hook move.
  Ground vehicles are redrawn at about a fifth of their old size.
- The rest of the 3D models, same treatment: the MiG-29S, A-10C and Su-25T with their own gear, flaps and brakes
  (the A-10's ailerons split, its wheels stay half out); the IL-78M, KC-135 and KC-130 as real aircraft instead of code
  shapes, with a sliding boom and hoses that leave their pods; seven SAM battery vehicles for the HARM lessons, whose
  antennas turn with their beams; all 37 missiles, bombs, rockets and pods from photographs and side drawings, at about
  60 % of their old size, and the AGM-88C as a file. A missile near the camera shows its own paint and bands.
- Shkval & Vikhr, CAS & JTAC and Targeting pod: the Chase camera flies 60 m behind the left wing instead of 420 m, and
  turns with the jet, so you see your aircraft and what is ahead of it. Scroll to zoom out, drag to look around.
- World: clouds with height, a modelled carrier and airfield, afterburner flames, rebuilt explosions, name tags that
  keep off the jets, the shared world on the JDAM and ATFLIR range, smooth landing on fast screens.
- Mechanics: the notch drill rewards the notch and nothing else; an exact F-15C approach is a firm landing, not a
  crash; the dogfight bandit chases and aims steadily; sortie levels get harder from Rookie to Ace; heat-seeker
  launch zones match what the missile flies.
- Displays, from the ED manuals: SPO-15 ring layout, Hornet radar pushbuttons, the Russian HUD radar page, the Viper
  radar colours, one Hornet HUD in the HARM, ATFLIR and JDAM lessons, the ALR-67 ring order on the HARM EW page. HUD text
  is readable on a bright sky, and the RWR tones stop with the pause.
- Radar and missile lessons: every Radar exercise works with the keys its steps show; the sortie keeps Notch, Cold,
  Crank, Hot and burner in view under the coach, with the same trainer keys as Defense (S or Down pulls the nose up in
  both); the coach keeps defending after a notch hides the missile; Defense has "Show me", a demo flown by the
  built-in pilot; the debrief shows you and the missile; Missiles and RWR say what finishes the lesson.
- `scripts/shot.sh` runs on Linux as well as macOS.

### Earlier

- The MiG-29S 3D model reads as a Fulcrum, not a small Flanker: the fins stand on tail booms outboard of the engines
  with a slight outward cant and run forward onto the wing, a broad flat centre body with LERX sits over two
  widely spaced nacelles with raked wedge intakes, and the 9-13 hump ends in a beaver tail between the nozzles.
  Proportions follow a public MiG-29 three-view.
- Reference: the Sections list stays in reach while you scroll. Wide windows keep it beside the text under the quick
  filter; narrow windows (tablet, 820 px) get one row under the top bar that scrolls sideways. It marks the section
  you are reading, also at the end of the page, jumps on click or Enter and lands the heading below the sticky bars.
  The address follows the section (`#/reference?go=missiles`), so reload, Back and a copied link reopen it. With
  the filter on, sections without a match dim.
- RWR trainer: the page's mode switch reads STUDY / QUIZ instead of LEARN / QUIZ, so "Learn" only names the top-bar
  destination. Existing `?mode=learn` and `?mode=quiz` links still open the same modes.
- RWR trainer fits the window like the other labs: its height left out the lesson-path row, so at 1440 × 900 the page
  scrolled 44 px and cut off the RWR MODE control under the receiver.
- Reference → 3D models: every 3D model the app ships (jets, missiles, stores, ground units, SAM vehicles) at true
  size on a scale grid, with camera presets, a turntable, clay and wire shadings, a side-by-side compare, the size
  measured from the file beside the app's own figures, the manifest caveats, and which part of the app draws it.
- The Su-25T 3D model has the jet's own shape instead of a fighter's: a deep slab-sided body with a short blunt nose
  and the flat optical window in its tip, a raised canopy running into the dorsal hump, a nearly straight shoulder
  wing on two big side nacelles with oval cheek intakes, blunt airbrake pods at the wingtips, five empty pylons a
  side, one tall fin on a slim tail boom and tailplanes with dihedral. It has its own Blender builder
  (`scripts/assets/source/aircraft/eastern/create_su25t.py`).
- Control caps no longer cut their text when a panel gives them less than one line of room: the key hint drops
  below the legend, and a legend still too wide breaks between words. Fixed "Lock / unlock (Enter)" in the Su-25T
  controls (Shkval & Vikhr, CAS & JTAC), "Slower (Control)" on the Sortie fly screen and the Flare cap's count on
  Missile defense (cut to "FLARE 6"). In the same way a readout label that does not fit wraps ("Sees a fighter" in
  the Radar lab's scan numbers), and a narrow slider puts its readout on a second line instead of past the panel
  edge (Missile lab flight conditions).
- The Next and Start caps in the lesson bar show their whole label instead of ending in "...": "Next: Pattern &
  landing" at 820 px, "Start: Targeting pod & Mavericks" for the A-10C II.
- AI pilots defending against a SAM keep their notch through a launch warning that blinks off for a moment (the
  site's track flickering), as they already did against air-to-air missiles.
- Missile defense free drill: a shooter with a missile that needs a lock (AIM-7M, Super 530D, an STT shot) now locks
  and fires at its 14 s deadline when the range is opening (behind you, or higher than you), instead of ending the
  drill as "No shot: needs a lock".
- HARM & SEAD: the on-screen WEAPON RELEASE button no longer stays lit after a HARM leaves the rail.
- HARM & SEAD: every drill now says "No HARMs remain ... Restart to rearm" when the last HARM is gone and the lesson
  is not finished (only the troubleshooting cases said so); the coach no longer waits on a kill step forever.
- Pattern & landing: the Downwind and Final starts tick the steps they begin past (initial, break, and on Final the
  abeam), so the checklist and the coach follow the flight instead of asking for the initial the whole way down.
- HARM & SEAD Radars and Homing lessons: Again and Restart start a fresh attempt instead of completing at once, a
  scripted screenshot visit no longer counts toward a saved completion, and the films keep playing after the lesson
  is complete.
- HARM & SEAD: a SAM launched while its radar holds the lock now stays guided. The guidance check used a range tighter
  than the lock range, so missiles launched near the edge of the ring went dumb at once ("Their missile lost
  guidance" while still locked).
- Pattern & landing keeps your flight when you switch units: the HUD, readouts, steps and an open debrief redraw in
  the new units instead of the page restarting. Other lessons still restart on a units switch.
- CAS & JTAC radio subtitles: after a restart, a call that arrives before the first sim tick now shows with its own
  time instead of being dropped or stamped with the previous run's clock.
- Pattern & landing: the AoA indexer head reads "AoA · GEAR DN" in full, also beside the IFLOLS at 820 px
  (it was cut to "A…").
- Strip readouts stay on one line in narrow windows: CAS & JTAC shows the attack heading window, your heading and the
  A-10C II laser code on their own rows, and Shkval & Vikhr reads "Laser 116 s / 20 min" (or "cooling").
- Shkval & Vikhr and CAS & JTAC: once a lesson has ended, the coach no longer shows the live launch refusal, the CCRP
  cue or the clearance hint; it says the attack is over and points to the debrief.
- Merge & guns: a refused close-combat radar lock ("Too far to lock: ...") gives its ranges in the units you picked,
  not the jet's default.
- CAS & JTAC: a gun burst (one press or a held trigger) or a rocket salvo now counts as one release, with at most one
  clearance violation, one "away" line and one impact line per result in the log and the debrief.
- Targeting pod lessons no longer dead-end after misses: when the Mavericks, a GBU-12, APKWS, the AGM-65L or the gun
  rounds a step needs are used up, the trainer rearms them once the last one resolves and sets up another pass
  (a trainer convenience, listed under "Simplified and not verified").
- Screenshot pre-rolls (`?shot=`) no longer save progress on the Radar Lab, Defense and SAM drills, TWS, the RWR quiz,
  the Missile Lab drill and Pattern & landing (`mode=fly` hand-over); their results read "scripted demo, not saved".
- A-10C II CDU: a CDU camera on the CAS & JTAC page shows the CDU and the AAP over the 3D view. WP MENU and WAYPT
  pages, R7 copy into a new mission waypoint, L9 grid entry (6, 8 or 10 digits), L7 zone, L5 elevation, R3 name,
  L3 lookup, R9 L/L or UTM, the ± rocker and `CDU INPUT ERR`. STEER PT dial FLT PLAN / MARK / MISSION with the
  STEER toggle; DMS Fwd/Aft with the HUD as SOI steps the steerpoint, and a mark made the steerpoint becomes the SPI.
- New A-10C II lesson Grid to steerpoint: type 9-line line 6 into a new waypoint, name it, steer to it, slave the
  pod and POINT track.
- A-10C II markpoints: TMS Right Short marks the pod crosshair, the Maverick point or the TAD cursor, the CDU MK button
  marks overhead, and each store release marks Z. Marks show on the TAD as lettered squares and a hooked mark can
  become the SPI. New CDU research note for coordinates and markpoints.
- A-10C II: hold weapon release in CCRP. GBU-12, Mk-82 and CBU-97 drop by themselves when the cue reaches the reticle
  with the steering in tolerance; letting go early cancels. CCIP and other stores still release on the press.
- Point Fly at the Su-25T and A-10C II sortie lessons, hide the BVR-only Practice destination for attack jets, and
  open the Reference kneeboard for them (keys, procedures, RWR, glossary and sources; no radar or missile tables).
- Add Hornet JDAM preparation, TOO manual delivery and wrong-designation lessons, with a shared GBU-38 exterior and explicit training limits.
- Show the GBU-12 in flight with a follow camera, trail and distinct hit/miss impact effects in the ATFLIR lesson. Reuse the original Blender exterior asset.
- Rework the ATFLIR trainer with a 3D range above a HUD, STORES DDI, FLIR DDI and clickable UFC strip; enter codes through the UFC keypad.
- Add Hornet laser setup, GBU-12 AUTO consent and three LGB troubleshooting cases, with independent codes, saved progress and sourced training limits.
- Make ATFLIR slewing continuous while a direction key or button is held, with small tap adjustments
  and finer rates in narrower views. Release, pointer cancellation and focus loss stop the input.

- Replace the ATFLIR flat diagram with a 3D depot, existing Blender truck assets, textured scenery and
  shadows. Add a stabilized pod camera, orbitable overview and optional green night-vision look with
  grain and vignette; retain independent IR/TV and white/black-hot controls.

- Add four F/A-18C ATFLIR foundation exercises: sensor control, target search, designation and SCENE/AUTO
  tracking, and wrong-track recovery. Includes a synthetic pod view, individual progress and an optional
  scripted obstruction. Manual-sourced controls and training limitations are documented.

- Add five Hornet HARM troubleshooting exercises: missing TOO hand-off, wrong PB code, wrong target point,
  a silent radar and a last-weapon target choice. Each uses the existing cockpit controls, checks the hit,
  and saves case progress; all five are required to complete the lesson.

- Keep HARM HOTAS and cockpit controls from overlapping in narrow windows.

- HARM SP now cues the next missile to the highest-priority threat after firing at a manually selected radar.

- Fix the HARM Live lesson: each SAM site makes one scripted shutdown, so waiting for its radar to return
  and firing again can destroy the SA-6 and SA-11 within the four-HARM loadout. The lesson labels this simplification.

- The site is organised by jet (#83). The Learn bar lists only the pages the selected jet can open, grouped as BVR,
  Close combat, Flying and the jet's own pages under its name, and fits on one row at 1440 px. Practice drops labs the
  jet cannot fly. The Su-25T and A-10C II get a Learn landing with their own pages and a Continue button instead of
  the pick-a-fighter panel; the F/A-18C Learn page adds a row for HARM & SEAD.
- HARM & SEAD for the F/A-18C: a new page with seven lessons. A 3D gallery of the SA-6, SA-8, SA-11, SA-15 and SA-10
  batteries (which vehicle carries the radar, its RWR symbol, TOO class and PB code), four films of how a HARM flies
  (and misses when the radar goes quiet), then SP, TOO (class filter and hand-off), PB (UFC code, WPDSG, pull-up
  cues), Pullback and a live SEAD run on a clickable HARM format, with an animated guide for SP, Pullback, TOO, Cage/Uncage
  (what a hand-off is in TOO, SP and PB) and PB (PB at an SA-11, SA-10 or SA-6 site, code by code) and the full ED code appendix, EW page, HUD and UFC, with every press explained.
  Two pydcs practice missions for DCS ship with it (`missions/harm/`, downloadable from the page). Research:
  `docs/research/fa18c-harm.md`.

- The A-10C II (#62): a second attack jet with its CAS stores, DCS default keys, the ALR-69 and a detailed 3D model.
  CAS & JTAC flies it with the targeting pod (slew, point track, SPI, own laser, laser spot search), laser-guided
  stores that home on any spot on their code, and two new lessons: the digital 9-line (TAD triangle, MSG page, WILCO,
  SPI) and the JTAC laser hand-off (Laser On, LSS, Spot, Terminate). Shkval & Vikhr stays Su-25T only.
- A new tab for the A-10C II, Targeting pod & Mavericks: six lessons (SOI and SPI, Targeting pod, Laser and LSS,
  Maverick D / H, Laser weapons, Gun strafe) with the MAV page, the HUD Maverick cues and a Maverick seeker that slaves
  to the SPI and locks on TMS Forward.

- The datalink picture (#12): an AWACS and network members (Link 16 Hornet and Viper, F-14 Link 4, JF-17) share
  tracks and positions, which coast 20 s; each jet draws its own symbols (Hornet HAFU halves and PPLI, Viper
  colours, FC3 AWACS triangles, TID symbols below the dot), and the AWACS hostile call is the Hornet's second ID
  factor. Radar lab exercise 8, Datalink picture; Sortie AWACS option. A datalink track cannot be fired on.

- IFF as DCS shows it (#12): what the radar calls friendly now comes from the jet's own IFF, automatic on the
  F-15C and Su-27 family and after an interrogation elsewhere (Viper TMS Left, Hornet on designate, `I`, `S`), with
  each jet's cue. Radar lab exercise 7, Friend or foe; in the Sortie an IFF button, a hint before shooting an
  unidentified contact, and blue on blue in the debrief. A player can now fire at an unidentified friend.

- Jamming as DCS shows it (#12): a jammer is a bearing-only strobe until the radar's burn-through range, drawn in
  each jet's own symbol; a jam lock (HOJ / AOJ / JAT) lets home-on-jam missiles (AIM-120, AIM-7M, R-27R/ER,
  AIM-54) fly pure pursuit at it. New radar lab exercise, Jammer and burn-through; the Sortie gets the bandit
  "ECM Using" option, the own jammer on `E` and jam locks. Values and their confidence in `src/data/ecm.ts`.

- Flight-ops polish (#33): tanker starts show only the refuelling touch buttons; the Su-33 demo turns the
  refuelling lights on; the probe contact follows pitch and bank; the F/A-18C and F-14B launch from all four
  catapults; the HUD reads height above the deck on a carrier and keeps VR / PULL readable at rotation; the deck
  camera shows the blast deflector; the carrier draws a wake and the tailhook is a model part; the nav display and
  pattern trace show together on Return to base; PgUp reads as a trainer key on the Western jets; the Su-33
  stopper-release step shows its tag.
- Pattern & landing has time acceleration (1×, 2×, 4×, 8×, DCS keys LCtrl / LAlt / LShift + Z) for the tanker
  rejoin and the nav leg home. It drops back to 1× within 0.5 nm of the tanker, gear down, below 500 ft or on the
  ground.

- AI jets react to SAMs (#34): a site on the jet's RWR keeps it out of the ring (3 km margin), and a SAM launch
  makes it beam the site, descend and drop chaff, then rejoin the fight. A trainer rule, labelled simplified. The
  SAM drills start at most 5 km outside the ring, so the SA-10 locks in about 20 s instead of about 75 s.

- See the world through the HUDs: the Su-25T ИЛС (Shkval & Vikhr, CAS & JTAC), the landing HUD (Pattern &
  landing) and the gun sight HUD (Merge & guns). A colour view ahead in each HUD's own frame, lined up with the
  ladder and the boresight (banked with the jet on the landing and gun HUDs), under a light tint.

- Make Fox3 Academy desktop only. Phones (touch-only, shorter screen side under 600 px) see a short panel with a
  Copy link button instead of the app; tablets, touchscreen laptops and narrow desktop windows keep the full app.
  Visual checks move from 390 px to 1440 and 820 px.

- Su-25T follow-ups (#61): Nose ▼ / Nose ▲ pitch buttons on the tablet touch pad; the S1 salvo selector
  (ПО 1 / ПО 2 / ПО 4 / ВСЕ, LCtrl + Space or the ПО Salvo button) for rockets and bombs, shown in the Store
  readout; laser codes kept in recordings and Tacview messages ("Laser mark 1688 on").

- Add Learn → CAS & JTAC for the Su-25T (#53). Work the built-in JTAC through a DCS-style radio menu: check-in,
  the 9-line on a kneeboard card, remarks and readback, IP inbound, white smoke inside 10 nm, the talk-on, In,
  cleared hot or abort, Off and BDA. Five lessons score the card, clearance discipline and friendly safety. Adds
  target marks to the sim and attack scene, the radio menu and subtitle widgets, and ground units, A-G weapons,
  marks and JTAC calls in Tacview exports. The Su-25T cockpit is shared with Shkval & Vikhr.

- Fly the dive yourself in the Shkval & Vikhr CCIP pass and the CCIP half of the Bombs lesson: no automatic
  roll-in or pull-out. The arrows now pitch as in DCS in every lesson that flies the jet (Up nose down, Down nose
  up; Sortie W / S follow the arrows); a released key holds the dive angle. A ground trail shows where the CCIP
  pipper's impact point has been. Fix the CCIP pipper reading about 15 m long, and halve the S-8 / S-13 trainer
  dispersion so a steady rocket pass kills a truck.

- Add Learn → Progress (#14): saved completions across all eleven jets, supported flight-ops and strike goals,
  best RWR/Sortie scores, and links to continue the next incomplete lesson. Reuse existing local progress.
- Add Download ACMI to the BVR Sortie debrief (#14). Export sampled aircraft, missiles and SAMs with combat
  events using the Tacview 2.2 text format. Files identify the trainer's synthetic location/date and include
  whole-fight truth; no terrain or exterior models are embedded.

- Fix IR missile starting ranges in the Missiles lab (#50). PL-5EII and the other six IR missiles now start
  inside acquisition range instead of defaulting to an unlaunchable fraction of kinematic Rmax. Opening,
  reset, dropdown and weapon-cycle selection share the rule; manual no-lock shots remain rejected.

- Integrate original Blender exteriors for all 11 aircraft, tactical missiles, A-G stores, ground units and
  SAM sites. The 51-model library includes a loadout-only R-60. Preserve procedural loading/failure and
  deployed-configuration fallbacks, F-14 wing sweep, side colors, shadows and wrecks. Ship editable generator
  sources, optimized GLBs, provenance and rebuild documentation; physical-device performance QA remains open.

- Remove the Cockpit explorer page and its F-16C catalogue; it becomes a community contribution (#46). Old
  `#/cockpit` links open the hangar.
- Merge & guns, part 3 (#11): close-range lock modes and IR missiles for all ten fighters. A Close combat panel
  selects the jet's ACM modes (FC3 VS / BORE / HELMET / Fi0, F-15C VS / BORE / Auto Guns, Hornet BST / VACQ / WACQ /
  GACQ, F-16C 30×20 / 10×60 / BORE, F-14 PLM / VSL HI / LO / PAL, JF-17 VT / BS / HA, M-2000C boresight / vertical /
  HUD) with their scan areas, lock ranges and HUD cues; the IR seeker growls, tracks (uncage on the Western jets,
  ПР on the FC3 jets) and plays the growl and lock tone with a mute toggle. New lesson Close-range lock and IR shot,
  scored on time to lock, shots in the zone and the result against a bandit who flares; IR shots also in the Free
  fight. Unverified areas, keys and tones say so.
- Su-25T sortie (#37): a new **Sortie** lesson on the Shkval & Vikhr page. Brief on a plan-view map (start, IP,
  armour column and bunker, SA-15 ring, ZSU-23-4 gun envelope, optional SA-11) with a loadout picker from the five
  Su-25T loadouts and the plan each implies. Fly a low-level ingress on a trainer steering cue with terrain
  following (Up / Down set the height above the ground), pop up past the IP, find and attack with the Shkval,
  then egress back past the IP; the mission ends on egress, when shot down, or at 10 minutes, and waits for SAMs
  still in flight. The debrief replays the sortie in plan view (truth: track, weapons, SAMs, Shkval line and laser)
  over a timeline with event markers and lanes for laser-on intervals, SAM-ring and gun-envelope time; it lists
  results per weapon with miss reasons, the gimbal margin at each guided launch and its minimum while a laser
  weapon flew, and coaching per mistake, with a score out of 100. Progress `strike:sortie:su25t`. Pre-rolls:
  `?lesson=sortie&shot=brief|ingress|attack|egress|debrief`, `&loadout=<id>`.

- Merge & guns, part 2 (#11): three new lessons, The merge (lead turn, pass close, nose high or low, scored on
  angles gained by the second pass), One vs two circle (live turn circles, trainer advice for your jet against the
  bandit, scored on angle off his tail and range 30 s after the pass) and High yo-yo (stop an overshoot out of
  plane, scored on no overshoot and range held). The free fight now meets a rule-based fighting AI at Rookie,
  Regular and Veteran trainer levels: lead turn, one- or two-circle by jet, lag then lead pursuit, high yo-yo on
  an overshoot, guns, and a jink when your sight comes on; the debrief lists its moves. Gun kills now take time in
  the solution (about 2 s dead on at 600 m, less closer), so tracking drills no longer end a second after the
  first solution. Merge & guns joins the hangar lesson path; `merge:<ac>:done` needs every drill at 50 or more.

- Merge & guns (#11): a new close-combat page for all ten jets. Fly an arcade BFM mode from the keyboard or a
  touch pad against a scripted bandit (straight, level turn, turning and reversing, gun attack) through Corner
  speed, Pursuit, Guns tracking and Guns defence lessons plus a Free fight, each with a score and a debrief. The HUD
  panel (and a cockpit-camera overlay) draws each jet's own gun sight: FC3 funnel / LCOS, F-15C LCOS / reticle,
  Hornet funnel / director with SHOOT, F-16C EEGS Level II / V, F-14 RTGS, JF-17 SS / SSLC / LCOS, M-2000C CCLT,
  labelled simplified. The 3D view adds tracers, the lift vector, turn circles, the bandit's plane of motion,
  pursuit-coloured lines and hit sparks.
- Shkval & Vikhr (#37), the first Su-25T page: height-map terrain with a flattened target area wired into the sim,
  ground units, Vikhr smoke, rockets, gun tracers, impacts, the laser line and the Shkval field of view in 3D; a
  second camera renders the Shkval TV picture in black and white on the IT-23M with its symbology, next to the
  Su-25T HUD (mode and store labels, range scale, laser cursor, CCIP pipper, station boxes). Lessons for the Shkval,
  the laser, a scored Vikhr drill and a rocket / gun CCIP pass, with touch controls and a debrief per drill.
- Su-25T strike lessons (#37): **Bombs** (a CCRP pass on a Shkval + laser designation: hold release, fly the keel
  into the director circle, 10 s time-to-release arrow, automatic release; then a CCIP dive; scored on miss
  distance and the automatic release), **Kh-58 SEAD** (L-081 pod: [I] passive detection, emitter diamonds inside
  ±30° with a type code, slew the square, [Enter] locks the diamond into a circle, range bar current / max, ПР;
  scored on the kill, launching outside the ring, and time inside the SA-15 ring) and **SAM threat** (a tank
  platoon under an SA-15, optional SA-11 with `?sa11=1`; SPO-15 search / lock / launch cues, notch coaching,
  flares do not decoy radar SAMs; scored on kills, hits taken and time in the ring). The sim gains a CCRP release
  rule (`ccrpSolution`, `World.ccrpHold`) and the HUD draws the director circle, the time-to-release scale, the
  Kh-58 diamonds, circle and square. SAM sites are destroyable by air-to-ground weapons (Kh-58 on the site, or any
  weapon on its radar vehicle) with `ground-kill` events.

- Pattern & landing adds air-to-air refuelling (#28): Tanker rejoin and Pre-contact starts for the Su-33 (IL-78M
  with UPAZ pods), F-15C and F-16C (KC-135 boom) and the F/A-18C, F-14B, JF-17 and M-2000C (KC-135 MPRS or KC-130
  hose), low-poly tankers with hose, basket and boom, Wing and Receiver cameras, probe / door / lights / radio-call
  keys and touch buttons, a contact position box, the UPAZ hose-band gauge, simplified boom cues, closure and fuel
  readouts, a radio log and a graded refuelling debrief with its own progress key. The other jets see a note.

- Pattern & landing adds Catapult (F/A-18C, F-14B) and Ski-jump (Su-33) launch starts (#27) in Watch and Fly: a
  catapult or position picker and a Heavy toggle, catapult tracks, shuttle and jet-blast deflectors on the CVN,
  marked positions, deck stoppers and a ski-jump on the sim's 12° ramp on the Kuznetsov, a Deck (shooter) camera,
  a launch sequence strip with keys and not-verified tags, the Hornet trim-by-weight readout, power and FOD-screen
  warnings, launch keys and touch buttons, and a graded launch debrief with its own progress key.

- SAM threats (#10): the 3D views draw SA-10, SA-11 and SA-15 sites with their threat ring, minimum-range ring
  and altitude band, and SAMs in flight with smoke and trails, live and in the debrief replay. Defense adds a
  drill per site (brief, search / lock / launch on your RWR, beam and chaff, an optional ridge, coaching and a
  debrief); Sortie can add one or two sites with coach hints and debrief notes; the Reference RWR section lists
  each site's symbol, ring and band. Rings and bands are marked not verified; the AI jets ignore the sites.
- Pattern & landing adds carrier Case I and In the groove starts for the F/A-18C, F-14B and Su-33 (#26): a moving
  CVN or Kuznetsov with the angled deck, four wires and the ski-jump, sea instead of land, an LSO platform camera,
  hook (H / LAlt+G) and ball-call (Y) keys and touch buttons, an IFLOLS or Luna-3 close-up with a call-the-ball
  prompt, an LSO call log, Case I lesson steps and a DCS-style debrief (grade, comment codes in plain words, wire)
  with its own progress key.

- Pattern & landing adds a runway Takeoff start for all ten jets (#24): Watch and Fly, wheel brakes on W (also
  on the landing rollout), a HUD speed tape with VR and PULL bugs, a pitch bracket with the tail-strike line, a
  BRAKES · POWER · RELEASE · ROTATE · GEAR UP · FLAPS strip, per-jet lesson steps, a graded takeoff debrief and
  its own progress key. The M-2000C shows no flap lamp, keys or labels.
- Pattern & landing covers all ten jets and adds a return-to-base start for the FC3 nav jets (МРШ / ВЗВ / ПОС,
  NAV / ILSN): nav display, HUD steering cue, tower calls, nav lesson steps, gate rings where the jet passed them,
  on-screen stick, throttle and buttons for touch screens, and units from the km / nm switch.
- Add the Pattern & landing page (#/flight-ops) for the F/A-18C, F-16C and F-15C: demo and keyboard modes,
  HUD, AoA indexer, pattern trace, configuration lamps and a graded gate debrief; other jets get a jet picker.
- B15: Keep hyphenated jet names ("Su-27", "MiG-29S", "F/A-18C") on one line in prose: DOM helpers wrap
  them in a nowrap span instead of relying on a no-break hyphen.
- B21: Place radar-volume coverage labels in the shared label layout below aircraft, missile and lesson
  tags; a crowded coverage label moves a short way or hides, and placements no longer flip between sides.
- B19: Add `npm run build:web`, a code-split build for normal static hosts (shell, one chunk per page,
  three.js vendor chunk) that cuts first load from about 600 KB to 22 KB plus the opened page (Learn about
  370 KB) gzipped; the single-file build is unchanged. Failed page loads offer Retry and Reload app.
- B18: Remove stale sandbox probes (vitest probe configs, dump scripts and one-off page checks); keep the kit,
  page-cycle and phone-frame harnesses, and typecheck `sandbox/` with the app.
- B11: Make keyboard defaults, binding groups, radar capabilities and missile uncertainty typed data;
  migrate page consumers and separate FC3 expected range from the radar cursor, including scene restarts.
- B12: Adopt shared camera, detection explanation, seeker-state and slider-zone APIs across the lessons.
- B13: Record radar estimates and add Truth / Your radar perspectives to Sortie debriefs; radar view hides
  unobserved truth and keeps camera focus on ownship when scrubbing or jumping to events.
- B16: Exercise live browser flows across all modules at desktop and phone widths. Cancel Sortie holds
  on pause, focus loss and disposal, and settle completed holds even when release falls between frames.
  Record remaining physical-device, audio and performance checks in the browser QA report.

- B8: Enlarge Flanker HUD contact dots and friendly-row spacing in small bezels while preserving
  proportional marks on larger displays and existing designation/lock cues.
- B10: Keep tactical tags inside the viewport and include radar explanations and missile replay markers
  in shared label placement; suppress crowded secondary labels until space becomes available.
- B9: Distinguish JF-17 surface circles from airborne rectangles, add the ALR-67 SAM warning lamp, and
  enable representative SAM threats in the trainer with matching quiz explanations and fidelity caveats.

- Add an F-16C 2D cockpit explorer with 399 sourced items across 49 panels, search, individual explanations,
  MFD bezel layouts, local exploration progress and focused mobile details. Label coverage limits and
  manual-unavailable or uncertain interactions; other aircraft remain explicitly unmapped.
- Organize navigation around Learn, Practice, Fly and Reference; retain the 3D aircraft overview and add a
  dedicated practice directory with separate guided/free TWS entry points.
- Keep the world prominent in 3D labs, collapse secondary details, and add focused phone tabs with persistent
  actions across Radar, TWS, Missile Lab, Defense and Sortie.
- Fix same-page query navigation so changing between guided and free sessions remounts correctly; preserve
  one-time aircraft deep links and global aircraft switching.
- B14: Keep Defense maneuvers and Sortie steering, designation and fire available in a phone action bar.

- B1: Move MiG-29S СНП2 into the shared radar/launch model, enforce pair constraints, and support it in AI.
- B2: Capture Phoenix launch-mode guidance and warning behavior; update Defense and Sortie coaching.
- B3: Correct aspect-dependent look-down detection and N-019M reference radar cross-section scaling.
- B4: Enforce aircraft-specific TWS scan pairs across the simulation, labs, and reference page.
- B5: Require IR acquisition in Missile Lab and add optional radar-dependent support.
- B6: Apply sourced display, countermeasure-action, and JF-17 BVR start-mode corrections; record unresolved
  current-game checks in a dedicated verification note.
- B7: Investigate 110 seeded AI engagements and add convergence regression coverage. Closed without tuning
  (#3): regular-vs-regular fights occur only in the diagnostic matrix, and no source supports faster AI.
- Add a free TWS lab with continuous cursor control, explicit designation/lock/unlock, optional DCS СНП snap,
  and tactical arrow-key heading/altitude commands alongside guided lessons.
- Add an MIT license, contribution guide, and neutral public documentation; remove obsolete deployment
  tooling and internal build conversations.
- Expand the Markdown roadmap for broader DCS training, licensed aircraft assets, cockpit exploration, and
  a later user-tested UX redesign. Keep prototype websites outside the repository.
- B17: Initialize the public Git baseline on `main` and ignore generated output and local secrets.
- Quote the sim's own head-on detection ranges in the Sortie brief and the TWS search coach: FC3 Russian radars no
  longer lose 30 % looking down head-on, and the MiG-29S uses its 3 m² reference.
- Give lock and launch refusals ("Too far to lock", "Out of range", "No ПР yet") in the selected units on the TWS,
  Sortie and Radar Lab pages; they no longer switch to the jet's default units or to kilometres.
- Keep an RWR search contact steady between paints of a 1-bar or 3-bar scan: a target near the scan edge no
  longer blinks off for up to a quarter of the time (and re-triggers "new contact") on every sweep.
- Keep the arrow keys flying the jet after clicking a segmented control or tab (camera, throttle, weapon, mode):
  they no longer switch that control instead. A keyboard user who tabs into a control still steps it with arrows.
- After picking from a dropdown with the mouse (threat, shooter, bandit, missile), page keys work again: Space
  starts the defense drill or fires in the Missile Lab, and the arrows fly, instead of reopening the dropdown.
- TWS Practice no longer logs "Checklist complete ... Saved." when it saves nothing.

## 0.1.0 — 2026-09-20

First full version.

- Eight modules: Hangar, Radar lab, TWS, Missile lab, Defense, RWR trainer, Sortie with debrief, Cockpit reference.
- Ten DCS jets: Su-27, Su-33, J-11A, MiG-29S, F-15C, F/A-18C, F-16C, F-14B, JF-17, M-2000C.
- Seventeen air-to-air missiles; six RWRs; five radar display formats.
- Simulation: radar scan and detection with Doppler notch, TWS track files, STT, per-jet launch and designation
  rules, RWR logic, gameplay missile model tuned to DCS launch-zone tables, skill-scaled AI, scenarios, replay.
- Two cockpit skins that follow the selected jet; metric and imperial units.
- Portable single-file production build.
- Quality improvements: semi-active missiles survive a brief lock wobble, AI pump and
  reshoot fixes, a 10-matchup AI duel sweep in the test suite, per-jet copy and key corrections, phone layouts.
- A silent TWS shot at you stays hidden in the Sortie 3D view until your RWR could know about it
  ("Hidden shots" layer reveals it).
- Copy no longer says a TWS shot is "silent": the target still sees your search radar, just no lock or launch
  warning until pitbull.
- Contributor documentation and prioritized backlog.
