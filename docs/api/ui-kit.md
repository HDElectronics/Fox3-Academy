# UI kit (`src/ui`) — API

Cockpit controls, panels and layouts for every page. Plain DOM factories: each returns
`{ el, ...small handle }`; you append `el` and keep the handle. Styles are in
`src/styles/components.css` (already imported by `main.ts`), colours only from `tokens.css`.

```ts
import { labLayout, consolePanel, disclosure, screenBezel, segmented, slider, button, coachBox,
         checklist, eventLog, readouts, callout, bindKeys, kbd, cleanup, lessonPicker } from '../../ui';
```

Harness with every component in both skins: `/sandbox/ui.html?skin=ru|us&view=kit|lab|doc`
(`&modal=1`, `&toast=1` for screenshots, `?selftest=1` runs 33 DOM behaviour checks and prints
`SELFTEST PASS 33/33` to the console).

---

## Rules that apply to every factory

- **Ids are yours.** Form controls (`toggle`, `segmented`, `slider`, `select`, `chips`, `tabs`)
  require a stable `id`; sub-elements derive from it (`<id>-<value>`, `<id>-tab-<tab>`,
  `<id>-panel-<tab>`, `<id>-label`, `<id>-out`).
- **`set(value)` never fires `onChange`** unless you pass `emit = true`. User input always fires it.
  So you can sync controls from the sim every frame without feedback loops.
- **Labels are uppercase mono** on caps and placards (CSS). Pass normal text (`'Scan width'`).
  `button({ keepCase: true })` keeps case.
- **`keys`** on buttons, toggles, segments, chips and tabs prints the DCS key on the cap as `<kbd>`
  and sets `aria-keyshortcuts`. It does not bind anything: bind with `bindKeys`.
- **Text is never cut short.** A button given less than its one-line width (an equal-width grid cell, a flex
  share with `min-width: 0`) puts its key below the legend, then breaks the legend between words; with room it
  stays on one line. A slider too narrow for its label and readout puts the readout on a second line, and a
  readout label wraps instead of ending in an ellipsis. Do not add `text-overflow: ellipsis` to a control or a
  readout; `npm run check:layout` reports clipped text.
- **Surfaces.** Components without their own background (placards, tabs, readouts, checklist, ghost
  buttons, key hints) take colours from the surface they sit on: *ground* (page background, light
  ink), *panel* (`.ui-console`, `.ui-surface`, the lab strip, modal: the cockpit paint and its ink),
  *glass* (bezels, coach, log: phosphor on black). Put controls inside a `consolePanel` or an element
  with class `ui-surface` to get panel ink. Page-local CSS can use the same variables:
  `--s-ink`, `--s-label`, `--s-title`, `--s-rule`.
- **One size scale.** Lengths are in rem and the root size follows the window (`tokens.css`): 16 px up to 1700 px wide,
  17 px at 1920x1080, 20 px at 2560x1440. Write new sizes in rem (px / 16) so they grow with the rest; keep px for
  hairlines, shadows and media queries. Check a layout on a monitor with `npm run check:layout -- --width 2560`.
- **Soviet paint (`ru`) has black ink on turquoise.** Never put `--caution`/`--sym` coloured text
  directly on a turquoise panel (1.8:1). Tones on panel readouts show as a lamp dot; coloured text
  belongs on glass or caps.

---

## Controls (`controls.ts`)

| Factory | Returns | Notes |
|---|---|---|
| `button({ label, id?, onClick?, variant?: 'cap'\|'primary'\|'ghost', size?: 's'\|'m'\|'l', keys?, lamp?, lit?, disabled?, title?, ariaLabel?, block?, keepCase?, class? })` | `{ el, setLabel(c), setDisabled(b), setLit(b) }` | `primary` = lit cap for the one main action on a panel. `lamp: true` adds a lamp strip that `setLit(true)` lights (SHOOT / ПР cue). `ghost` = underlined text action. A lit `primary` (FIRE with the shoot cue) keeps its dark legend and glows, with a dark lamp bar when it has `lamp`; a lit `ghost` goes bold in the surface ink. |
| `toggle({ id, label, value?, onChange?, style?: 'lamp'\|'switch', states?: [off, on], keys?, size?, disabled?, title? })` | `{ el, value, set(v, emit?), toggle(emit = true), setDisabled }` | `lamp`: latching push-button, `aria-pressed`, lamp strip lit when on. `switch`: lever with ON/OFF legend, `role=switch` + `aria-checked` (use for settings: audio, master arm). |
| `segmented<T extends string\|number>({ id, label?, ariaLabel?, options: { value, label, sub?, title?, disabled?, keys? }[], value, onChange?, size?: 's', fill? })` | `{ el, group, value, set(v, emit?), setDisabled(v, b), setOption(v, patch), setOptions(opts, value?) }` | Radio group of caps. Arrow keys / Home / End move and select (skipping disabled), roving tabindex; after a click, a key the page binds (`pageBinds`) goes to the page instead. `sub` is a small second line (e.g. frame time). `fill` stretches segments; they wrap when there is no room. **`setOption(v, { label?, sub?, title?, disabled?, keys? })` updates one cap in place** (no rebuild, focus stays): use it for live frame times or per-jet limits. `setOptions` rebuilds only when something a cap shows changed, and keeps keyboard focus on the same value. |
| `slider({ id, label, min, max, step?, value, unit?, format?, onInput?, onChange?, marks?, zones?, readoutCh?, disabled?, hint? })` | `{ el, input, value, set(v, emit?), setUnit(u), setRange(min, max, step?), setDisabled, setMarks(marks), setZones(zones) }` | Native range input with a black-glass digital readout (`<output>`). `onInput` is live while dragging, `onChange` on release. `marks`: numbers or `{ value, label?, title? }` ticks; **`setMarks(marks)` replaces them live** (e.g. Rmin / Rne / Rmax from `dlzFor`), is cheap when unchanged, and drops marks outside min..max. `aria-valuetext` includes the unit. |
| `select<T extends string>({ id, label?, ariaLabel?, options: { value, label, disabled?, group? }[], value, onChange?, inline? })` | `{ el, select, value, set(v, emit?), setOptions(opts, v?), setDisabled }` | Native select as a cap; `group` builds `<optgroup>`s. |
| `chips<T extends string>({ id, label?, ariaLabel?, options: { value, label, title?, disabled?, keys? }[], value: T[], onChange?(values, changed, on) })` | `{ el, value, has(v), set(values, emit?), toggle(v, on?, emit = true) }` | Any-of-N switches with an indicator lamp (`aria-pressed`). For 3D layer toggles and filters. |
| `tabs({ id, tabs: { id, label, content?, keys? }[], value?, onChange?, ariaLabel?, fill? })` | `{ el, list, panels: Record<id, HTMLElement>, value, set(id, emit?) }` | `role=tablist`; arrows move and select (after a click, a key the page binds goes to the page). Fill `panels[id]` any time. |
| `placard(text, { id?, for?, tag? })` | `HTMLElement` | Small letter-spaced label (a `<label>` when `for` is given). |
| `group({ label, children, hint?, inline?, id?, class? })` | `HTMLFieldSetElement` | Fieldset with a placard legend. |
| `row(...children)` | `HTMLDivElement` | Wrapping flex row; top-aligns when it holds labelled fields. |
| `mobileAction(source, label?)` | `{ el, destroy() }` | Compact phone action that mirrors a source button's label, disabled/hidden/lit state and clicks it. Put `el` in `labLayout.mobileActions`; call `destroy()` in unmount. |

## Lesson picker (`lessonPicker.ts`)

### `lessonPicker<T>({ id, topic, noun?, items, value, href, free?, isDone?, header?, publish? })`
→ `{ el, status, value, set(id | null), refresh(), setItems(items), destroy() }`

The lessons of one page, drawn like the lesson path in the top chrome one level down: a numbered chip per lesson
(lit when done, the open lesson a pressed cap), the short label beside it, the position (`3/8`) in a small glass
window. The chips flow and wrap like text, so eight or nine lessons take two or three 26 px rows of the side console.

- **Every lesson is a link.** `href(id)` gives the URL (build it with `lessonHref`); choosing a lesson changes the
  page's own query parameter (`?lesson=`, `?ex=`, `?drill=`, `?start=`), so Back, Forward and shared links work. The
  picker never restarts anything: the router hands the new query to the page's `update(params)` (`src/app/page.ts`),
  which applies it in place (or declines and is remounted), then calls `set(id)`. A debrief's Next goes the same way:
  `ctx.navigate(lessonHref(...).slice(2))`.
- `items: { id, label, title?, done?, disabled?, note?, group? }[]`. `label` is the short name beside the number,
  `title` the full lesson name (tooltip). `disabled` lessons stay listed and numbered but cannot be opened (say why in
  `note`, e.g. "not on this jet"; screen readers hear a disabled link and the note). `group: true` draws a hairline divider before the item
  (SAM sites after the missile drills). `note` also carries scores ("best 86").
- **Done** comes from the progress store: `isDone(id)` is read on create and on `refresh()`. Call `refresh()` from
  an `app.subscribe` on `'progress'`, so a lesson lights the moment it is saved. Use the keys the page already writes.
- **Free mode is not a lesson.** `free: { label, href, title? }` adds a quieter dotted link after a dashed divider,
  outside the numbering. Point it at the Practice link (`lab=free`), so the top bar shows Practice. `value: null`
  shows free mode open: no lesson pressed, the free link pressed, and the readout says `DONE 3/8`. The numbered
  lessons stay listed, which is the way back.
- **Header.** By default a row with the topic ("CAS lessons") and the readout. In a console panel pass `header: false`
  and put `status` in the panel's title row: `consolePanel({ title: 'Lesson', actions: picker.status, ... })`.
- **Keyboard.** One Tab stop (roving tabindex on the open lesson); arrows, Home and End move focus and skip disabled
  lessons; Enter opens. As with `segmented`, after a pointer click the arrow keys go to the page when a live
  `bindKeys` map binds them (`arrowsToPage`), so "pick a lesson, then fly with the arrows" works.
- **Accessibility.** A `nav` landmark ("CAS lessons") with an ordered list of links; the open lesson has
  `aria-current="step"`; done and notes are text (", done"), not colour only; the readout has a spoken form
  ("Lesson 3 of 8, 2 done").
- **Chrome.** Unless `publish: false`, the picker publishes `{ topic, noun, index, total, done, free }` for the shell,
  which prints it beside the lesson-path position ("LESSON 8/10 · HARM 3/8"). `watchLessonPosition(fn)`,
  `lessonPosition()` and `clearLessonPosition()` are that hook; a page without a picker can publish a count with
  `publishLessonPosition(owner, pos)` (the RWR quiz: "RWR QUIZ 4/10"); the shell imports only this module, never page code.
  **Call `destroy()` in unmount.**

Pure rules, exported for tests and pages: `lessonHref(route, base, set, drop?)` (drops `ac`, `shot`, `t`, `progress`
and `drop`; `null` in `set` deletes), `changedParams(a, b)`, `onlyChanged(prev, next, keys)` (what a page's
`update` checks before applying in place), `pickerPosition(items, value)`, `rovingTarget(disabled, from, key)`,
`positionText(pos)`.

```ts
let urlParams = new URLSearchParams(ctx.params);
const link = (id: LessonId) => lessonHref('cas', urlParams, { lesson: id });
const picker = lessonPicker<LessonId>({ id: 'cas-lessons', topic: 'CAS', header: false, value: lesson, href: link,
  items: ORDER.map(id => ({ id, label: LESSONS[id].short, title: LESSONS[id].title })),
  isDone: id => ctx.app.getProgress(progressKey(id)) === true });
bag.add(() => picker.destroy());
bag.add(ctx.app.subscribe((_, what) => { if (what === 'progress') picker.refresh(); }));
applyParams = next => {             // the page's update(params)
  if (!onlyChanged(urlParams, next, ['lesson', 'shot'])) return false;   // anything else: remount
  urlParams = new URLSearchParams(next);
  lesson = parseLesson(next.get('lesson')); restart();                    // restart() calls picker.set(lesson)
  return true;
};
```

## Panels (`panels.ts`)

| Factory | Returns | Notes |
|---|---|---|
| `consolePanel({ title, id?, actions?, children?, dense?, fasteners? = true, class? })` | `{ el, body, setTitle }` | Painted side-console panel: placard title row (white on grey, black on turquoise), quarter-turn fasteners in the corners. Append more content to `body`. |
| `disclosure({ title, content, open?, id? })` | `HTMLDetailsElement` | Native `<details>` for secondary controls or explanation. Keyboard and disclosure state come from the browser; it owns no listeners and needs no cleanup. |
| `screenBezel({ label, id?, content?, corners?: { tl?, tr?, bl?, br? }, aspect?, status?, footer?, enlarge?, class? })` | `{ el, glass, setCorner(c, content), setLabel, setStatus }` | Black-glass display in a dark frame with a placard label (`'VSD'`, `'СПО-15'`) and optional status at the right of the label row. `content` (a `<canvas>` or an element with class `ui-fill`) is stretched to fill `glass`. `aspect` (CSS, e.g. `'4 / 3'`, `'1'`) fixes the glass shape; without it the container must give the glass a height. Corner readouts are phosphor mono text, `white-space: pre` (use `\n` for two lines). A bezel with an `aspect` inside a lab has an **Enlarge** button at the right of its head (`enlarge.ts`; `enlarge: false` leaves it out): the same element moves over the 3D view and the strip, Escape or the button puts it back, and page keys keep working. |
| `coachBox({ id?, title? = 'NOW', text?, why?, tone? })` | `{ el, set(text, why?, tone?), setTone(t), setTitle(text) }` | "What to do now + why". `role=status`, polite live region. Pass strings: `set()` skips identical text, and the lamp blinks once when the advice changes. Tone colours the bar and lamp: `caution`, `warning`, `ok`, `hi`, `dim` (default = lit-button colour). |
| `checklist({ id?, steps: { id?, text, keys?, note? }[], done? })` | `{ el, setDone(step, done = true), isDone, setCurrent(step\|null), reset(), doneCount, total }` | Steps by id or index. Done = lit square with a tick (and "(done)" for screen readers); current = highlighted, `aria-current="step"`. |
| `eventLog({ id?, max? = 40, title?, live? = false, empty? })` | `{ el, push(text, { t?, tone? }), clear(), size }` | Mono phosphor log, newest first, capped. `t` = sim seconds shown `mm:ss`. `live: true` announces lines (off by default: sim logs are chatty). Height via CSS `--log-h` (default 11.5em). |
| `readouts({ id?, rows: { id, label, value?, unit?, title? }[], variant?: 'panel'\|'glass', columns?: 1\|2 })` | `{ el, set(id, value, unit?), setTone(id, tone\|null), row(id) }` | Label/value rows with tabular numbers. `set` is cheap when unchanged; still throttle to ~10 Hz. `glass` = phosphor digits in a black window (tones colour the digits); `panel` tones show a lamp dot. |
| `callout({ kind: 'simplified'\|'dcs'\|'real'\|'note', title?, body, id? })` | `HTMLElement` | "Simplified here" (dashed), "In DCS" (dark bar), "Real jet" (double bar), or your own title. |
| `lamp({ label, tone?: 'caution'\|'warning'\|'ok'\|'hi'\|'advisory', state?, id?, title? })` | `{ el, state, set('off'\|'on'\|'flash'\|boolean) }` | Annunciator legend (LOCK, LAUNCH, ПР, SHOOT). `flash` blinks at 2 Hz, steady under reduced motion. `advisory` uses the lit-button colour. |
| `modal({ title, body?, actions?: { label, onClick?, primary?, keys?, id?, closes? = true }[], id?, within?, dismissable? = true, tone?, onClose?, open?, class? })` | `{ el, dialog, body, isOpen, open(), close(), setTitle, setBody, setTone, destroy() }` | Result overlay. Focus goes to the primary action, Tab is trapped, Escape / backdrop / × close (when dismissable), focus returns to where the keyboard left it (`restorableFocus`: a control reached with Tab, or a text field); a button the user clicked is not refocused, so after closing, Space and Enter go to the page. `within: lab.view` covers only the 3D viewport. `tone` shows a lamp by the title. **Call `destroy()` in unmount.** |
| `toast(text, { tone?, ms? = 3200, within? })` | `dismiss()` | Bottom-centre status line with a lamp; max 4 stacked. `ms: 0` stays until dismissed. `clearToasts(within?)` removes all. |
| `dataTable({ columns: { key, label, cell?, num?, mono? }[], rows, caption?, id?, highlight? })` | `HTMLElement` | Scrolls sideways inside its own box on narrow screens (never the page). `num` = right-aligned tabular; `highlight(row)` tints a row (e.g. the selected jet). |

Type: `Tone = 'caution' | 'warning' | 'ok' | 'hi' | 'dim'`.

## Layout (`layout.ts`)

### `labLayout({ viewport, console, strip?, instruments?, header?, id?, mobileOrder?, mobileTabs?, mobileActions?, class? })`
→ `{ el, view, console, strip, overlay(corner, ...children), focus(panel), destroy() }`

One-screen tool. Desktop (> 900 px): compact header + 3D viewport + display strip on the left, the
side console full height on the right (it scrolls internally; the page does not). Its height uses the
shell's measured `--shell-h` so the contextual navigation cannot clip the bottom. ≤ 900 px without
tabs: one column — header, viewport (4:3, ≤ 62vh), strip, console (`mobileOrder: 'console-first'`
swaps the last two). No horizontal page scroll at 390 px.

`mobileTabs: true` replaces the phone stack with accessible World / Displays / Controls tabs while
leaving the desktop grid unchanged. World is selected first. Arrow keys, Home and End move and
activate tabs without reaching page-level flight or radar key bindings;
`focus('world'|'displays'|'controls')` selects one programmatically. Hidden panes stay
mounted, so switching does not recreate or reset the simulation. The selected pane fills the space
between the page header, tabs and actions; Displays and Controls scroll inside that space.
`mobileActions` renders an optional
phone-only sticky bottom action bar. Its controls wrap when needed, preserve a 44 px touch target and
include the device safe-area inset. **Call `destroy()` in unmount when `mobileTabs` is enabled** to
remove the media-query listener and ResizeObserver. Layouts without `mobileTabs` install neither.

- `viewport`: your 3D container (give it to `Stage`). It gets class `ui-fill` and fills the area.
- `instruments`: the display the lesson is read from, in a column beside the 3D view (`--lab-main-w`, default
  `clamp(18.125rem, min(26vw, 44vh), 40rem)`: a 340 px radar at 1440x900, 299 px at 1280x800). The first bezel takes the
  column's width, a second one the height that is left, anything else its own height. Needs a `strip`; up to 900 px the
  column's content comes first in the strip. TWS, Radar, Defense and Sortie use it.
- `strip`: screen bezels (with `aspect`) sized to the strip height (`--lab-strip-h`,
  `clamp(13.125rem, 31vh, 20rem)`; on tall windows, 1150 px and up, `clamp(13.125rem, 34vh, 31.25rem)`; on ultra-wide
  windows, 21:10 and wider, `clamp(13.125rem, 38vh, 32.5rem)`, so true-aspect displays grow into the width), plus optional data blocks. For readouts in the strip wrap them in
  `h('div', { class: 'ui-strip-block' }, placard('Own ship'), readouts(...).el)` rather than a nested
  console panel. Do not give strip bezels a `footer` (their glass height is computed without one).
  **A strip bezel with an `aspect` keeps it**: on desktop it grows no wider than its glass (`max-width:
  max-content`, so a page `flex-grow` only adds room around it), and its content (canvas or `.ui-fill`) is
  letterboxed to the declared aspect whatever shape the glass ends up (the glass is a size container). A TV, pod or
  HUD picture drawn over the whole canvas is therefore never stretched; give spare strip width to data blocks.
- `header`: `{ title, lede?, meta?, actions? }` rendered compact (title in Russo One).
- `overlay('tl'|'tr'|'bl'|'br', ...)`: controls over a viewport corner (camera selector, layer chips).
- Ultra-wide windows (> 900 px): the lab is centred and capped at the console plus a 3D view of
  `--lab-view-aspect` (default 2.6) times the view's estimated height, so the view does not become a slit on a
  2560 × 1080 or 3440 × 1440 window; 16:9 and 16:10 windows stay full width. The Stage caps the horizontal field of
  view as well (`docs/api/render.md`, "Wide viewports"). The top bar and the lesson row keep their full-bleed paint but
  line their content up with the centred lab: the shell measures the mounted `.ui-lab` (`--chrome-inset`), and pages
  without a lab use the default lab's width.
- Big monitors (2200 px and wider): a console that would scroll is balanced over two columns (`has-wide-console`),
  decided when the page opens and on a window resize, not when a fold-out opens.
- Page CSS overrides: `--lab-console-w` (one column; default `clamp(18.75rem, 27vw, 23.75rem)`), `--lab-strip-h`, `--lab-view-aspect`.
  A `--lab-strip-h` that is not a length (the Sortie debrief's `auto`) must set `--lab-strip-est` to one as well,
  or the ultra-wide cap is invalid and the lab jumps to full width (`src/styles/labStrip.test.ts` checks this).

### `docLayout({ title, lede?, meta?, actions?, sections?, content?, toc?, tocTitle?, tocLabel?, tocHeader?, side?, onCurrent?, id?, class? })`
→ `{ el, main, toc, links, go(id, { smooth?, focus?, scroll? }?), current(), refresh(), destroy() }`

Reading page: page title, 65ch prose measure (`.ui-prose`) and a contents `nav` that marks the section in view
(`aria-current="true"`). `sections: { id, title, content }[]` renders `<section id>` with an `h2` each and lists
them; or pass your own `content` and `toc`. Tables, splits and bezels may use the full column width.

- `tocTitle` is the visible placard (default 'Contents'); `tocLabel` the nav's accessible name when the placard is
  terse ('Reference sections'). `tocHeader` goes inside the contents panel, under its placard.
- `side` (a search box) goes above the contents, outside the nav landmark. With it, wide screens get one sticky side
  column under the top bar; at ≤ 1000 px the side content stays above the text and the contents become one sticky
  row under the top bar that scrolls sideways (the current link is kept in view, the hidden edge fades). Without
  `side`, the contents panel is sticky on wide screens and a wrapped list on top when narrow.
- The current section is the last shown one whose top has passed the probe line: the section's CSS
  `scroll-margin-top`, which the side layout sets to `--doc-jump-top` (the top bar's measured height,
  `--shell-sticky-h`, plus the contents row when narrow). At the end of the page a short last section counts once
  its heading is on screen. The rule is the pure `sectionInView(tops, probe, { height, atEnd })`.
- `go(id)` scrolls a section under the sticky chrome, focuses its heading (`focus: false` to keep focus) and holds it
  current until the reader scrolls on (wheel, touch, a key, a pointer, or a scroll away from where the jump came to
  rest), so a jump near the end of the page stays marked. `scroll: false` only marks it (a screenshot pre-roll).
- `onCurrent(id)` fires when the current section changes: sync a URL parameter from it.
- `refresh()` after the page changed: contents links of sections with `hidden` set are hidden, and the current
  section is recomputed. `links` maps each section id to its contents button (count badges) without querying kit
  markup.
- **Call `destroy()` in unmount** (it removes the scroll, resize and input listeners).

### `split({ items, columns?, stackBelow?: 480 | 620 | 760 = 480, id?, class? })` → `HTMLElement`
Side-by-side displays (radar + RWR bezels) that stack when *their own box* is narrower than
`stackBelow` (container query), so it works inside a console, a doc column or a full page.

### `pageHeader({ title, lede?, actions?, meta?, compact? })` → `HTMLElement`
The page title in the display face (the only place Russo One is used), with a lede.

## Keyboard (`keys.ts`)

### `bindKeys(map, target = window, { strictSides?, enabled? }?)` → `unbind()`

```ts
const unbind = bindKeys({
  'RAlt+I': () => world.setRadarMode(me.id, mode === 'tws' ? 'rws' : 'tws'),
  'Enter': () => designateUnderCursor(),
  'Backspace': () => world.unlock(me.id),
  'RCtrl+= / RCtrl+−': e => zoom(e.code === 'Equal' ? +1 : -1),       // alternatives
  ';': { down: () => slew.up = 1, up: () => slew.up = 0 },              // hold to slew
  'RShift+; / RShift+.': { down: e => tilt(e.code === 'Semicolon' ? 1 : -1), repeat: true },
  'Space': { down: () => world.launch(me.id), inModal: false },
}, window, { enabled: () => !paused });
// unmount(): unbind();
```

- **Chord syntax** (case-insensitive, spaces around `+` ignored): modifiers `LAlt RAlt Alt LCtrl
  RCtrl Ctrl LShift RShift Shift LWin RWin`; keys `A–Z 0–9 F1–F24 ; , . / = - + [ ] ' \` ` and
  `Space Enter Backspace Tab Esc Insert Delete Home End PageUp PageDown Up Down Left Right Num0–Num9
  Num. Num+ Num- Num* Num/ NumEnter`, or a lone modifier (`'LShift'`). Unicode minus `−` and
  bracket-dash notation `[RAlt-I]` are accepted. Alternatives: `' / '`, `' or '`, `' and '`
  (spaces required, so `'RShift+/'` is one chord).
- Matches `KeyboardEvent.code` (physical key, like DCS), so it works on any layout and with macOS
  Option (Option+I types `ˆ` but is still `KeyI`). AltGr on Windows counts as RAlt.
- **Modifier sides**: exact side wins; with `strictSides: false` (default) `LAlt+I` also fires
  `'RAlt+I'` unless `'LAlt+I'` is bound too. Modifiers not in the chord must be up (`'I'` does not
  fire on Shift+I; nothing fires with Cmd/Win held unless the chord says `Win`).
- Per binding: `down`, `up` (also called with no event if the window loses focus while held),
  `repeat` (default false: one call per press), `preventDefault` (default true), `inInputs`,
  `inModal` (both default false).
- Ignored: typing in text fields and selects (except a select the user just picked from with the mouse:
  page keys such as Space to start work again once its list has closed, that is after a `change`, a second click
  on it, Enter or Escape on it, or a click on one of its options; until then Firefox delivers the list's Enter and
  type-ahead letters to the page, and they stay with the select); keys inside an `aria-modal` dialog; Enter/Space on a control the
  user reached **by keyboard** (it activates the control) — but a control the user just **clicked**
  does not swallow Enter/Space, so "click TWS, then Enter to designate" works; arrow keys inside
  sliders and menus, and inside radio groups, tab lists and selects reached by keyboard. A segment, tab
  or select the user just **clicked** gives a bound arrow key to the page ("click the Chase camera, then the
  arrows still fly"); `pageBinds(e)` tells `segmented` and `tabs` whether a live map binds the key.
- **Pointer focus is one document-wide state** (keys.ts, capture listeners on the document), read by every key map,
  by `segmented` / `tabs` and by the shell, so a page that mounts after the click still knows. It holds the control
  the user last pressed with a pointer (while focus stays in it) and the radio group or tab list they entered with a
  pointer. The group state belongs to the group element: it survives `setOptions` rebuilding the caps and focus
  moves between caps (End on a clicked segment, then Left still flies), and ends when focus leaves the group.
  Both are taken from the pointerdown, since Safari and Firefox on macOS do not focus a button on click, and both
  end when Tab moves focus: tabbing into a group the user clicked earlier is a keyboard entry with arrow navigation.
  `pressedByPointer(el)` and `enteredByPointer(group)` read it; `trackArrowGroup(root)` makes a custom arrow-key
  group (not `role=radiogroup` / `tablist`) behave the same way.
- **Restoring focus after a re-render**: only when `focusedByKeyboard(el)` (Tab put focus there and the ring shows).
  `:focus-visible` alone is not enough: Chrome rings a clicked link after the next key press. The shell's lesson
  path row lets a clicked link's focus go on every re-render, route changes included, so on the new page Enter and
  Space start the lesson instead of following the link; a keyboard user keeps their place in the row.
- **Controls that remount the page** (the shell's jet picker and units button) call `releasePointerFocus(el)`: used
  with the mouse, focus goes back to the page, so Space starts at once and an unbound arrow cannot step the picker to
  another jet; used with the keyboard, focus stays (keep arrowing through jets).
- **First binding wins**: a handled key is `preventDefault`ed and later `bindKeys` maps skip events
  that are already `defaultPrevented`. Keep one map per page.

### Display and parsing
- `kbd(keys)` → `<span class="ui-keys">` with `<kbd>` pieces: `'RAlt+I'` → `[RAlt] + [I]`. Handles
  alternatives (`'RCtrl+= / RCtrl+−'`), sequences (`'RShift + ; , . /'`) and prose (`'unbound'`,
  `'Backspace (medium confidence)'`) as muted text. Modifier caps have a tooltip ("Right Alt
  (Option on a Mac)"). Feed it `PROCEDURES[ac].binds[i].keys` directly.
- `keyHint({ label, keys, note?, id? })` → a "label ........ [keys]" row for key maps.
- `parseChord(s)` → `Chord | null`; `parseKeyList(s)` → `Chord[]`; `splitAlternatives(s)`;
  `chordText(s)` → `'RAlt + I'`; `ariaShortcut(s)` → `'Alt+I'`; `matchChord(chord, event, heldCodes)`
  → `0 | 1 | 2`; `isTextField(target)`; `isModifierCode(code)`.
  Use `parseKeyList(bind.keys).length > 0` to test whether a data string is bindable.

## Radio (`radioMenu.ts`, `radioLog.ts`)

The DCS comms menu and radio subtitles for the CAS / JTAC pages. Game-level only: the list looks and
behaves as the player sees it (docs/research/cas-jtac.md, sections 1 and 4).

### `radioMenu({ id, title?, root, onSelect, onClose? })`
→ `{ el, toggleEl, open({ focus? }?), close(), toggle(), isOpen(), back(), path(), refresh(), select(n), handleKey(chord), destroy() }`

- `root: () => CommsMenuNode[]` is called on every render, so the page rebuilds items from JTAC state;
  call `refresh()` after a state change (the open submenu is kept while its label still exists).
- Rows read `F1. Wingman...`: numbered by position from F1 unless `fkey` pins the number (F4 JTACs, F10
  Other). Submenus get `...`. Submenus add F11 "Previous menu" (wording not verified, tagged) and every
  list adds F12 "Exit", unless an item pins 11 or 12. `disabled` rows are dimmed and ignored; a leaf with
  no `action` counts as disabled. `unverified` rows carry a "not verified" tag (text, not colour only).
- Selecting a submenu descends; a leaf closes the menu, then calls `onSelect(action, path)` with the labels
  from the root list to the leaf (DCS closes the menu after sending). Reopening starts at the root list.
- `el` is the panel (hidden while closed; place it with `lab.overlay('tl', menu.el)`). `toggleEl` is a
  "Radio \" cap for touch users: place it anywhere; a click opens the menu and focuses the first item.
- Rows are real `<button role="menuitem">` in a `role="menu"`; arrows / Home / End move focus, Esc closes
  (focus returns to the toggle when the keyboard opened the menu: Enter on a tabbed-to toggle, or `\`), Left or
  Backspace go back. Opened with a click, closing leaves focus with the page, so Space is the trigger again and does
  not press the toggle. One polite status line announces open, submenu and close only.
- The widget binds no keys. `handleKey(chord)` returns true when consumed: `\` toggles; while open,
  `F1`..`F12` pick by number (F11 back and F12 exit unless pinned), digits `1`..`9`, `0` and `Num1`..`Num0`
  alias F1..F10, `Esc` closes. While open every F-key and digit is consumed, even an empty number, as in
  DCS. Modified chords (`RAlt+1`) are never consumed. Closed, only `\` is consumed.
- Browsers keep F5 (reload), F11 (full screen), F12 (developer tools) and sometimes F1 (help); some
  cannot be cancelled. The digit aliases are the reliable path; lesson text should name both
  ("F4 (or 4)").
- `radioMenuRows(nodes, atRoot)` and `radioMenuKey(chord)` are the pure rules, exported for tests.

### `radioMenuKeys(menu, { fallback?, enabled? }?)` → `KeyMap`

Spread it into the page's single `bindKeys` map. It binds `\`, `Esc`, `F1`..`F12`, `0`..`9` and
`Num0`..`Num9` with `preventDefault: false`: the browser default is cancelled only when the menu consumed
the key, so F5 still reloads while the menu is closed. `bindKeys` has no way for a binding to decline, so
**do not bind these chords elsewhere in the same map**: give the page's own handlers for them in
`fallback` (called when the menu did not consume the key; call `e.preventDefault()` there yourself if
needed). `enabled` turns the whole set off (for example while a lesson hides the radio).

```ts
const menu = radioMenu({ id: 'cas-radio', root: () => jtacMenu(state), onSelect: (action) => jtac.send(action) });
const subs = radioLog({ id: 'cas-subs' });
lab.overlay('tl', menu.el); lab.overlay('bl', subs.el);
console.append(menu.toggleEl, subs.historyEl);
bag.add(bindKeys({
  ...radioMenuKeys(menu, { fallback: { 'Esc': () => pause() } }),
  'RAlt+I': () => cycleView(),
}));
bag.add(menu.destroy); bag.add(subs.destroy);
// in the frame loop: subs.tick(world.time); after a JTAC state change: menu.refresh();
```

### `withRadioMenuKeys(menu, keys, { fallback?, enabled? }?)` → `KeyMap`

The page's own key map merged with `radioMenuKeys`: every page chord the menu also uses (a digit such as the
Su-25T master modes `1` / `7` / `8`, an F-key, `Esc`) moves into the fallback, so it still works while the
menu is closed, and the menu owns it while open. A chord written with alternatives (`'7 / 8'`) passes
through unchanged. An explicit `fallback` wins over a page key on the same chord.
`bag.add(bindKeys(withRadioMenuKeys(menu, cockpit.keys, { fallback: cmsKeys })))`.

### `radioLog({ id, max? = 3, ttlS? = 8, historyMax? = 100, historyLabel? })`
→ `{ el, historyEl, push({ from, text, t?, tone?, unverified? }), tick(nowS), clear(), visible, size, destroy() }`

- `el`: subtitle overlay with the last `max` calls, oldest on top, `from: text` ("Axeman 11: Continue",
  "You: Ready to copy"). Hidden when empty. It is the one `aria-live="polite"` region.
- No timers: `tick(nowS)` in sim seconds fades a line in its last second and removes it at `ttlS`, so a
  paused sim keeps its subtitles. `t` defaults to the last tick time. A clock that goes back (restarted
  scenario) removes older lines. `radioLineState(age, ttl)` is the pure rule. `clear()` empties both lists and
  resets the clock to 0, so a restarted scenario's first call shows even before its first `tick`.
- `historyEl`: the full transcript, newest first, `mm:ss` stamped, capped at `historyMax`; put it in a
  console panel if the page wants one (height via `--log-h`).
- `unverified: true` tags the line "simplified" (wording not verified against the game, rule 2).
- `destroy()` detaches both elements.

CSS classes: `.ui-radio`, `__title`, `__list`, `__item` (`.is-disabled`, `.is-nav`), `__key`, `__label`,
`__nv`; `.ui-radio-toggle`; `.ui-radio-log`, `__line` (`.is-fading`, tones), `__from`, `__text`, `__nv`,
`__history`, `__row`, `__t`.

## DOM helpers (`dom.ts`)

`h(tag, attrs, ...children)` (unchanged contract), `append`, `setText`, `$`, `$$`, plus:
- `on(target, type, fn, opts?)` → `off()`.
- `cleanup()` → `{ add(fn), on(target, type, fn, opts?), dispose() }`: collect everything a page
  must undo; `dispose()` runs in reverse, logs errors, is safe to call twice.
- `setAttr(el, name, value | null)` (cheap when unchanged), `clear(el)`, `srOnly(text)`, `cx(...classes)`.
- Jet names never wrap at their hyphen: `append` (so every `h()` string child) and `setText` put each
  hyphenated jet designation ("Su-27", "MiG-29S", "F/A-18C", "Flanker-B", plural and variant suffixes
  included) in a `span.jet-name` (`white-space: nowrap`, `base.css`). A no-break hyphen would fall back to
  another font. Option, textarea, title and non-HTML parents keep plain text. Helpers in `jetName.ts`:
  `jetName(s)` (one span), `proseNodes(text)`, `jetNameParts(text)` (pure split, `null` when no jet).
  Strings assigned with `textContent` directly bypass this.

---

## Example: a lab page skeleton

```ts
import type { Page, PageFactory } from '../../app/page';
import { h, cleanup, labLayout, consolePanel, screenBezel, segmented, slider, coachBox, checklist,
         eventLog, readouts, callout, placard, bindKeys } from '../../ui';

const factory: PageFactory = (): Page => {
  const bag = cleanup();
  return {
    mount(ctx) {
      const spec = ctx.app.spec;
      const view3d = h('div');
      const radarCanvas = h('canvas');
      const mode = segmented({ id: 'tws-mode', label: 'Radar mode', value: 'rws', fill: true,
        options: spec.radar.modes.filter(m => m !== 'off').map(m => ({ value: m, label: spec.radar.modeLabels[m] ?? m.toUpperCase() })),
        onChange: m => world.setRadarMode(me.id, m) });
      const range = slider({ id: 'tws-range', label: 'Display range', min: 10, max: 160, step: 10, value: 80,
        unit: ctx.app.units === 'metric' ? 'km' : 'nm' });
      const coach = coachBox({ text: 'Find the bandits: search in RWS at 80.' });
      const steps = checklist({ steps: [{ id: 'tws', text: 'Switch to TWS', keys: 'RAlt+I' }, { id: 'desig', text: 'Designate', keys: 'Enter' }] });
      const log = eventLog({ max: 30 });
      const own = readouts({ rows: [{ id: 'alt', label: 'Altitude' }, { id: 'spd', label: 'Speed' }] });
      const radar = screenBezel({ label: 'VSD', aspect: '4 / 3', content: radarCanvas });

      const lab = labLayout({
        header: { title: 'Track while scan', meta: `${spec.short} · ${spec.radar.name}` },
        viewport: view3d,
        strip: [radar.el, h('div', { class: 'ui-strip-block' }, placard('Own ship'), own.el)],
        console: [
          consolePanel({ title: 'Lesson', children: [coach.el, steps.el, log.el] }).el,
          consolePanel({ title: 'Radar', children: [mode.el, range.el] }).el,
          callout({ kind: 'simplified', body: 'One brick per sweep; no PRF modelling.' }),
        ],
      });
      ctx.root.append(lab.el);
      bag.add(bindKeys({ 'RAlt+I': () => mode.set(mode.value === 'tws' ? 'rws' : 'tws', true) }));
      // Stage in view3d, RadarDisplay on radarCanvas; bag.add(() => stage.dispose()) ...
    },
    unmount() { bag.dispose(); },
  };
};
export default factory;
```

## Gotchas

- **Hash routing**: never use `<a href="#section">` for in-page links (it navigates the router).
  `docLayout` contents are buttons calling `go(id)`.
- **Headless Chrome never lays out narrower than 500 CSS px.** For widths under 500, `scripts/shot.sh`
  hosts the page in `sandbox/frame.html` at the real width and crops, so
  `scripts/shot.sh '/sandbox/ui.html?skin=ru' out.png 390 2400` is a true 390 layout.
- The 3D viewport background before WebGL draws is `--sky-top`; the lab page must not scroll on
  desktop, so keep console content in the console (it scrolls) rather than under the layout.
- Bezel content that is not a `<canvas>` needs class `ui-fill` to be stretched.
- **`hidden` always hides.** `components.css` has `[hidden] { display: none !important }`, so
  `el.hidden = true` works on caps and other flex/grid components (no page-local rule needed).
- `coachBox.set` and `readouts.set` compare strings: build the string, don't pass new nodes every frame.
- Canvas / WebGL colours: read `readTheme()` from `src/ui/theme.ts`, never CSS vars directly.
- `base.css` sets `body { color: var(--panel-ink) }`, which is near-black in the Soviet skin; text
  placed straight on the page background needs a surface (`labLayout`, `docLayout`, `consolePanel`,
  `.ui-surface`) or `color: var(--s-ink)`.

### Slider zone bands

`zones?: SliderZones` and `setZones(zones | null)` add or remove decorative bands below the native
range input. All values use the slider's own units. `bands` contain `{ from, to, tone }`, where tone
is `hatched`, `solid`, or `outline`; `marks` contain `{ value, label, cue?, priority? }`. A cue draws a
vertical line through the band. Higher-priority labels survive when boundaries are crowded; their
cue lines remain visible. `exact: true` adds a dashed outline for calculated results.

Bands clip to the current min/max; out-of-range marks are omitted. `setRange` recomputes placement,
and unchanged `setZones` calls skip DOM rebuilding. The native input, focus, keyboard controls and
readout remain intact. Zones are `aria-hidden` decoration: supply a textual explanation of their
meaning beside the slider, as Missile Lab does with its launch-zone summary.
