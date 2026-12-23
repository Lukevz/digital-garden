# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## The card deck (branch `TUI-Noir`)

⚠️ **On this branch `/` is the card deck, not the paper site.** It is a rebuild from
Luke's design canvas ("lukevz.com homepage concept", page 2, **Gradient TUI**): seven dark
cards in a stack, dealt off the top one at a time. The paper site is unchanged but moved to
**`/paper.html`**; wherever the rest of this file says `index.html` or "the landing page", it
means that file.

- `index.html` (the cards, static markup), `deck.css`, `js/deck.js`, `js/light.js`. No build, no framework.
  Case studies are `content/work.json`; the Writing overlay's list is `content/hey-world.json`
  (hand-kept, links out to HEY World). Fonts are self-hosted in `fonts/deck/`.
- **Routes:** a hash per card (`#about` … `#contact`), `#work/<slug>`, `#writing`, and
  `#chat` (not an overlay: the hero, with the cursor in the question box; Cmd+K goes there).
  Paper-site hashes (`#photos`, `#writing/<slug>`, `#bookshelf` …) are sent on to
  `/paper.html` by `toPaper()`, inline in the head: the vault and the chat hand those out.
- **1rem is 10px of the 1440 x 900 design**, and the root font-size scales with the window
  at 1240px and up (floor 8.2px, then cards scroll inside themselves). Below that the same
  markup flows in one column, still in cards.
- **Phones are one column of boxes** (under 760px, or on their side: `max-height: 500px`).
  The hero box (mark, words, portrait fading up out of its bottom edge), the three tiles
  (always open, their chips resting where the desk's hover leaves them), then each section as
  a rounded `--card` box, on a page that scrolls; the scroll sets the hash. **The chat is
  the top-right button**: `.m-burger` opens Ask Luke as a full-screen sheet (`.ask-slot`,
  pinned to the visual viewport by `syncChatViewport()`) and turns into an X; the sheet also
  carries `.ask-nav`, a row of links to the sections, Writing, Bookshelf and Resume, so
  nothing the old menu held is lost. ⚠️ One button, two jobs: under `flat` it is the chat,
  between 760 and 1039px it still opens `#m-menu` (the section list), and tablets keep their
  inline chat card; only phones got the stacked boxes. The media query is in both deck.css
  ("Phones") and deck.js (`flat`); change them together. Desktop positions are all in the one
  `min-width: 1240px` block. The older phone chrome (a chat bar pinned on top, a `.chips`
  strip, an EXPAND toggle) is gone.
- **The scroll drives the deck; it doesn't trigger it.** `pos` in js/deck.js is a fractional
  card number that follows the wheel or finger, `pose()` draws it (squared, so a card
  accelerates as it leaves), and it squares up to a card when the scrolling stops. Triggered
  one-card-per-flick was tried and dropped. At rest `data-pos` (`0 1 2 rest past`) and
  deck.css hold the cards; `PLACES` in the script has to match those rules.
- `inert` goes on `.card-in`, not `.card`, so a waiting card can
  still be clicked.
- **Selected work is expanding panels** (deck.css "Expanding panels", js/deck.js "The work
  panels"): `.cases` holds up to FOUR `.case` links. On the desk they sit side by side, one
  `data-open` (the first at load) and the rest folded to a number and a vertical `.case-tab`;
  a mouse over one or focus opens it, and a TAP on a folded one opens it instead of following
  the link (decided at `pointerdown`, because the tap's own focus opens it first). Under 1240px
  they are plain cards in a column, all open. A fourth case widens the open one
  (`:has(>.case:nth-child(4))`). It replaced three terminal tiles that typed themselves; five
  other non-terminal lockups were prototyped and passed over (stat cards, editorial index,
  bento, timeline). The case text in `index.html` is hand-kept beside `content/work.json`.
- ⚠️ Arrows and box-drawing come from tiny `*-Glyphs.woff2` subsets. A new symbol needs a
  new subset, or it falls back to a system font.
- **The light** (`js/light.js`, `#light`) is ONE WebGL canvas over the whole desk, cards
  included, on `mix-blend-mode: screen`: slanted bands wavering like water, bent near the top
  card's edge (`--lens` deep). Reduced motion gets one still frame; no WebGL, the CSS beams.
  The light is COLOURED: its main bands take the top card's brand colour (the paper site's
  seven, one per card, blended in OKLab as `deckpos` from js/deck.js moves), the two side bands
  wander round the palette, and angle, band positions, brightness and hue drift on minute-long
  periods from a per-visit random seed. Colour lives only in the light: the grounds stay neutral
  (a per-card text accent was mocked up and passed over). It stops drawing under an overlay.
- **Reading pages are plain.** The overlays (case study, writing, resume) are the flat `--ground`
  with no beams, blobs or light, and a neutral glass bar; that was asked for. The one exception,
  also asked for: the case study has a faint dot grid (`--dots` on `.over--case`).
- **The case study is a canvas on the desk** (js/deck.js, "Case studies"): free pan (wheel,
  trackpad, drag) and zoom (pinch, Cmd/Ctrl + wheel, Safari `gesture*`, `+` `-`, `0` refits),
  bounded by `ZOOM` (x the scale that fits the board) and kept from losing the board. `cam` is
  the one camera; `place()` writes the world's transform AND the view's background size and
  position, so the dots pan and zoom with it without an infinite element. The left sidebar is
  Figma's Pages / Layers: pages are `STEPS`, layers the panels on that page and what's inside
  them (`paintLayers()`); a layer zooms to its element (`frameEl()`, from offsets, never a rect
  mid-transition; capped at 1.25x) and outlines it (`.is-sel`; hover `.is-hl`). Under 1240px the
  pages are a bar along the bottom and the column scrolls. The panels ("artboards") are opaque.
- **Glass:** deck.js appends a `.rim` (a masked, swaying conic gradient) to every `.card` and
  `.glass`. Corners are near square (`--edge-r`) on purpose; a rounded version was passed over.
- **The dock** is bare icons down the left margin, opposite the card numbers, names on hover;
  under 1240px a bar along the bottom. A text line and a glass pill were the rejected options.
- **Ask Luke** is a window on the hero (`.ask`), kept simple on purpose. It talks to `api/chat.js` (Turnstile and all; transport from v2's chat).
- **Slash commands** (js/deck.js, "Slash commands"): typed in the chat box, run in the page with no
  API call (the token ceiling), except `PROMPTS` (`/hot-take` `/roast` `/eli5` `/advice`), canned
  questions sent like typed ones. `/help` lists the everyday ones, `/help --all` the easter eggs
  (`/bolt`, `/coffee`, `/sudo hire luke`, `/exit`; `rm -rf` is caught too). `/lights` drives
  `window.deckLight` in js/light.js. The three starting suggestions are plain prompts (`.try`), NOT
  commands; `/help` rows are `.cmd`. Typing `/` opens `#slash`, a filtered popup of the same
  `COMMANDS` + prompts over the box (arrows, Enter runs, Tab completes, Escape closes only it). Output lines are `.o-line` (`.out` is the outcome card).
  ⚠️ The log's JetBrains Mono subset has ↑↓→↗ and ─│└├ but no ♥ › …
- **Bolt Jr** is the chat's mascot (js/deck.js and deck.css, "Bolt Jr"): a 16 × 10 pixel robot
  head drawn as SVG rects (no font, so no glyph subset), ONE element in `.ask-head`, outside the
  scrolling log. Before the first question the lockup (Bolt, "Ask Luke", the description) is
  centred and big with the three suggestions as buttons under it; `.ask.is-asked` (a `.you` line
  in the log) folds it into a small header, Bolt gliding there, and `/clear` brings it back.
  `.ask` is a size container (`ask`), so a short panel (phone keyboard up) gets a smaller lockup.
  Picked from "Chat hero lockup iterations" (B, centre stage). It used to hop into the gutter of whichever line was
  talking; the log has no line numbers any more either. The WAIT is a second, small Bolt Jr
  (`.bolt--sm`) inline before "Thinking" in the reply line, showing `think` then `search`
  ("Searching my notes"); the big one stays `idle` meanwhile. Its visor is the state: `idle`, `think` (until the first token), `search` (a bar sweeps the
  visor; the server sent `{status:"searching"}`), `talk` (streaming), `happy` (1.8s after an
  answer), `error` (6s). The options it was picked from, plus faces for states still unwired (no
  note covers it, token ceiling), are in the "Ask Luke mascot options" canvas.
- ⚠️ **`api/chat.js` opens the stream before the answer now.** A search round sends
  `{status:"searching"}`, which opens the SSE headers, so the local-Qwen-to-Gemini fallback keys
  off `answering` (an answer token went out), not `sseOpen`. A failure after the headers are out
  goes down the stream as `{error:{status}}` (`fail()`), which the deck reads like an HTTP error.
  ⚠️ `rich()` replaces a line's children, so a reply's text lives in its own span beside the bot.
- **The chat warms up before the first question** (api/chat.js "warm-up", js/deck.js "Warming up").
  At landing the page POSTs `{mode:"warm"}`: it wakes the function, parses the index and has the
  local model cache the system prompt + tools (one token, at most once a minute across all
  visitors, never Gemini). The reply says whether the visitor still needs a Turnstile pass; if so
  the first pointer-over, focus or keystroke in the window solves it and a second warm sets the
  cookie, so the question is not bounced with a 403. ⚠️ The warm payload must keep the same system
  prompt and `TOOLS` as a real first round, or the cached prefix does not match.
- **Search results are not repeated to the model** (`toolContent()` in api/chat.js). The searches
  of one round run together, and a note already handed over in full during this answer is left
  out of later results ("nothing new" if that empties one), so a reworded second search costs
  little to read. A note cut short by `TOOL_RESULT_MAX_CHARS` does not count as seen.
- **Placeholders still to fill:** the before/after drawing in
  the case studies, and an email address (LinkedIn stands in on the contact card).

## What this repo is

lukevz.com, version 3: the paper site. One sheet of generated paper, a single
hand-drawn face, and sections that open on the same sheet (below). It replaced the
v2 site in place (the `paperlike` branch, merged to `main` on 2026-09-20).

**The earlier versions are separate projects now**, each its own repo and Vercel
project, archived but runnable:

- **v1** (the Lumos / Bear-notes garden): `Lukevz/digital-garden-v1`, at
  https://v1.lukevz.com. `/v1` here redirects there. It used to live in `v1/` and be
  served from this repo; tag `v1-final` is the last commit that has it.
- **v2** (the starfield hero, world descent, Bear-style feed, chat dock island):
  `Lukevz/digital-garden-v2`, at https://v2.lukevz.com, with its own `CLAUDE.md`.
  Tag `v2-final` is its last commit here — the same commit as the `8bda88c`
  references below.

⚠️ **Nothing from them should be reconstructed from memory.** If a task needs a piece
of v1 or v2 back, take it from those repos or from `git show v2-final:<path>`. Both
are still in this repo's history, which is why a fresh clone is ~1.5GB; rewriting
them out of it is a separate, deliberate step.

**No build step.** Vercel (project `lukevz`) serves the repo root as is: `vercel.json`
has no `buildCommand` and `package.json` no `build` script. The old `build/build.js`
only generated v1's manifests (and fetched book covers) on every deploy.

**Carried over from v2 and still working:** `content/` (the writing, photos, and the
second-brain vault), `api/` (content listing, Mapbox token, Places, chat), `build/`
and `src/data/`. v2's YouTube, Spotify, Books and guestbook routes went with it
(v1's guestbook and playlist routes are in the v1 repo).

## Development Commands

```bash
npm run dev      # static server + the api/ routes on :3000; serves index.html at /
npm run index    # rebuild the committed chat index from the vault
npm run gaps     # re-check the KB gap list against the committed index
```

## The landing page

`index.html` and `styles.css`, plus `intro.css` for the loading sequence. The
sections add `photos.css`, `js/paper.js` and `js/photos.js` — none of which the
landing page itself uses. No build step, no framework.

**The landing page has no inline script.** The `.js` files are deferred; on the landing
page `js/paper.js` only wires the dog-ear's tap toggle and the monogram's reveal of the
accounts (**The monogram and the accounts**, below), and everything else waits for a
section route on the hash. With scripting blocked, `/` renders as the plain grey sheet.
See **Sections** and **Photographs** below.

**Two surfaces, and the distinction is the whole design.** `<body>` is a flat,
untextured **frame** in a single solid colour (white in light mode, near-black in dark).
`.sheet` is the **paper**: `position: fixed`, `inset: var(--frame-w)`, rounded by
`--sheet-radius`, carrying the texture. The frame being the only untextured colour on
the page is what makes the grey field read as a sheet laid down on something rather
than as a page background.

**No session tint: the sheet is the grey everywhere.** A random branding colour mixed
into the landing page's sheet per session (an inline `<head>` script, `html.tinted`, a
registered `--tint-amt` riding `body.full`) has been built and taken out TWICE — it read
as a tinted page background. The last version is `git show 0a50a27:styles.css` ("The
session tint") plus that commit's inline script in `index.html`. `--sheet-hi/mid/lo` are
now plain aliases of `--paper-*`, kept because the flap and the fades read them. The
branding colours live in the monogram's L instead (**The monogram and the accounts**).
- Small type (`--ink-soft`) is ~3.3–3.9 : 1 on the tinted sheet (rose is worst), down
  from ~4.4 : 1 on the grey.

- `--frame-w` (20px) and `--sheet-radius` (36px) are the two dials, halved on the
  `max-width: 640px` breakpoint. The `inset` is written twice — the second uses
  `max(--frame-w, env(safe-area-inset-*))` so a notch can widen one side without the
  first declaration's uniform value being lost on browsers that don't support `env()`.
- `isolation: isolate` on `.sheet` is load-bearing: without it the grain's blend modes
  reach through to the frame and the "solid colour" stops being solid.
- **The frame is the landing page's, and only the landing page's.** `body.full`
  takes the inset to `0` and the corners to square, so a section zooms the paper
  up to the edges of the screen and gives the whole viewport to the reading. See
  **The zoom** under **Sections** for why that class is not `body.reading`.

**The paper texture is generated, not an image.** Two `feTurbulence` tiles as data
URIs — `.sheet::before` is fine speckle, `.sheet::after` is slow tonal mottle (640px)
— over a soft radial tone ramp. No asset to load, resolution-independent, and
re-tintable per theme, which a photographed paper scan is not.

**The register is a notebook, not a watercolour block.** The texture is something you
should only notice once it's gone: small, even, and everywhere. Depth comes from the
LIGHTING, not from marks on the stock — `.sheet`'s background is three washes over the
base ramp (one `--pool` up and to the right, two `--burn` corners at two different
sizes, none of them concentric with the sheet or each other), plus `--sheet-inner`, an
inset `box-shadow` giving the sheet its own thickness: a lit top edge and two unequal
pools of shade. Like `--curl-shadow` it is the **whole shadow value** in a variable,
because all its stops have to move together between themes.

⚠️ **Two things were built here and deliberately taken back out**, so they read as
options rather than oversights:

- **Torn-edged blooms** — an ellipse pushed through an `feDisplacementMap` and
  stretched over the sheet, which gave the page real depth and a feathered, dried-wash
  edge. They also read as *stains*: big soft shapes you look AT, on a page whose whole
  job is to be looked THROUGH.
- **Mid-scale detail** — a 320px "tooth" tile and a five-octave ridged blotch. Real
  stock has fibre at a pixel and tonal drift across inches with almost nothing in
  between; anything in the **4–16px band** stops reading as paper and starts reading
  as a badly compressed photograph of paper.

⚠️ **The grain is sized in DEVICE pixels** (`--grain-pitch`, 180px, dropping to 116px
under `min-resolution: 2dppx`). `feTurbulence` is generated in its tile's own user
space, so at a 180px pitch a grain is about a CSS pixel — which on a 2× display is a
two-device-pixel grain, and looks precisely like paper photographed at half
resolution. It is not a straight halving: at exactly half, every grain lands on one
device pixel and the field aliases into a shimmer.

⚠️ **Three things about that noise, each of which looked broken before it was fixed:**

1. **`feTurbulence` writes noise into the ALPHA channel too**, not just RGB, so half the
   speckle is erased by its own transparency and the grain comes out invisible. The
   `feColorMatrix` folds the red channel across RGB and pins alpha to 1 — opaque
   greyscale noise.
2. **It also emits *colour*.** Straight out of the filter the "paper" picks up faint
   yellow and olive blotches. Same `feColorMatrix` fixes it; a `type='saturate'`
   matrix alone does not, because it leaves the alpha noise in place.
3. **`fractalNoise` clusters tightly around 0.5**, so the untouched output is a smooth
   grey wash. The `feComponentTransfer` stretches it (`slope` 2.8 for the fine grain)
   — that stretch is the difference between visible paper stock and a flat fill.

Because the noise is centred on mid-grey and opaque, it rides `mix-blend-mode: overlay`
with **no net shift in the sheet's tone** — the palette and the texture are independent.
Multiply would darken the paper as a side effect of graining it.

⚠️ **The mottle wants to be almost invisible** (`--mottle-opacity: 0.12` light, `0.09`
dark). At 0.5 it reads as marble, not paper. It is tonal unevenness you should only
notice when it's gone.

**Typeface.** One face, everywhere: TAY Wingman (`fonts/taywingman/`), a hand-drawn
1950s monoline caps face. woff2 + woff are what the page loads; the `.otf` is the
desktop original, kept for reference. The woff2 is `<link rel="preload">`ed because
*every* glyph on the page is set in it — a swap flash here reflows the whole layout,
not one heading.

- The page is set in **caps via `text-transform`**, not typed in caps, so screen readers
  and copy-paste get real sentence case.
- Letter-spacing adds a trailing gap after a line's last letter, which pushes a centred
  line half a space right. `.name` and `.bio` each carry a negative `margin-right` equal
  to their own tracking to take it back.
- The font has no em dash, en dash, or middle dot — its punctuation is `!&',-./:?@’`.
  Separators must come from that set, or they render as tofu.

**One screen, always.** `html, body { height: 100%; overflow: hidden }` and no scroll
container anywhere inside, so there is nothing for a stray overflow to start scrolling.
`.name` sizes off `vw` (`clamp(2.4rem, 8.5vw, 6.25rem)`), which is what keeps
"LUKE VAN ZYL" on one line at every width without a `nowrap` that could overflow.
⚠️ Don't put a `max-width` on `.lockup` — it was there once and broke the name across
three lines and overrode the bio's hand-set `<br>`s. The measure belongs on `.bio`.

⚠️ **`--card` is not `--frame`.** Cards content sits on (`.page`, `.pcard`, `.ploose`,
`.case`, the "Coming soon" badge, the map's controls and popups) use `--card`; the grounds
(the landing page's border, the hole under the dog-ear, the day view and lightbox
backdrops) use `--frame`. Both are white in light mode. In dark mode the order is dark ground →
dark paper → lighter card on top: frame `#0a0b0c`, paper `#16191a` (ramp `#1b1e20` /
`#111314`), card `#25292b`. The page is what went darker, not the card lighter (a `#35393c`
card on the old `#262a2c` paper was tried and read too pale). Written with `--frame` the
cards sank below the paper.

**Theme is automatic** (`prefers-color-scheme`), with no toggle. This is not the v2
dark-lock coming back: that whole mechanism — `THEME_LOCK_DARK`, the pinned
`data-theme="dark"` attribute, the hidden `#themeToggle` — went with `js/main.js`.
Every colour here is a `:root` custom property redefined in one media query.

## The monogram and the accounts

**Click the letterhead at home and it hands over to the social accounts.** The monogram
un-etches — the load animation backwards: the Z's strokes come off last-drawn first, then
the V's, then the L's mask sweep lifts, the whole mark fading under the end of it — and
`#socials`, a horizontal row of the five brand marks, settles on in exactly its place. A
click anywhere else, Escape, or the letterhead's box again reverses it: the row fades and
the monogram etches back in forwards. `js/paper.js`, "The monogram hides the accounts".

- **Left alone for 5 seconds, the row goes back by itself** (`paper.socialsIdle`, 5000;
  `armIdle()`). The count starts once the row is on, and waits while a MOUSE pointer is
  over the row, a mark has `:focus-visible` focus, or the tab is hidden; the pointer
  leaving starts it over. ⚠️ Mouse only, and focus only if visible: a tap leaves `:hover`
  stuck on touch, and a mark keeps focus after a click that opened a new tab, and either
  would hold the row out forever.

- ⚠️ **Web Animations, not classes.** intro.css holds the letters' end state with
  `fill: both` behind `body:not(.no-intro):not(.intro-spent)`, which a class would have to
  out-specify. Script animations composite above CSS ones, so they win while they run,
  and cancelling them hands the letters back to the stylesheet, fully drawn either way.
  `markGen` stops a late hand-back from cancelling a newer run.
- ⚠️ **`hideSocials(true)` runs at the top of `enterReading()` even when nothing is
  showing.** The nav click reaches the document's outside-click handler first, which
  starts the slow re-etch; without the unconditional instant path the letters drew
  themselves in mid-flight. The letterhead must be standing before the flight measures it.
- At home the SVG is `role="button"` (`tabindex 0`, `aria-expanded`, Enter/Space); in a
  section `setMarkActive(false)` drops it out of the tab order and hides it from AT.
  `#socials` is `inert` until shown. Keyboard opening focuses the first mark.
- `#socials` is the one list of accounts, and the only place they appear: there are none
  in a section (see **The dog-ear is the landing page's only**).

**The L is a field of moving colour.** Eight blurred discs in the branding colours (Figma,
Personal branding, node 31:217: `#91c3d8 #d3aad0 #eb7d95 #f8c4ae #94cecb #e0d6ab #aed8a6`)
drift on their own loops (`mono-drift` in styles.css; each disc's waypoints, period and
phase are in its `style`), masked to the L, over a gradient wash of the same colours so a
gap between discs never empties the letter. ⚠️ ONE blur filter (`#mono-blur`) over the
group: Figma exported one filter per disc with a region sized to where that disc sat, and a
disc drifting out of its own region is cut off square. Reduced motion stops the drift.

## The draughtsman's layer

`.spec` is a decorative overlay of rulers, registration crosses and dimension
notes, drawn over the paper the way a codex page carries its own measurements
around the figure. It is `aria-hidden` with `pointer-events: none`, and nothing
on it carries information the page needs — the numerals are notation, not live
values (there is no JS to compute any).

It is built from positioned boxes and repeating gradients, not an inline SVG:
the sheet is fully fluid, and an SVG with a fixed viewBox would have to stretch,
which puts the ticks on a different pitch top vs. side and tapers the hairlines.

⚠️ **Corners are concentric: `inner = outer − gap`.** `--spec-radius` derives
the frame line's corner from `--sheet-radius` rather than restating it, so the
two curves stay parallel instead of drifting apart at the diagonal — the one
place the eye checks — and so the relationship survives a retune of the sheet.
The `max(0px, …)` is load-bearing: once the gap exceeds the outer radius the
correct inner corner is **square**, not a clamped curve.

That rule is also why there is no radius-annotation arc, though one was drawn
first. A concentric arc inside a 24px corner has ~9px of curve to show, which is
smaller than the numeral labelling it; the only way to make it legible is to
draw it non-concentric, at which point it annotates nothing.

The layer settles on rulers all round plus the two dimension notes; the
construction axes and the corner badges that were tried alongside them are gone
(the axes ran a hairline through the middle of the name). The whole layer is
`display: none` under 640px — the marks are margin furniture and a phone has no
margin.

## The intro (`intro.css`)

The draughtsman's marks are no longer decoration — they are the loading
sequence, and they do not survive it. The sheet arrives blank; the frame line
draws outward from a seam at the centre and closes down the two short sides;
the letterhead is printed under it; the graduations strike themselves
clockwise from the top-left; the copy settles; then every mark leaves. The
resting page is paper, copy and the dog-ear.

All CSS. The landing page has no script of its own, and `js/paper.js` never
touches `.spec`. Six timings at the top of the file drive everything —
`--t-frame`, `--t-mark`, `--t-tick`, `--t-name`, `--t-rest`, `--t-out` — and
every delay is derived from them, so moving one moves its whole phase.

**The copy arrives WITH the marks, not after them.** `--t-rest` is 1.05s: the bio,
the nav row and the dog-ear fade on (opacity only, no rise) while the frame line is
still drawing and the graduations are still striking. **One row at a time:** each of
the bio's three lines is a `.bio-line` span (`--i` = its row, 260ms apart), then the
nav row is the fourth. The spans are inline so the phone layout, which hides the
`<br>`s and lets the bio wrap, still works. Like the monogram, gated on
`:not(.intro-spent)` so a return from a section doesn't replay it. It used to wait for the sweep
to finish at 3.45s, which made the page a blank sheet with rulers for three seconds.

**The monogram is etched a letter at a time, and it is inline SVG now.** L, V, Z go on
in turn: the L (a soft shaded shape) under a soft-edged mask that sweeps down it, the
V and Z (straight strokes) drawn line by line via `pathLength="1"` + `stroke-dashoffset`,
staggered by each path's `--i`. ⚠️ It is inlined in `index.html` because an `<img>`'s
own animations can't be timed against the page's. (The masthead shows this same
element; the old corner mark, `images/lvz-monogram.svg`, is deleted.)
⚠️ The etch rules are also gated on `:not(.intro-spent)`, which `enterReading()` sets
the first time a section opens, so the mark isn't etched in again halfway through the
flight home.

⚠️ **It is the home sheet's sequence, and only the home sheet's.** Every rule
in the file is scoped to `body:not(.no-intro)`, and `js/paper.js` sets that
class — synchronously, the moment the deferred script runs, which is before
the first mark is due at 250ms — when the URL it loaded on already names a
section. Landing straight on a piece, the marks would otherwise draw
themselves around an article that is already open and then wipe off again.
`no-intro` lands the page settled: the same page reduced motion gets, which
is why `.spec` is `display: none` in both cases.

⚠️ **The frame line draws in two phases, and it has to.** `spec-draw` opens
the horizontals from a centre seam; a clip with no vertical inset CANNOT draw
the two short sides — the moment its edge crosses them they appear at full
height at once. So phase one stops `--seam` (2px) short of the edges and
`spec-close` takes the four tips on down the sides to meet in the middle of
them, slower per pixel than phase one, closing the rect opposite the seam it
opened from. `spec-close` is a polygon, not an inset, because a bite out of
the middle of each side is not a rectangle; the two animations hand over at
identical geometry, and the last keyframe pulls the bite back out to the edge
so the resting shape is a plain rect rather than one with a zero-area sliver
retraced down each side.

⚠️ **It lives in its own file on purpose.** A second session is building the
reading spread in `styles.css` and `js/paper.js`. Keeping the intro out of
`styles.css` means the two can't overwrite each other; the only shared line is
the `<link>` in `index.html`.

⚠️ **Each side of the sweep is `linear`, and the ease-out is built from the
durations lengthening** as it goes round (480 → 570 → 690 → 840ms). Four
staggered ease-outs decelerate into every corner and read as four separate
strokes; one lengthening sequence reads as a single hand slowing down.

⚠️ **`.bio:not(.is-settling)` / `.links:not(.is-settling)` is load-bearing.**
These rules have to beat the `settle` in `styles.css`, which means matching its
specificity and winning on source order — and that would also beat
`.is-settling`, silently killing the return-home replay `js/paper.js` arms.
Excluding the class makes the rule stop matching the moment the replay is set
up, so the other rule applies cleanly. `.lockup` needs no such guard; the
replay is only ever put on the bio and the social row.

⚠️ **The typewriter is a stepped `clip-path`, not an animated width.** A
percentage width on an inline-block resolves against the containing block, not
the text, so it would sweep the whole column instead of the name.

⚠️ **The typewriter's hidden start state is a DECLARATION, and its fill is
`forwards`, never `both`.** A stepped animation is already at 1/n at progress
0, and engines disagree about whether the BEFORE phase clamps that back to 0:
Chrome does, WebKit shows the first step — so on a backwards fill the letter L
sits on screen for the whole delay before anything types. Declaring the start
state sidesteps the disagreement instead of betting on one engine.

⚠️ **The clip's vertical insets are negative** (`-0.3em`). The name's line box
is `line-height: 1`, which is shorter than the font's own ascent, so a plain
`inset(0 …)` shaves the tops off the caps.

⚠️ **The clip rides `.name-home`, not the `<h1>`.** `js/paper.js` FLIPs the
`<h1>` into the corner on a section open and measures its box to do it;
shrink-wrapping that box moves the target out from under the measurement. The
`:has()` fallback keeps the effect if the link is ever removed.

⚠️ **The phone timeline is collapsed.** `.spec` is `display: none` under 640px,
so the first three seconds would otherwise be a blank sheet with nothing
drawing on it.

**Reduced motion gets the settled page** — copy present, `.spec` hidden
outright. The marks are gone by the end of the sequence, so that is the honest
equivalent, not a static ruler nobody asked for.

## The dog-ear (`.curl`)

Hovering the right edge lifts the sheet's bottom-right corner, and the section
nav is underneath it. The page is the thing you pick up, not a surface a menu
slides over.

Two triangles sized to the same square at the corner, with the fold along its
diagonal:

```
  (0,0)────────(s,0)      .curl-flap = {(0,0) (s,0) (0,s)}  the folded corner
    │  flap  ╱   │        .curl-hole = {(0,s) (s,0) (s,s)}  what it stopped covering
    │      ╱     │        the fold   = the shared hypotenuse
  (0,s)────────(s,s)      the sheet's own corner is (s,s)
```

The corner that folds away is the lower-right triangle; reflected across the
fold it lands on the upper-left one, which is why the flap points back into the
page. The hole paints `--frame` — the same surface the sheet has been sitting on
all along — and the nav lives inside it, clipped, so it is genuinely revealed
rather than faded in over the top. Opening is a `width`/`height` transition on
the wrapper; both triangles are `inset: 0` and follow.

⚠️ **The wrapper cannot carry the clip.** A `clip-path` on `.curl` applies to its
children, so clipping it to the hole's triangle erases the flap, which occupies
the opposite half of the same box. Each triangle clips itself.

⚠️ **The flap needs its own tones** (`--curl-fold` / `--curl-tip`), not the
sheet's. Drawn in `--paper-*` the folded corner is the same value as the page it
is lying on, and the only thing reading as a fold is the drop shadow.

⚠️ **Those two are declared with the curl, below the theme block.** A media query
adds no specificity, so a `prefers-color-scheme` override written *above* them
never wins — it has to come after. `--curl-shadow` lives with them, and is the
**whole `filter` value**, not a colour: it is three `drop-shadow()` stops (a
tight contact edge for the sheet's thickness, a mid falloff, a wide dispersed
one for the air the lifted corner holds open), and all three alphas have to move
together between themes — plain CSS has no arithmetic on a colour's alpha.

⚠️ **The dark shadow can't just scale up to compensate.** Its widest layer
reaches up and left across the social row, and past roughly 0.2 alpha it stops
reading as depth and starts smothering the dimmest type on the page.

⚠️ **A small ear (`--curl-rest`) is always showing.** A pure hover-reveal with no
resting affordance is a corner nobody finds.

⚠️ **The fold is TALL, and `--curl-open` is its HEIGHT.** 1 : 2 (`--curl-open-w` is half),
not a square. A non-square fold's flap lands OFF the box, so `.curl-flap` is its own
bounding box (`inset: 0 0 0 -60%`) with the polygon and the gradient angle (297deg)
derived from the ratio; the derivation is at the rule, and changing the ratio changes
all three. The resting ear keeps the same 1 : 2 shape so it holds while the size
transition runs.

⚠️ **`.curl-zone` is small on purpose** — the ear plus a 16px halo. It used to be the
full height of the right edge and wider than the open fold, so the corner opened
whenever the pointer drifted near the right side. Once open the fold keeps itself open
via `.curl:hover`; the zone is only the approach. The old `body.reading .curl-zone`
cut-back is gone because the base zone is already small.

⚠️ **`:focus-within` is not a nicety.** The nav links are clipped out of sight at
rest but stay in the tab order, so tabbing to one has to be what opens the fold.
`@media (hover: none)` parks the corner open, since a touch device never fires
the hover.

**Under the fold are the smaller PAGES: Bookshelf, Gear, App stack, Places**, as marks
with no labels (`title` + `aria-label` carry the names). They were a second row behind a
"More" toggle in the nav; the social accounts that lived here before that are behind the
monogram now. The links are plain hash routes, so `hashchange` closes the fold.

⚠️ **`.curl-links` is a COLUMN down the right edge, one mark per row.** It was a row
along the bottom while the fold was a square; now the fold is tall, the right edge has
the room and the marks are 24px. The hole's left edge at depth `y` is `w · y / h`, so
the TOPMOST mark is the one that can fall outside the paper:

```
--curl-open-w · (--curl-open − bottom − column height) / --curl-open  ≥  right + mark width
```

At the floor (160 × 320 fold, 24px marks, 16px gap, four marks): 79 against 42. Check
the top mark when retuning. ⚠️ The gap is a flat 16px, not a `vw` clamp: the triangle sizes off
`--curl-open`, and a viewport-sized gap stops agreeing with it at either end of its
clamp. Under 640px it is 120 × 240 with 20px marks and a 12px gap (40 against 34).
⚠️ The 120 × 240 phone size described here is superseded by the tap-to-open ear below.

**`#writing`, `#photos`, `#career`, `#resources` and the four pages under the fold are
all live** (see **Sections**, **Photographs** and **The folio**); the router sends
anything it doesn't recognise — `#more` included — back to the sheet.

**Touch and narrow screens: the ear rests small and three dots open it.** Under 640px
or `hover: none` the corner used to be parked open (120 × 240), which covered the nav.
It now rests as a 48 × 96 stub carrying Tabler's `dots` (`.curl-toggle`; it was an `@`
while the fold held the accounts); tapping anywhere on `.curl` toggles `.is-open`
(`js/paper.js`), which opens the fold to 140 × 280 and shows the four pages with the dots
as the bottom item of the column, so tapping it again closes. Outside tap, Escape and any hash change also close it.
⚠️ The base `:hover` / `:focus-within` open rules still fire on touch (a tap leaves
`:hover` stuck), so that media block puts them back to the resting size and only
`.is-open` opens the fold. ⚠️ Closed links are `visibility: hidden` so they are out of the
tab order. The top-mark fit is 62 against 34 (see `.curl-links`).

**The dog-ear is the landing page's only.** In a section (`body.reading`) `.curl` /
`.curl-zone` are `visibility: hidden`, and **a section shows no social accounts at all**:
they are behind the home monogram only. They were a row of marks at the right of the
masthead (`.mast-links`, cloned from `#socials` by `paper.js`), and before that a footer
at the end of each scroller; both were taken out on request, so the masthead row is
just Back on the left (`justify-content: space-between` with one item in flow).
⚠️ intro.css's finished
`intro-in` fill holds `.curl`'s opacity, so the corner disappears rather than fades.

**The index toggle is in the card, top-left** (`#expand`, inside `.page`, a Tabler
`layout-sidebar-left-collapse` / `-expand` pair swapped by `body.solo`), not in the
masthead. `.page-scroll` carries extra top padding on wide screens for its row; on narrow
screens the toggle is `display: none` and the padding goes back.

**Read next** (`#readNext`, `paintReadNext()` in `js/paper.js`): under a rule at the end
of each piece, the two posts that follow it in the index (older), wrapping round to the
newest so the last post still has somewhere to send you. Plain `#writing/<slug>` links,
filled once the piece has loaded and hidden while the next one is fetching.

## The stickers (`.stickers`)

Three stickers on the home sheet, linking out: the Puffin' roundel in the top-right
corner (startpuffin.com), the Big Stuff stamp in the top-left (big-stuff.vercel.app),
the Studiolo label low on the left, above the nav row's line (studiolo.digital). The
bottom-right is left to the dog-ear: its open fold is ~190×380px and would cover a
sticker there. `.stickers` is a full-sheet layer with no pointer events and
each sticker is placed against the sheet's edges. Hovered, one lifts and a padded tip
card (`.sticker-tip`, Wingman caps at 0.95rem, a short line with no product name, kept on one line except on a phone)
comes up toward the open sheet: left of the puffin, right of the stamp and the label (above it on a phone, where there is no room beside it). Hidden in a section like the
dog-ear. styles.css "Stickers"; the arrival is in intro.css.

- The images (`images/stickers/*.webp`) come from transparent PNGs, trimmed to the
  sticker and resized (puffin 520px, Studiolo 760px wide) with sharp.
- Big Stuff is the exception: `big-stuff.svg` is the master (Bagel Fat One letters as
  outlines, the worn-ink speckle as an SVG filter, rebuilt from the CSS stamp on the
  Big Stuff site) and the page uses `big-stuff.png`, a 520px render of it.
- ⚠️ The tilt is the individual `rotate` property and the lift `translate` / `scale`,
  so the arrival, the hover and the tilt never overwrite each other. The arrival
  (`sticker-on`) fills `backwards`, not `both`: a held `scale: 1` would outrank the
  hover's `scale` forever after.
- ⚠️ The tip counter-rotates the sticker's HOVER tilt, not its resting one; change
  one and change the other.

## The marks (Tabler Icons)

Glyphs from **Tabler Icons** (MIT), inlined in `index.html` rather than loaded: the nav's
(`pencil`, `photo`, `briefcase`, `bookmarks`), the four page marks under the fold
(`books`, `device-laptop`, `apps`, `map-pin`) with `dots` on the touch toggle, and five
brand marks behind the monogram (`brand-linkedin`, `brand-x`, `brand-youtube`,
`brand-instagram`, `brand-github`).

⚠️ **Tabler rather than Lucide, and the reason is specific.** Lucide has REMOVED its
brand icons — in the current release `github`, `linkedin`, `instagram`, `youtube` and
`twitter` all 404. Tabler still ships them, including a real `brand-x` rather than the
old bird, and draws on the same 24-grid stroke language, so one set covers the nav and
the accounts. Simple Icons was the other candidate and is out for the same class of
reason: it has dropped LinkedIn, and solid brand logos next to stroke UI glyphs are two
visual languages on one sheet.

⚠️ **Tabler draws at 2px on a 24 grid and this page is drawn in HAIRLINES.** Dropped
in at their own weight the icons are the boldest thing on the sheet by some distance.
`.ico` sets the weight ONCE, for both rows. And the stroke does not scale with the box:
`stroke-width` is in viewBox units, so a 24-unit mark rendered at 17px draws its 1.4 at
17/24 — about a pixel, which is the rest of the page. Resize the icon and the line
reweights with it, which is the intent.

⚠️ **Tabler's leading `<path stroke="none" d="M0 0h24v24H0z"/>` is dropped from all
eight.** It pads the bounding box in an icon FONT; inlined it is one invisible
rectangle per mark.

⚠️ **The erase had to learn about them.** `splitChars()` walks TEXT nodes and an
`<svg>` has none, so the nav's labels rubbed out on schedule and the glyphs beside them
stayed behind on a clean sheet. It now pushes every `.ico` in as a mark of its own.
They need no `.ch` wrapper — that class only exists to make an inline box
transformable, and an svg is replaced-inline already.

⚠️ **`.links` kept its class when its contents swapped.** `js/paper.js` rubs that
element out by name and `intro.css` settles it by name; it is a POSITION on the sheet,
not a description of what is standing in it, and renaming it drops the row out of both
silently.

## Sections (`js/paper.js`)

`#writing` doesn't navigate away from the sheet — it clears it. One script, no
dependencies, and none of it runs until a section route is on the hash.

⚠️ **There are now two SURFACES a section can open onto**, and paper.js is the only
file that knows the difference: `.spread` is writing's two-column reading layout and
`.plates` is photographs' single full-width scroller (**Photographs**, below).
Everything above them is shared — the erase, the masthead flight, the monogram, the
dog-ear — and none of it knows which section is coming up behind it. The registry is
five lines (`SURFACES` / `surfaceKey` / `surface()`); `showSurface`, `hideSurface`,
`measureAs` and `leaveReading` all act on whichever one is current, and `swapSurface()`
cross-fades when you go from one section straight into another without passing home.

**The zoom.** A section isn't a page the sheet navigates to — it is the same sheet,
opened, so the paper zooms up to the edges of the screen and the frame goes with it.
`body.full` (styles.css) takes `.sheet`'s inset to `0` and squares its corners; the
move is a plain `inset` / `border-radius` transition declared on `.sheet` itself, so
it carries both ways.

⚠️ **`full` is a different class from `reading`, and the split is load-bearing.**
Every flight here is a measured FLIP and `measureAs()` reads its target by applying
`reading` for the length of one task. Fold the geometry into that class and the name
and the monogram are measured against the sheet they will only occupy once the zoom
is over — a frame-width away from where they actually have to land, which is a 20px
pop at the handover. `setFull()` is called in the SAME task as the `reading` toggle,
at the end of the flight, so the whole choreography is measured and flown in one
geometry and the zoom is the beat behind it.

⚠️ **On the way home the un-zoom runs at the end too**, under the copy settling back
on. It can, because the lockup is centred in a grid row whose own centre doesn't move
as the sheet shrinks — the name lands and then sits still. The letterhead and the
social row DO ride the edges in, from exactly where they were measured, so nothing
pops there either.

⚠️ **A cold load straight onto a section gets `full` synchronously**, next to
`no-intro`, not from `setFull()` when the section finally opens: `route()` only
reaches `enterReading()` after the index fetch resolves, so the framed sheet would sit
on screen for the length of that request and then snap. `setFull(on, true)` parks
`body.no-zoom` around the toggle for the same reason — there was no framed sheet on
screen to zoom out of. If the section turns out not to be openable (`#photos` with
js/photos.js missing), `leaveReading()`'s early return takes the geometry back.

⚠️ **No safe-area `env()` on the full-bleed inset**, unlike the framed one. Full bleed
is full bleed; what keeps copy off a notch is the sheet's own padding, and giving that
padding an `env()` floor would break photos.css's full-bleed cover, which negates
`--sheet-pad` exactly.

**The erase.** The hero copy is RUBBED OUT. A rubber tip travels along each line of
type, left to right and then down to the next, and the letters it passes lift off:
pale, blurred, tipped a couple of degrees off the baseline, gone. Letters and tip are
driven off one polyline — a segment per line of text — so a letter goes exactly when
the tip reaches it rather than on a timer that merely looks synchronised.

⚠️ **The first version swept a soft-edged band down the whole sheet, and it read as a
scanner.** A full-bleed horizontal edge is a machine's gesture, and most of its travel
crossed blank paper that had nothing on it to remove. Keeping the erasure **on the
ink** — scoped to the lines of type — is the entire difference. Don't reintroduce a
sheet-wide sweep.

The `.rubber` tip has no `mix-blend-mode`: it has to lighten paper *and* lift dark ink
in light mode and do the reverse on a dark sheet, and one blend mode only goes one
way. It composites normally and the colour is themed, same pattern as `--curl-shadow`.

**The masthead: back link left, monogram centred.** In a section the row is `[‹ BACK]
… LVZ … [expand]`. The monogram does NOT go to a corner: the home letterhead, the
same element, shrinks to `--mark-h` (1.15 × `--mast-size`) and stays centred, and the
word "Back" behind a Tabler `chevron-left` (`#back`, `.back`) is the way home. The
back link shares `.links a`'s rules — same face, tracking, ink, icon weight, underline
hover. ⚠️ It says only "Back" and names no page: every section carries its own, bolder
title just under the masthead (there is no rule under it any more), and a second copy of it in the corner was noise.
It fades in with `body.reading` (`back-in`) and out with the surface on the way home
(`fadeOut([leaving, backLink])`, so it doesn't blink off at the end of the flight).

⚠️ **Back is the browser's back, not "home".** Out of a trip it goes to Photos, out of a
post to wherever you opened it from. `stampDepth()` (js/paper.js, "Back") stamps each
history entry with `{ depth, prev }` the first time `route()` sees it; `depth > 0` means
the previous entry is ours and Back is `history.back()`. On the entry the visitor LANDED
on (depth 0) it goes up a level instead (`parentRoute()`: day → trip → Photos → home, a
narrow piece → the list), by REPLACING the entry — pushed, the next Back would step
straight back into the page it left. Escape does the same. Photos' layers follow suit
through `paper.closeTo()` (closing a day or play steps back if the trip is `prev`) and
`paper.replaceRoute()` (day to day, and the redirects to `#photos`). Anything that
rewrites the URL must pass `history.state` through, or the stamp is lost.

⚠️ **The name is vestigial in a section.** `.lockup` is `position: absolute;
visibility: hidden` there, and `flyName()` still flies the invisible word: it is now only
the timing device `enterReading()`/`leaveReading()` wait on alongside the monogram. It
is NOT `display: none` because `measureAs()` still reads its rect and a zero width gives
an Infinity scale. The word is still measured, so `.name` keeps its 0.1em tracking.

**The monogram flies between two real layouts.** `flyLetterhead(from, to)` is a
measured FLIP whose `from` and `to` are the letterhead's OWN rect, read with and without
`body.reading` (`measureAs()` applies the class for one task, two forced layouts,
nothing painted). It is symmetrical, so it needs no direction flag; the class lands as
the flight ends and the animation is cancelled in the same task. There is no corner
pseudo-element, `markRect()` or `is-homing` any more.

⚠️ **`transform-origin: 0 0`, with the resting `translateX(-50%)` kept at the head of
the transform list.** The mark is centred by that translate, so the rect it is
measured at already includes it; scaling about the element's own top-left then makes
the extra translate exactly the distance it travels. Drop the -50% and it jumps half
its own width before it moves.

⚠️ **In a section the letterhead is positioned off the sheet's padding box, like at
home** (`top: calc(var(--sheet-pad) + (var(--bar-h) - var(--mark-h)) / 2)`, `left: 50%`).
`grid-area: 1 / 1` was tried and does not work: Chrome resolves the `left: 50%` of an
absolutely positioned grid item against a different box than it measures the offset from,
and the mark landed a padding-width right of centre. The row is `min-height: var(--bar-h)`
(30px, the expand control) with `align-items: center`, so all three items share a centre
line. The landscape-phone override now sets `--sheet-pad`, not `padding`, so this and
photos.css's full-bleed cover follow it.

⚠️ **The 20px the mark drops or rises during a flight is the zoom**, not an error: both
ends are measured in the geometry the flight runs in and the sheet then moves to/from
full bleed. Horizontally it lands exactly.

⚠️ **`.name`'s easing is not the curl's.** That curve is ~80% done in its first
quarter, which is right for a corner springing open and wrong for something crossing
the page; the flights use `EASE`.

**The spread.** Index of titles left, the open piece right, each scrolling its own
column. ⚠️ **Under 640px it is two full-width PANES instead** (`.spread.is-post` is which
is showing, set from the route by `setPostOpen()` in `js/paper.js`): bare `#writing` is
the list of titles, `#writing/<slug>` slides the piece over it from the right, and Back
steps out one level (piece → list → home; Escape does the same). The expand control is
hidden there. On a wide sheet bare `#writing` still opens the newest piece; widening past
the breakpoint from the bare list opens one via the `matchMedia` listener. `body.solo` collapses the index to a zero-width track (transitioned, not
hidden) so the piece is the only thing on the sheet; the preference persists.

⚠️ **Two scroll containers, which the landing page's "no scroll container anywhere"
rule forbids.** The rule exists so a stray overflow can't scroll the SHEET. These
scroll their own column and the sheet still can't move; `html, body { overflow:
hidden }` is untouched.

⚠️ **The reading measure is capped on `.page-scroll`, not on the header and the prose
separately.** They're set at different sizes, so a cap on each gave them two different
widths and, once centred, two different left edges. It's also a px clamp, not `ch` —
`ch` resolves against the element's own font, and capping the scroller in `ch` came
out around 115 characters to the line.

**Section pages run tighter than the landing page.** `body.reading .sheet` overrides
`--sheet-pad` to `clamp(16px, 2.6vw, 32px)` (home is `clamp(28px, 5vw, 64px)`) and gives
the foot only 0.6 of it, so the content runs further down the screen; the masthead's gaps
are tighter too. It is the VARIABLE that changes, so the monogram and photos.css's
full-bleed cover follow it, and it lands in the same task the flights measure in. There is
no vertical rule between the index and the card any more — the gutter alone separates
them.

**The piece sits on a white card** (`.page`: `--card`, 20px corners) that fills the whole
right-hand column, and `.page-scroll` is now the card's full width so the wheel works
anywhere on it. ⚠️ The measure therefore comes from PADDING —
`padding-inline: max(gutter, (100% - --measure) / 2)` — not a `max-width` on the scroller;
header and prose are still one box with one left edge. The open title in the index is a
filled chip (`.is-current`, 9% ink) with the old leader line removed, and the rules on
either side of it are dropped so no hairline runs through the fill.

**The fades** (styles.css "The fades under overflowing content", toggled by `updateFade()`
in `js/paper.js`): a soft wash plus a feathered `backdrop-filter` blur over the bottom of
a scroller while it has more below, gone at the end. There is one PER SCROLLER, each fading
to what is behind it: the piece (`.page.is-fade`, `::after`) fades to **the card** (`--card`),
the index (`.spread.is-fade-index`, `::before`, `--index-w` wide) to the **paper**
(`--sheet-mid`, at a lighter 40% because the sheet is a lit gradient and a flat tone shows
as a band; ⚠️ the index's is blur only, and its titles are MASKED to transparent instead, which
lands on the real background exactly). ⚠️ **Only the writing spread has fades.** Photos and the
folio pages (bookshelf, gear, app stack, places, resources, career) are standalone and have none — they
were built and removed on request; don't add them back.
⚠️ **The piece's fade is a glass pane** (`.page::after`, 110–170px tall): the text behind is
blurred and over-saturated so it ghosts through, refracted by the `#glass` SVG filter
(inline in index.html; `backdrop-filter: url()` is Chromium-only, so it sits behind
`@supports` and other browsers keep blur + sheen), with three bands of light that
`paper.js` slides along with the scroll (`--glass-pos` on `.page`), and a bright hairline +
inner glow on the bottom edge. Each white band is paired with a cool grey one
(`--glass-lo`) because white on the white card is invisible. ⚠️ In dark mode both are kept
faint (5% / 14%): at 16% white the bands read as a pale haze over the bottom of the piece.
⚠️ The index's is masked on BOTH axes (vertical fades at both ends, plus a horizontal
feather) — a blurred rectangle on a grained sheet shows its edges otherwise. ⚠️ On a narrow sheet only
the pane that is showing counts. ⚠️ Throttled with `setTimeout`, not rAF: a hidden tab never
fires rAF, which wedged the "already queued" flag while testing.

**The prose** is the one place on the site set in sentence case. The face has real
lowercase (distinct glyphs, not a caps clone). `<strong>` can't get heavier — one
weight, and `font-synthesis: none` — so emphasis is a pencil wash (`--wash`). `<em>`
takes `font-synthesis: style` back: a sloped monoline still reads as the same face,
whereas a faked bold thickens into mud. **Headings are the exception, and they get
weight from a stroke, not a font-weight:** `-webkit-text-stroke: 0.035em currentColor`
(`--heading-stroke`, on `.page-title` and `.prose h2-h4`) thickens a monoline evenly
where synthesised bold smears. It is in `em`, so it scales with each heading.
Body copy is `clamp(0.95rem, 1.2vw, 1.1rem)`.

⚠️ **The prose is transliterated on render** (`fold()`). The face has no em dash, en
dash, ellipsis or straight double quote, and **every post in `content/writing/` uses
at least one**. An unmapped glyph doesn't fail loudly — it falls through to
`ui-sans-serif` and sets one character of the sentence in a different typeface. The
markdown stays correct; only what's rendered is folded down. Straight double quotes
become real curly ones, since those the face does have.

⚠️ **A YouTube link alone on its line renders as an embedded player.** Posts open with the
video they were made from, written as a plain markdown link (`[Title](https://youtu.be/ID)`);
`youtubeEmbed()` in `mdToHTML` turns a link that is the WHOLE line (markdown or bare URL,
`youtu.be` or `youtube.com/watch`, a `t=` start time honoured) into a 16:9
`youtube-nocookie.com` iframe (`.prose .video`), and leaves the same link mid-sentence as a
link. It is not an `<iframe>` typed into the markdown because `fold()` curls every straight
`"`, which would break the attributes.

⚠️ **`filenameToSlug()` is the v2 site's, character for character.** The second-brain
vault hard-codes these routes in prose (`mocs/Site MOC.md`) and the chat hands them to
visitors verbatim, so a tidier slug would silently 404 every link the bot has given
out. It does not collapse runs: "7 habits  routines" has a double space and so a
double hyphen.

**Tuning it live**, the way the v2 warp worked: `paper.dur = 2600` to watch the rubber
in slow motion, `paper.flyDelay` to re-time the name's exit, `paper.enabled = false`
to compare against a hard cut. The zoom follows `paper.dur` (×0.67, written to
`--zoom-dur` at each toggle) rather than carrying a duration of its own, so slowing
the rubber down slows the paper down with it.

## The folio (`js/more.js`, `more.css`)

Bookshelf, Gear, App stack and Places (marks under the dog-ear), Resources (in the nav)
and Career all open onto one plain surface, `.folio`: a title and a ruled list, the v2
site's More menu moved onto the sheet. The files are still named `more` after the "More"
toggle the first four used to sit behind — a nav button that dropped a second row of
links under the first, Bartender-style. That row, its `moreSection.reset()` and its
`--more-h` ride-up are gone; `splitChars()` still skips `[inert]`, which is harmless.

**One surface, six routes.** `#bookshelf`, `#gear`, `#appstack`, `#places`, `#resources` and `#career` all open
`.folio`; `SURFACES` maps each key to it, and `surfaceKey` is the ROUTE so the router
knows which page to paint. Moving between two of them never runs `showSurface()`, so
`paint()` cross-fades the content itself.

⚠️ **The folio is capped at `--folio-measure` (960px, on `.folio`), centred** — via
`padding-inline` on `.folio-scroll`, not a `max-width`, so the wheel works across the whole
sheet. Title, list and rule still share one left and one right edge (it once had a
`max-width` on the body alone and the header ran past it on both sides). Below 960px it is
the masthead's width again. Writing (reading measure) and photos (their own
inset) are deliberately NOT matched to the header. `js/more.js` loads BEFORE `js/paper.js` for the same reason
`js/photos.js` does.

**The bookshelf is grouped by the year each book was read**, newest year first and newest
read first inside a year, each year a band that alternates between plain paper and a faint
wash of `--ink` (`.year:nth-child(odd)`; `color-mix` on `--ink`, so one declaration serves
both themes). Books with no usable date are filed last under **"< [oldest year we can
date]"**, currently `< 2018`. ⚠️ The `<` is the site's chevron icon, not a character: the
face has no `<` glyph and the fallback font's would be the one wrong mark on the page.

⚠️ **The dates are `read` in `content/more/bookshelf.json`, stamped by
`build/read-dates.mjs`** from the public Goodreads RSS feed (`list_rss/<user id>`; no login
or key — the normal `review/list` page is behind a sign-in wall). `readSource` says where
each came from: `"read"` is Goodreads' own date read, `"added"` is the day it was added
(an estimate, used only when there is no date read), `null` is undated. Several Goodreads
read dates sit on the 1st of a month, which is month precision — the shelf only uses the
year. A day with five or more additions is a bulk import, not a reading day, and is never
used as a fallback (2023-06-19 is one; it is why Six of Crows and Crooked Kingdom are
undated). Matching is against the `read` shelf only, so an unread copy (to-read, DNF)
cannot lend its date. The script also ADDS any book on the Goodreads read shelf that the
site lacks (15 so far: `source: "goodreads"`, carrying `isbn` / `image` instead of an
Amazon link), then `build/make-covers.mjs` fetches their covers. Re-run both after
finishing a book.

**The bookshelf is covers only** — no titles, blurbs or ratings on the page (they stay in
the JSON), eight to a row on a wide sheet, six under 1100px, four under 760px. Bottom-
aligned and never cropped to one shape (a few covers are square); each `<img>` carries
its own `aspect-ratio` so the shelf doesn't jump as they land. The covers are not
clickable: several of the Amazon links in the v2 data point at the wrong book.

⚠️ **Covers come from `build/make-covers.mjs`** (`npm install --no-save sharp` first;
files land in `content/more/covers/`, 320px WebP). Amazon's image host by ISBN comes
first, because the ISBN is the ASIN in the row's link and so the edition Luke picked.
**Open Library by ISBN is NOT to be trusted** — it returned the wrong book for several
Percy Jackson titles. Even Amazon is wrong where the v2 data is: the "Iron Flame" and
"Fourth Wing" ASINs are each other's, and the Last Olympian / Battle of the Labyrinth
ones are shuffled. Those are pinned in the script (`PINNED`, `ISBN_FIX`) and were
chosen by looking at them; check the contact sheet by eye after any re-run.

**Data is static JSON** in `content/more/` (`bookshelf`, `gear`, `appstack`),
extracted from the arrays in the v2 `js/main.js` (`git show 8bda88c:js/main.js`).
The local product images (`images/gear-*`, `images/app-stack-*`) were restored from
the same commit; the rest still hotlink the vendor, as v2 did, and hide themselves
on error.

⚠️ **Gear shots sit on a light tile** (`.entry-mark--gear`). They are a mixed set —
white-background photos, cut-out PNGs, a few on black — and set straight on grey
paper they are a scatter of bright rectangles and holes. `mix-blend-mode: multiply`
was tried and blacks out the transparent ones.

⚠️ **Places is the v2 Mapbox map, on the paper.** Land fill is taken off so the
sheet is the land, roads are hidden, the sea is a wash. Mapbox loads on the FIRST
visit to the page (~700KB). The token comes from `/api/mapbox-token`
(`MAPBOX_PUBLIC_TOKEN` on Vercel), else the gitignored local `mapbox-config.js`;
pins from `/api/places` (`GOOGLE_MY_MAPS_ID`). No token → a one-line note, not a
blank plate. The map is `remove()`d in `leave()` to free the WebGL context.

**Resources (`#resources`) is Luke's design / UX link hub**, a top-level nav item between
Career (Tabler `bookmarks`), the last item in the row. It was behind More for a day; it still opens the folio. The workflow is that **Luke pastes links (often with a screenshot)
and Claude files them** into `content/more/resources.json`: `{ categories: [{ name, items:
[{ name, url, by?, note, imageFrom?, image?, w?, h?, tone? }] }] }`. Categories are in file
order and **one with no items is left off the page**, chips and all — so the agreed set can
sit in the file empty: *Frameworks & mental models*, *Laws, principles & patterns*,
*Visuals*, *Interactions*, *Details* (icons, microcopy, the small stuff; Luke called it
"atoms").

**It is a board, mymind / Pinterest style** ("Resources: the board" in `js/more.js` and
`more.css`): a masonry of pictures at their own ratios with only the name under each,
filter chips over it, and the note, credit and way out held back for the detail. The
folio's measure is widened to 1320px for this page only (`cls: 'folio-scroll--board'` in
`PAGES`). ⚠️ The columns are real elements dealt in ROW order off the ratios in the JSON
(the photos day grid's approach, not CSS `columns`), rebuilt by a ResizeObserver when the
column count changes and by the chips. A link with no picture is a white text card.

**The detail is a centred modal** (`.rdetail`, on the folio beside the scroller,
`position: fixed` over the masthead): picture left, words right, stacked under 640px. A
side panel that slid in from the right like the writing page was built alongside it and
dropped on Luke's pick. Arrows step, Escape closes (and `preventDefault`s so paper.js
doesn't also leave the section), a click on the wash closes.

**Pictures come from `build/resource-images.mjs`** (`npm install --no-save sharp` first):
WebP, 1000px wide, in `content/more/resources/`, with `w`/`h`/`tone` written back.
Sources, in order: `--from "<name>" <file|url>`, the entry's `imageFrom`, the page's
og:image. LinkedIn serves og:image; **X serves nothing to a script** — read the
`pbs.twimg.com` address off the post in Chrome (Luke is signed in) into `imageFrom`
(`?format=jpg&name=large`; a video's poster is the `amplify_video_thumb` one). A site with
no useful og:image gets a screenshot (Chrome, with animations forced on — a background tab
never runs them) passed with `--from`. Headless Chrome from the CLI hung here; use the
extension.

- Name the thing, not the post ("The safe triangle", not "Soren's tweet"); credit the
  author in `by`. Strip `utm_*` and other tracking params from URLs.
- The note says why the link is worth the click, in a sentence. Don't pad it with praise.
- ⚠️ `content/more/resources/` is NOT on `api/content/list.js`'s `excludeFiles` in
  `vercel.json`. Harmless at a few MB; add it if the folder grows (see **Where the content
  lives** under Photographs for why that bundle matters).

⚠️ **The tab must be VISIBLE to test the transitions.** In a background tab
animations freeze and every `finished` promise hangs, so a route appears to stall
half-way. `paper.enabled = false` tests the routing logic on its own.

## Career (`career.css`, `content/career.json`)

`#career` is a route onto the folio, painted by
`renderCareer()` in `js/more.js`: three sections — a **horizontal timeline** of roles
(period above a hairline rail, a dot per role, the current one filled, the role below),
the **A -> X principles** (a struck "UX" over a display "A -> X", the headline "Design
from the Ask to the Experience", six traits), and **case studies** — with a sticky nav of
anchors to them in the left gutter. The timeline and principles are taken from the v2
site (`git show 8bda88c:_index.html`, `#homeTimeline` / `#homePrinciples`, and
`js/timeline.js`). The company logos did NOT come across — colour logos are the one thing
on a hairline sheet that isn't.

**The page is a three-column grid** (`.career`): nav gutter | the 960px measure | a right
gutter the same width. `.folio-scroll--wide` (set by `paint()` from `wide: true` in
`PAGES`) drops the folio's own measure padding so the grid can span the whole folio.
⚠️ `--inset` (the gutter width, for descendants) is written in `cqw` off `.career`'s
container, not `%`, because the timeline uses it from inside the measure column. Under
1000px there are no gutters and the nav is a row under the title.

**The timeline spills out of the measure.** `.tl` reaches into the right gutter with a
negative `--inset` margin and is masked to nothing across it; `paintTimeline()` sets
`--out` on each role by how far it has crossed the column edge, which career.css turns
into blur + fade (on the role's CHILDREN — the role's own `settle` fill holds its opacity).
The roles' right padding is the gutter, so the last one scrolls fully into the measure.

⚠️ **The page's scroll drives the timeline sideways** ("Career: the timeline's lock" in
`js/more.js`). Scrolling down stops at the PIN (the top of the page whenever the timeline
starts in the upper half of the view there, so the first scroll on landing already drives
it; else section bottom on the view's bottom if it fits, else its top on the top) and spends the wheel sideways until the last role is
in; scrolling up rewinds it. Two paths, both needed: a cancelled `wheel` (smooth), and a
`scroll` fallback that puts the page back on the pin, because Chrome only lets the first
wheel event of a gesture be cancelled and keys never fire `wheel`. Nav jumps set
`jumping` so they can pass it. Touch screens (`hover: none`) get no lock; the timeline
snaps role by role instead — and snap is touch-only because a mandatory snap would undo
the lock's small `scrollLeft` steps.

**Case studies are not listed yet**: `cases.items` in `content/career.json` is empty (the
placeholder titles taken from the roles' highlights were inaccurate and are gone), and an
empty list renders one "Coming soon" card (`.cases-soon`) instead of the grid. A card with no `image` shows the placeholder plate; add `image`
(and `url` to make it a link) as they're written. A card with no `url` carries a "Coming
soon" badge over its plate (`.case-badge`, the photos index's `.pset-badge` restated);
giving it a `url` is what takes the badge off. The page has no meta line under the title
(the "2015 to today" span is gone); `.page-meta:empty` hides the empty one. The section
labels (`.career-label`) are set in `--ink` at ~1rem with the headings' text-stroke.

**Career is live in the nav** (`<a href="#career">` between Photos and Resources). It was a
"Soon" span for a while; the `.links .soon` rules are gone from `career.css` and `styles.css`.

**The resume button** sits inline with the title, far right (`head()` in `js/more.js`
takes an optional `action`; `.folio-head--action` is the two-column grid). Its URL is
`resume.url` in `content/career.json` — the v2 site's Google Drive download link
(`git show 8bda88c:js/main.js`, `renderResumeEmbed`), so the file is whatever is in that
Drive file today. Swap it for a committed PDF if you'd rather it be self-hosted.
The timeline is newest first, and the order is the order of `timeline` in that file.

⚠️ **The face has no `%` or `~`** (it does have `+ ( ) * ; # $ =`). The copy in
`content/career.json` says "percent" and "about"; check that when editing, or a
character is set in the fallback font. Dashes are fine — `fold()` handles them.

⚠️ **Instinct is two entries**: Manager, Product Design (Aug 2026 - Present, `now`; four Senior
Product Designers, design strategy, the internal design system) above Senior Product Designer
(Dec 2025 - Aug 2026). `content/career.md` carries the same two. The landing bio already says
manager of product design.

## Photographs (`js/photos.js`, `photos.css`)

The second section, and much the larger of the two. It registers itself as
`window.photoSection` and paper.js hands it the tail of the hash once the name is in
the corner; everything before that moment is shared machinery.

⚠️ **`js/photos.js` has to be loaded BEFORE `js/paper.js`.** Both are deferred, so
they run in document order, and paper.js reads `window.photoSection` on its very first
`route()` — which runs at the end of its own script. Swap the two `<script>` tags and
landing straight on a `#photos` URL silently falls back to the sheet.

Routes: `#photos` (the index), `#photos/<slug>` (a collection), `#photos/<slug>/<day>`
(one day open, deep-linkable) and `#photos/<slug>/play`.

⚠️ **The collection is painted once and the day is opened OVER it.** `paint()` diffs
what changed since the last call rather than re-rendering, or the cover, the lede and
all twelve stamps would restart every time a day is opened or closed.

### Where the content lives

Two static manifests under `content/photos/collections/`, both **generated from the
files themselves** rather than hand-written:

- `index.json` — the sets on the landing page, plus the loose frames under them.
- `italy-2026.json` — the written collection: twelve days, each with its stamp, its
  copy, its keepsakes and its frames.

⚠️ **EXIF is baked into the manifests at build time**, not read per request. It is why
the scan panel needs no API and no change to `api/content/list.js` (or to its duplicate
in `build/dev.js`). The numbers beside a photograph are that photograph's own.

⚠️ **The manifests are invisible to the photos listing API on purpose.** It filters
`content/photos/` on image extensions and does not recurse, so `collections/` and
everything under it is skipped — the grid never picks up a stamp or a cover.
⚠️ **And they are kept OUT of that function's bundle** (`excludeFiles` on
`api/content/list.js` in `vercel.json`). It reads `content/<category>` off the query
string, so Vercel's file tracer packs the whole of `content/` into it; with the Italy
selects that came to 392MB against a 250MB limit and the deploy failed. Nothing in it
reads `collections/`. Any other large folder that no category needs should go on the
same exclude.

**The day frames are the real selects** (`Italy Selects (V1)`, 463 frames), filed into
days by each frame's own EXIF date by `build/fill-collection.mjs` (see **Rebuilding the
assets**). The stand-ins are gone. `frames[0]` is still the photograph the stamp was
drawn from; where that frame is among the selects, the select (a later, brighter edit)
took its place. Two stamps were drawn from a photograph taken on ANOTHER day — the
Duomo (day 8) from Sep 5 and Bonus from Sep 9 — so those two photographs also appear in
their own day's grid. **Bonus has only its lead frame**: no select was shot on Sep 11.
The `.frame--standin` hatch is still in photos.css, unused.

⚠️ **There are no unwritten sets any more — those frames are all loose.** The date
clusters (`24 May - 3 Jun 2026` and the rest) were folders with a provisional date
title and no copy. They are gone from `index.json`'s `collections`, and every frame
they held is in `loose` (sorted newest first with the frames that were already there),
so the index is the trips plus the loose frames, filed by year. The plain-set route
(`paintPlainSet` in js/photos.js) is now unreachable but left in place; a set only
comes back if an unwritten one is added to `collections` again. Anything that
regenerates the manifest has to keep it that way.

⚠️ **The index is ONE CHRONOLOGY, filed by year, laid out like the writing spread**
(`paintIndex()` in js/photos.js, "One chronology" in photos.css; picked from variant 2 of
the prototype in `proto/`). There is no featured card and no split between trips and
loose frames: each year is one run, newest first, where a trip lands at its `start`
date as a wide plate (`.ptrip`, 21:8 cover, a caption line with the name in its `accent`)
among that year's loose frames, which sit in justified rows (`.prow`, 6px corners).
The years are a nav on the left built from the writing index's own classes
(`.index-list` / `.index-link`, filled chip for the current one), each year's counts on
rows of their own behind a Tabler `ticket` (trips) or `camera` (frames) (`yearCounts()`,
`.pcounts`, also in the card's header); picking one swaps the
white card on the right (`.pcard`, `--frame`, 20px corners, its own scroller) with a
short fade — `showYear()`, no route change. `year` lives in module scope, so coming
back from a trip lands on the year you left. ⚠️ The nav width is its own `--pnav-w`,
not `--index-w`, because `body.solo` zeroes that one site-wide. **On a wide sheet the nav
rests as a rail of two-digit years** ("26", `--pnav-rail`; `yearLabel()` wraps the century
in `.pyear-long`, which folds to nothing, so the text is still "2026") and opens on hover or
focus to the full years and counts, on the bare paper, PUSHING the card over (the column is
`auto` and follows the nav's width). It was an opaque panel laid over the card first; taken
out on request. The justified rows re-lay each frame of the push, so a frame can hop rows
mid-way. Resting, each year is a SQUARE the rail's width (the title carries the padding,
in its own em, so the two digits centre). The open is one ease-in-out curve
(`--rail-ease`, sine in-out, `--rail-dur` 175ms). ⚠️ The nav is also a scroll-reveal
block (`.sr`), and `.plates-scroll .sr`'s `transition` outranked `.pnav`'s and dropped the
width from it, so the push snapped in one frame whatever the curve; the rule is
`.plates-scroll .pnav.sr` and carries the reveal's opacity/transform entries too for width, padding, century and counts, after a 120ms
hover-intent `--wait` that closing skips. Picking a year folds it shut `photos.railRest`
(2500ms) later even with the pointer still on it (`.is-resting`, excluded by every open
rule), until the pointer leaves or keyboard focus moves on; ⚠️ the years' mousedown is
cancelled so a click doesn't focus them, or `:focus-within` would hold it open. Non-current
years sit at 45% opacity, the current one at full. Under 640px the years
are a row of chips over the card. `accent` is a saturation-weighted mean of the cover's
non-white, non-black pixels (`#735d43` for Italy), lightened in dark mode; recompute it
if a cover changes.

⚠️ **Day cards in a collection are still `.ploose`** (`--frame`, 20px corners, 32px
padding) with 6px-rounded photographs. The day view's frames (`.daygrid`) are a masonry at
each photo's own ratio, NOT square crops, outside the reading measure (capped at the 960px content
width, three columns, two on a phone). ⚠️ The columns are real `.daycol` elements filled in
ROW order (shortest column first, off the manifest's ratios) by `dayColumnsHTML()`, not CSS
`columns`, which reads down-then-across. **Keepsakes are cards in that grid**
(`dayItemsOf()`), among the frames of their moment: a keepsake is `[kind, note]` or an object
that can add `at` ("HH:MM", before the first frame at/after that EXIF time), `after` (a frame
index) or `image` + `w`/`h` (a scan). With no `at`/`after` they are spread through the day in
listed order. Tickets are drawn wide, receipts as tall slips, maps square., with the 1800px file in a `srcset`.

⚠️ **The lightbox (`openFrame()`) is appended to `<body>`, `position: fixed`, `z-index: 100`**
— the whole viewport on a white `--frame` ground, over the masthead, with no hairline on the
photograph, which is capped at the 960px content width. Because it lives outside the plates,
`paint()` closes it on every route. **The day view is on `<body>` too** (`fixed`, `z-index: 90`,
under the lightbox), on an opaque `--frame` ground, so the nav never shows through it.

⚠️ **Photographs carry no shadow, and the loose frames no hairline either.** `--plate-shadow` is a transparent no-op (kept as a
variable so the hairline rules that share it needn't change), and the scan stage's
`--stamp-shadow-lift` is gone. The **stamps** keep theirs — they are the perforated
objects, not photographs. Don't add a shadow back to a plate to make it read.

⚠️ **Italy 2026 is `"soon": true` in `index.json` while it is WIP.** `tripHTML()` renders a `soon`
trip as a `<div aria-disabled>` (no `href`) with a "Coming soon" badge over the photograph (`.pset-badge`) and a slightly muted cover
(`.ptrip--soon`), and `paint()` sends a deep link to `#photos/<slug>` back to the index. On
`localhost` / `127.0.0.1` (`LOCAL`) a `soon` set is open, so it can be worked on. Delete the
one line to open it on the live site; nothing else about the collection was touched.

### The trips without stamps (Montana 2024, Disney 2024, British Columbia 2025)

Three more written collections sit on the index as plates in their year's run
(`start` in each `index.json` entry is where they land; `feature` is no longer read). None has
engravings, so `paintCollection()` hands them to `paintDays()` (js/photos.js): the
cover, then one white `.ploose` card per day — a header line, then that day's frames in
the masonry — with no stamps, riffle, scan, day view or play button. The route
`#photos/<slug>/<day>` just scrolls to that day's card. Give a day a `stamp` and the
collection takes the stamp path with no other change.

⚠️ **They are built by `build/make-collection.mjs` from a spec in `build/collections/`**
(`npm install --no-save sharp` first, then `node build/make-collection.mjs
build/collections/<slug>.json`). The spec lists the kept frames by filename; days are
grouped by each frame's own EXIF date (a day can span several via `dates`), frames run
in the order taken, `accent` is computed from the cover, and the index entry is
upserted and re-sorted. It wipes and rewrites the collection's folder each run, so
dropping a frame from the spec removes it. Baseline JPEGs, 1800px / 760px / 2000px+1000px
cover, as above.

⚠️ **No copy was invented.** Day titles are empty, there is no lede, captions are only
what a sign in the frame says, and `place` is either a sign (Gibsons, Molly's Reach) or a
park identified from landmarks. Days are only the dates that have photographs (Montana
has nothing on Oct 6, Disney nothing on Dec 4). Fill titles / `lede` / `alts` in the spec
and re-run.

### The stamps

Twelve engravings, one per day, drawn from Luke's own photographs (the source art is in
Drive under `Photos/Italy/Stamps`, as `Day N.png` beside `Day N_real.jpg`).

⚠️ **The captions were CROPPED OFF the artwork and are re-set in the page's own face.**
The source images are a picture on a cream field with a typewriter caption beneath;
only the picture is kept, cropped inside its stippled border, so every stamp can share
one card, one aspect ratio and one themeable caption. The crop is two detections — the
artwork (anchored on its densest band and grown out to the paper, because min-to-max
swallows the caption and a longest-run truncates at a pale sky band), then a step
inside the stipple.

⚠️ **The perforation is drawn in CSS**, not baked into the artwork: four
`radial-gradient` masks, one per edge, intersected. Every layer has to be FULL SIZE in
its cross axis — a layer sized `pitch 51%` covers half the card and under `intersect`
the half it does not cover is unpainted, which is to say the bottom of the stamp
disappears. Where `mask-composite` is unsupported the card degrades to a plain
rectangle, which is a stamp with no teeth rather than a broken one.

⚠️ **The tilt comes from the data**, not from `Math.random()` at render. A random rake
re-rolls on every paint, so a stamp moves when you come back to the page.

⚠️ **The stamps are not lazy.** There are twelve and they ARE the page; one that has
not arrived is a blank cream card with a caption under it, which reads as a missing
image rather than as one on its way.

**The route.** ONE dotted line through all twelve in trip order, as a SERPENTINE:
every other row is reversed on screen (`.stamp-row--rev`, `direction: rtl`; DOM order
stays chronological), so the line runs along a row, U-turns in the margin past its last
stamp and comes back along the next. It never crosses a caption (the old Z-diagonal did,
and was taken out on request). Each stamp carries a numbered badge (`.stamp-num`, the
bonus day is `+`) because a right-to-left row needs one. ⚠️ Rows are built per VISUAL
line by `stampRowsHTML()` (4, or 2 under 900px via `STAMP_COLS`) and rebuilt when that
flips; a row of four wrapping two-by-two in one grid can't alternate. ⚠️ It is
**measured off the laid-out stamps** by `drawRoute()` and redrawn on resize, rather
than drawn into a stretched viewBox: the grid is fluid and the row turns are the only
real curves in it, so `preserveAspectRatio="none"` would flatten precisely the parts
that matter. ⚠️ `drawRoute` is **guarded against its own ResizeObserver** — it writes
to the DOM from an observer, which is the shape of a loop; it bails unless the box
actually changed size.

**The riffle.** Hovering a stamp flicks through the frames it stands for, each wiped
on from the left over the engraving rather than cross-faded. The images are built on
first hover, and only the first five of a day (`slice(0, 5)`: the busiest day has 114) —
twelve stamps times five frames is sixty photographs nobody has asked for yet. The first one shown is `frames[0]`, the photograph the engraving was drawn
from.

### Changing page and fading on (`swapIn()`, `markReveal()`, `watchReveal()`)

Moving between the photos index and a trip no longer cuts: the old page fades off
(`.plates-scroll.is-leaving`, 240ms), the new one is painted, and its blocks fade ON as
they come into view: `.sr` (fade + 16px rise), `.sr--fade` (opacity only, for the stamp
rows and route, which `drawRoute()` measures). One IntersectionObserver on the scroller;
blocks arriving together are staggered top to bottom (70ms apart). ⚠️ `markReveal()`
applies the start state with transitions OFF and forces a style flush, because the
paint functions read layout (`scrollTop = 0`) first: a plain class add then faded the
page DOWN and back up. Reduced motion shows everything at once.

### The trip lift (`liftTrip()` in js/photos.js, `.tripscan` in photos.css)

**Two styles, `photos.liftStyle`.** `'flip'` (the default): after the flight the photo
TURNS OVER (`turnOver()`, `.tripscan--flip`), lifting toward you, and its back
(`.tripscan-back`) is a blank sheet of cold-press paper in the illustration's own paper
colour (`#f1ede6`, sampled from `cover-art.jpg`; recompute if the art changes) with a
faint lit-noise tooth; the brush then paints the illustration onto that sheet.
`'crumple'`: the older version below, where the photo crumples, the illustration is
brushed over the photograph itself, and it flattens. Both share the flight, `prep()`,
`paintBrush()` (on `state.surface`: the back, or the photo) and the reveal.
⚠️ The turn and the lift are two animations on the individual `rotate` / `scale`
properties, not one keyframed `transform`: easing applies per keyframe segment, so a
0 → 90 → 180 transform with a lift at the midpoint slowed into edge-on and sped out of
it. The shadow narrows (`shade-turn`) as the card goes edge-on. The brush core tapers
in and out (`drawStroke()`): with a constant width and round caps, every stroke's first
frames were a circle, which on blank paper read as a blob.

A trip whose `index.json` entry has `coverArt` doesn't just navigate when its card is
clicked. The index card shows the PHOTOGRAPH (`cover`, Italy's is the Pantheon); the trip
page's banner shows the ILLUSTRATION (`coverArt` = the collection's own `cover`,
`cover-art.jpg`). The click flies the photograph from the card to the banner's exact rect
while `.plates-scroll` fades out (`.is-lifting`), then: it **crumples** (CSS transform
keyframes plus faceted crease shading drawn once on a canvas, `drawCreases()`, laid on
with `soft-light`), the illustration is **brushed over** it (`paintBrush()`: ~16 diagonal
bristle strokes into a mask canvas, the illustration composited through it `source-in`
every frame), and it **flattens** back out as the illustration. Once both are done the
scroller fades up (the lede and whatever else is in view fading on top-down under the
banner, the rest as it is scrolled to) and the overlay fades off, which only reads as the
banner's title arriving. Click or Escape skips to the end state. Tunables:
`photos.liftDur`, `crumpleDur`, `paintDur`, `flattenDur`.

⚠️ **The beats overlap the landing, and the heavy work sits in the settle.** The flight
(800ms) lands on a long soft ease (`LAND`, ~97% of the distance in its first half). At
55% of it, once the index has faded and the photo is moving a pixel or two a frame,
`prep()` moves the route (painting the whole trip page, a ~50ms frame), draws the crease
canvas and swaps in the full-size photo; the crumple starts at 80% and the brush ~200ms
after that, ~0.85s after the click. Doing the heavy work in the fast part of the flight
or mid-crumple was a visible hitch (the "jerky motion after the click"); waiting for the
flight to settle fully before crumpling read as a long pause after the click. Two
intermittent stalls were also fixed: the illustration is decoded into an `ImageBitmap`
in `prep()` (a plain `<img>` handed to `drawImage()` could decode synchronously on the
brush's first frame, ~120ms), and `.tripscan-paper` / `.tripscan-shade` carry
`will-change` so the crumple doesn't create its layer on its first frame. The crumple and flatten are ONE smooth ease each,
no double grab or overshoot, and the lifted shadow is its own element
(`.tripscan-shade`), not an animated `filter`. Measured: no frame over 34ms end to end.
The flight uses the card's WINDOW rect (`.ptrip-cover`), not the image's, and animates
the photo's hover zoom back to 1, or it pops by the zoom at takeoff.

⚠️ **The landing rect is measured, not guessed.** `bannerRect()` lays out a hidden probe
(`.tripscan-probe > .pcol > .pcol-cover`) in the plates, the same box as the scroller, so
the flight lands where the banner will be; `pagePainted()` measures the real banner once
the route has painted and wins if they differ. Change the trip page's top (anything above
`.pcol-cover`) and the probe has to learn it too.
⚠️ The brush is a canvas, not a CSS mask: bristles with their own weight and dry breaks
are what make it read as paint. Full-width horizontal passes were tried and read as a
scanner. The crease shading at full contrast read as low-poly art; it is kept faint.
The first version painted the REAL photo in over the illustration (a portrait snapshot the
painting was made from); it was taken out as boring. Don't bring back `coverReal`.

### The scan

Clicking a stamp gathers the other eleven toward the middle, flies the one you picked
into the centre of the sheet, and repaints the engraving into the photograph it came
from — brushed on, with a lamp riding the edge, sparkle along it, and that frame's
real EXIF printing in under it. The photograph and the day's title, date line and copy (to
its right, text centred) are centred in the view as one group (`.scan` is two tracks with
`justify-content: center`); the copy drops under the photograph below 900px. The EXIF is the lightbox's line of values
(`exifBits()`, shared by both), not a labelled table.

⚠️ **The ENGRAVING is masked away; the photograph is not masked in.** Built the other
way round first and it did not paint: with the photograph masked on top of an opaque
engraving it stayed invisible even after the sweep ended and its own `mask-image`
computed to `none` — loaded, on top, hit-testable, and not drawn until the layer
underneath was removed. Taking the engraving off instead leaves an ordinary opaque
photograph at the bottom of the stack and a resting state with no mask on it at all.
It is also the truer gesture: the brush is taking the drawing off the photograph that
was always underneath, not laying a photograph over a drawing.

⚠️ **The brushed edge is a DISPLACED GRADIENT**, not a straight wipe — an alpha ramp
pushed through `feTurbulence` + `feDisplacementMap`, low frequency across and high
down, so the ramp's iso-lines break into bristles. A plain `linear-gradient` mask reads
as a photocopier. The mask is 300% wide and TRAVELS (`mask-position`); animating the
gradient's stops instead re-rasterises the mask every frame.

⚠️ **The mask's plateaus are sized around the displacement.** The element sees one
third of the mask at a time and the filter pushes the edge up to 6.5% of the mask's
width either way, so the opaque run must reach past `0.333 + 0.065` and the clear run
must start before `0.667 - 0.065`. Hence the stops at 0.42 and 0.58 — tighten them and
the engraving is breaking up before the brush has touched it, or a rag of it survives
at the end.

⚠️ **The flight is a centre-based FLIP** (`translate` from centre to centre, scale from
`offsetWidth`). The stamp is pinned on an angle and `getBoundingClientRect` on a
rotated element returns the axis-aligned box AROUND it — a box a couple of percent too
wide, which is a couple of percent of scale error arriving exactly at the handover.

⚠️ **`paint()` has a floor under it.** Everything downstream hangs off the flight's
`finished` promise, and animations are frozen while the tab is in the background — so
opening a day and glancing at another tab would come back to a stamp sitting in the
middle of the sheet doing nothing.

### Play

⚠️ **`play` is not a slideshow and not a run of modals.** It clears the page below the
banner and lays the whole trip out in one continuous field — no steps, nothing to page
through. The cover stays, because it is what says which trip this is.

**It is broken up by DAY MARKERS** (`playDaysHTML()`, `.pgday` in photos.css): each day is a
section with a big two-digit number in a square chip down the left (the index's year rail
restated; the bonus day is `+`), sticky so it holds at the top while its day scrolls past,
beside the day's title line and the day view's own grid (`dayItemsOf()` / `dayColumnsHTML()`),
so the keepsake placeholders land among the frames here too. A frame opens in the lightbox
within its own day. Under 640px the marker leads the title line instead of hanging beside it.
`body.gallery .pcol-actions` carries a top margin, since the lede that spaced the button off
the banner is hidden in this view.

### Tuning it live

`photos.scanDur = 9000` to watch the brush work, `photos.riffle`, `photos.flyDur`,
`photos.enabled = false` for a hard cut. Same pattern as `paper`.

⚠️ **`--sheet-pad` is hoisted out of `.sheet`'s padding** (styles.css) so the full-bleed
cover can negate it exactly. And the negative margin is on the SURFACE, not on the
cover: `overflow` clips to the padding box, so a bleeding child of a scroller whose
padding box stops at the text column is simply cut off there.

⚠️ **The collection cover is no longer full bleed.** `.pcol-cover` is a 16:9 banner at the
960px content width (`max-height: 90%`, 20px corners, title sized in `cqw` off the banner),
and the lede, `.pdays` and `.pgallery` share that width. The lede is set like the writing
page's `.prose` (Geist, `clamp(0.95rem, 1.2vw, 1.1rem)`, 1.9 leading, `--ink`, ragged right),
no longer justified Wingman. The `.bleed` rule is still in
photos.css but nothing uses it; under 640px the banner goes back to `height: 78%`.

⚠️ **`.pcol` carries `height: 100%`** and it is load-bearing. A percentage height
against an auto-height parent computes to `auto`, so without it the 90%-tall cover
quietly falls back to its image's intrinsic ratio — on a wide sheet, a photograph
taller than the window with its byline below the fold. For the same reason the
dog-ear clearance sits on `.pcol` / `.pindex` rather than on `.plates-scroll`: a padded
scroller shortens its own content box, and the cover measures against that. The headroom above
the banner (`padding-top` on `.pcol`) is the day view's top padding, for the same reason.

### Rebuilding the assets

Not a committed build step — `sharp` is deliberately absent from `package.json` (see
**Photos**, below), and the source art lives in Drive. It was a one-off:

- **Stamps** → `content/photos/collections/italy-2026/stamps/*.webp`, cropped inside
  the stipple, 700px long edge, WebP q80.
- **Photographs** → `photos/` at 1800px and `thumbs/` at 760px; `keepExif()` on the
  full size, because the scan panel is the whole reason that data is there.
- **Cover** → `cover.jpg` at 2000px, `cover-sm.jpg` at 1000px.
- **Day frames** → `node build/fill-collection.mjs italy-2026 "<folder of selects>"`.
  Unlike make-collection.mjs it edits the hand-written manifest in place, touching only
  `frames`: each day keeps its lead, the rest is rebuilt from the folder by EXIF date,
  and files the manifest stops naming are deleted. Already-encoded frames are reused
  (`--force` re-encodes). ⚠️ It strips the GPS block that `keepExif()` would otherwise
  publish. ⚠️ It finds the stamp's own photograph among the selects by CORRELATION at
  32px, not by difference: the selects are a re-grade of the same frames. ⚠️ The Italy
  cameras were on Atlanta time (−6h); no select crosses midnight in Italy, but check
  that for a new folder.

⚠️ **Write them BASELINE, not progressive.** fill-collection.mjs gets mozjpeg's savings
(trellis, quant table 3, ~25% smaller, no visible change at 1:1) by passing those options
WITHOUT `mozjpeg: true`, which would switch progressive back on. sharp's `mozjpeg: true` preset writes
progressive scans, and the 2400px progressive cover would not rasterise in Chrome at
all: the element laid out, the bitmap drew fine into a canvas, and the page painted the
placeholder behind it — while `img.decode()` on it hung the renderer outright. The
1000px version of the same file was fine. Baseline at a sane size is what actually
shows up.

⚠️ **`build/dev.js` had no `.webp` in its MIME map** and served the stamps as
`application/octet-stream`. Fixed there; Vercel gets it right on its own.

## Routing

`vercel.json` has no rewrites: `index.html` is served statically at the root and every
section is a hash route. Its only routes are two redirects, `/v1` and `/v1/*` to
https://v1.lukevz.com (temporary, so the domain can still change). `build/dev.js`
resolves `/` to `index.html`.

## Backend

The chat API, the vault index, the KB-gap pipeline, and the Instagram photo sync all
still run. The chat's front end is the card deck's hero window (`#chat`, `js/deck.js`); the paper
site has none.

## Chat Assistant (api/chat.js)

The chat tab answers in Luke's voice, streaming from Google Gemini via its OpenAI-compatibility endpoint. Knowledge comes from the **second-brain vault** (`/content/second-brain/`, an Obsidian-style vault — see its `AGENTS.md` for authoring conventions) through **agentic hybrid retrieval**, not prompt stuffing:

- **Indexing (build time, local):** `npm run index` (`build/index-vault.js`) walks the vault, chunks by `##` heading (whole notes under ~300 words stay one chunk), prepends title/tags/dates/status into chunk text, runs a synthesis pass (groups by MOC/tag/year, Gemini Flash-Lite writes first-person `type: synthesis` summaries, cached by group hash), embeds with `gemini-embedding-001` (1536 dims, cached by chunk hash), builds BM25 stats, and emits the committed `src/data/brain-index.json`. Needs `GEMINI_API_KEY` (in `.env.local`; `set -a && source .env.local && set +a` first). Deliberately NOT run on deploy — Vercel has no key and would null out the vectors. **Re-run `npm run index` after editing vault notes, and commit the regenerated index.**
- **Retrieval (request time):** `api/_lib/retrieve.js` brute-forces the index in memory — BM25 + vector cosine fused with reciprocal rank fusion, with tag/type/after_date filters. No vector DB.
- **Agentic loop:** `api/chat.js` exposes `search_notes` and `count_notes` tools; the model calls them up to `MAX_TOOL_ROUNDS` (5) before answering. The final answer is emitted to the client as OpenAI-style SSE deltas, so `js/chat.js` needed no changes. Only `bio.md`, `out-of-scope.md`, and `now.json` remain always-in-prompt (`loadCoreContext()`); the classifier is grounded in the vault's note-title outline, not the full corpus.
- **Cost guards:** per-IP rate limits (20/min, 300/day), a global daily token ceiling (`CHAT_DAILY_TOKEN_CEILING`, default 2M, tracked in KV) that returns a graceful in-voice message when exhausted, and a Cloudflare Turnstile gate: the first message of a session must carry a token (server answers `403 turnstile_required`, `js/chat.js` solves an interaction-only widget and retries), then a signed HttpOnly cookie (`chat_pass`, 2h) covers the conversation. `TURNSTILE_SECRET_KEY` unset = gate off (local dev / rollback lever). The public site key is inlined in `js/chat.js`. Limits and the pass are keyed on `ipBucket()` (the IPv4 address, or an IPv6 /64), and the pass is signed over it, so a changed network means one silent re-solve. ⚠️ With KV unreachable the limits and the ceiling count in the instance's memory (`memHit()`, `memTokens`): neither open nor closed, on purpose, so visitors are not cut off by an outage. The local model also takes one chat at a time per network (`acquireNetworkTurn()`): a second request from the same network waits up to 6s for the first, then is treated as a full house (Gemini fallback).

**Three kinds of questions (handled in `buildSystemPrompt()`):**
- **Real questions about Luke** (life, work, plans, considered opinions, biography): answered only if covered by the knowledge base; otherwise it redirects to DM rather than guessing. Out-of-scope topics (`out-of-scope.md`) are politely declined.
- **Light / fun / playful** (silly hypotheticals, pop culture, banter — e.g. "do you like Darth Vader"): the bot plays along with a short, off-the-cuff in-voice riff instead of cold-redirecting. Throwaway opinions on trivial stuff may be improvised; anything non-trivial (real facts, numbers, serious positions) stays grounded in the KB.
- **Free-assistant abuse** (math, facts, definitions, coding help, "write me X" — e.g. "what is the square root of pi"): NOT answered, to avoid burning tokens acting as a free general-purpose chatbot. The bot deflects with one short, funny in-voice line and nudges back toward asking about Luke. Light small talk aimed at Luke ("how are you", "hey") always gets a brief natural reply.

The system prompt also leads with a distilled **"HOW I WRITE"** voice block (hoisted out of `voice-and-tone.md` so the model actually weights it): short 1-3 sentence replies, contractions, lead-with-the-conclusion, Luke's filler words, and banned LinkedIn/chatbot phrasing.

**Voice examples (`content/about/conversations.md`):** a fill-in worksheet of `Q:` / `A:` pairs in Luke's real words. `loadVoiceExamples()` parses it (only pairs with a non-empty answer are kept, so it works incrementally) and `buildSystemPrompt()` injects them as a prominent `<my-real-answers>` few-shot block — the strongest signal for matching Luke's voice. It's excluded from the main KB blob so it isn't buried. Empty file → block is omitted entirely. Harvest good answers from the gap pipeline into this file over time to keep tightening the voice.

**The chat UI is v2's, and it is not in this repo.** The dock island, the full
`#chatOverlay`, `js/chat.js` (history, streaming, the Turnstile solve, mock mode via
`?chatmock=1`) and `js/main.js`'s `gotoSite()` all live in `Lukevz/digital-garden-v2`,
whose `CLAUDE.md` documents them and whose deploy still runs them. A v3 chat UI should
start from `js/chat.js` there: it owns the transport and is container-agnostic.

**The chat pointing at the site itself (`mocs/Site MOC.md`):**

The chat can end an answer with a link into the site ("wrote the whole thing up [here](/#writing/the-search-for-the-best-todo-app)"). Three pieces have to agree for that to work:

1. **One note holds the map.** `content/second-brain/mocs/Site MOC.md` is the single continuously-updated note describing every section and the real route to it, with a `##` per section so each one is its own retrievable chunk ("do you have photos" hits the Photos chunk). **When content is added to a section, update that note and re-run `npm run index`** — it is the only place the routes live. Individual topic notes also carry the route of the post they came from, inline in prose, which is what makes a topical query ("todo apps") retrieve a chunk that already contains the link.
2. **The prompt allows it, narrowly.** A `MY SITE` block in `buildSystemPrompt()` tells the model to copy routes **verbatim** from search results, never to assemble a slug, to vary the link label, and to cap it at one link per reply. Slugs are derived from filenames (`filenameToSlug()`), so a guessed one is usually wrong: "2024 – Year in Review" is `2024--year-in-review`, with two hyphens from the en dash.
3. **The renderer navigates in place.** In v2, `internalTarget()` in js/chat.js sent a site route through the router instead of opening a tab. v3's routes are the same hash routes, so a v3 chat UI should do the same.

⚠️ Renaming a writing post changes its route, which silently breaks whatever the vault says. Grep `content/second-brain/` for the old slug when renaming a file in `content/writing/`.

**Question capture + gap tracking (KV-backed):**
- Every visitor question is classified by a second Gemini call (`classifyQuestion()`) as `general`, `personal_covered`, or `personal_gap`. This runs in parallel with the streamed answer and is awaited before the response ends, so it adds no latency to the first token and never blocks chat (all KV/classify calls are best-effort, wrapped in try/catch).
- Every question is appended to a capped Vercel KV list (`chat:questions`, last 1000).
- `personal_gap` questions are upserted into a deduped gap to-do list (`chat:gaps`, hashed by normalized topic) with a `suggestion` phrased for Luke to answer, plus a count and example questions.

**Reviewing captured data:** `GET /api/chat-insights?key=SECRET[&limit=N]` returns the recent questions and the gap to-do list as JSON. Requires env var `CHAT_INSIGHTS_KEY`; wrong/absent key returns 401/500. Uses the same Vercel KV database as the guestbook.

**Resolving gaps:** `POST /api/chat-insights?key=SECRET` with body `{ "resolve": ["<gap key>", ...] }` (or `{ "resolveAll": true }`) removes answered gaps from the to-do list. Same key auth.

**Gap auto-resolve after indexing (`build/check-gaps.js`):**

⚠️ `chat:gaps` is **append-only until something resolves it**. `api/chat.js` writes a gap the instant a question misses and nothing ever re-examines it, so a gap logged in June still shows up after you answer it in July. The auto-resolver is what closes that loop.

It runs as the tail of `npm run index`, and **only when the rebuild actually changed something** — `indexVault()` now returns `{ changed }`, computed from a signature over the sorted chunk hashes (`contentSignature()`). `generatedAt` moves every run and embeddings are a pure function of chunk text, so neither counts as a change. Unchanged vault → the whole check is skipped and no tokens are spent.

When it does run, for each open gap it calls `searchNotes()` from `api/_lib/retrieve.js` — **the same retrieval the live chat uses**, against the index just written, which is why a "covered" verdict here means the bot really can find the answer. Gemini Flash-Lite then judges the retrieved chunks into one of three verdicts, and `COVERED` + `OUT_OF_SCOPE` get POSTed to the resolve endpoint:

- `COVERED` — the notes now answer it. Also catches junk gaps (a question fragment, or the bot's own clarifying question echoed back as a "topic").
- `OUT_OF_SCOPE` — `content/about/out-of-scope.md` says never to engage. The answer path already declines these; the classifier in `api/chat.js` doesn't get the out-of-scope list, so it files them as to-dos anyway.
- `OPEN` — stays on the list. **The judge is deliberately strict and fails closed**: topically-adjacent doesn't count, and any error (retrieval, API, bad JSON) leaves the gap OPEN so a transient blip can't quietly empty the to-do list.

Commands: `npm run index` (rebuild + conditional re-check), `npm run gaps` (re-check now against the committed index, regardless of change), `npm run gaps -- --dry-run` (print verdicts, resolve nothing), `npm run index -- --no-gap-check` (rebuild only).

Skips with a one-line note (never an error) when `CHAT_INSIGHTS_KEY` or the Gemini key is missing, so it's safe on any machine or CI runner. **`CHAT_INSIGHTS_KEY` is not in `.env.local` by default** — add it (`vercel env pull`) if you want local `npm run index` to resolve gaps; otherwise the CI workflow below is what does it.

**Daily automation (GitHub Actions):**
- `.github/workflows/kb-gaps-digest.yml` (daily cron + manual `workflow_dispatch`) runs `.github/scripts/kb-gaps.mjs`, which fetches the gap list and upserts ONE GitHub issue labeled `kb-gaps` with a checklist. When no gaps remain, the issue is closed. Answer the gaps from Claude Code mobile: open the repo, say "answer these KB gaps", Claude branches → writes answers as notes in the `content/second-brain/` vault (per its `AGENTS.md`) → re-runs `npm run index` to regenerate the committed `src/data/brain-index.json` → opens a PR.
- `.github/workflows/kb-gaps-autoresolve.yml` (push to `main` touching `src/data/brain-index.json`, + manual `workflow_dispatch` with a `dry_run` input) runs `build/check-gaps.js`. **This is the reliable half of gap resolution** — it triggers on the committed index changing, so it doesn't matter who rebuilt it or whether they remembered a trailer. Verdicts land in the run's step summary.
- `.github/workflows/kb-gaps-resolve.yml` (on PR merge) runs `.github/scripts/kb-resolve.mjs`, which reads `Resolves-KB-Gap: <key>` lines from the merged PR's title/body and POSTs them to the resolve endpoint. Now mostly redundant with autoresolve, but kept because it clears gaps immediately on merge and handles the case where a gap was answered by editing `content/about/` rather than the vault (no index change → no autoresolve trigger).
- Required GitHub repo secrets: `CHAT_INSIGHTS_KEY` and `GEMINI_API_KEY` (Settings → Secrets and variables → Actions). Optional repo variable: `CHAT_INSIGHTS_URL` (defaults to `https://lukevz.com`).

**Env vars:** `GEMINI_API_KEY` (required — Google AI Studio key on a billed project), `GEMINI_MODEL` (answer + classify model, default `gemini-3.1-flash-lite`) / `GEMINI_CLASSIFY_MODEL` (optional override if classify should use a different model than the answer call), `CHAT_INSIGHTS_KEY` (required to read insights), and Vercel KV vars (`KV_REST_API_URL`, `KV_REST_API_TOKEN`, auto-configured by Vercel) for capture/gap persistence. Without KV vars (e.g. local dev), chat still works and logging is silently skipped.

## Photos (Instagram sync)

The photos grid is served from `content/photos/` by `/api/content/list?category=photos` — a directory listing, **not** a live API call (unlike Videos, which hits the YouTube API on every load). New Instagram posts arrive via a daily sync that commits image files into the repo.

**Why sync-and-commit rather than a live fetch:** the grid keeps working if Instagram is down or the token lapses, images are self-hosted (Instagram CDN URLs are signed and expire), and photos can be curated.

- **`.github/workflows/instagram-sync.yml`** — daily cron (14:00 UTC) + manual `workflow_dispatch` (with `carousel_mode` and `max_posts` inputs). Runs the sync, and if anything new arrived, opens a PR so photos get a visual review before reaching the site.
- **`.github/scripts/instagram-sync.mjs`** — pulls `/me/media` from the Instagram Graph API, skips videos/reels, expands carousels (all slides by default), and writes each photo at the folder's conventions: **2048px long edge** in `content/photos/`, **800px** in `content/photos/thumbs/`, same filename in both. Requires `sharp` (installed by the workflow with `npm install --no-save`, deliberately NOT in `package.json` — it is a ~30MB native dep and Vercel installs devDependencies during the site build).

**Filenames encode ordering — this matters.** Files are named `YYYY-MM-DD HHMM <slug>.jpg` (slug derived from the caption, falling back to the shortcode). `api/content/list.js` sorts on that prefix, then mtime, then name. **Git does not preserve mtimes**, so on a fresh Vercel clone every file stats within the same second — a dated filename is the only ordering that survives a deploy. Undated legacy files fall back to mtime and sort below the dated ones. Renaming a photo is safe (the manifest keys on shortcode, not filename) as long as the date prefix is kept.

⚠️ `build/dev.js` contains a **duplicate copy** of this photos-listing logic for local dev. Keep the two sort implementations identical or the grid will reorder on deploy.

**EXIF in the photo detail.** Each listed photo carries an `exif` object (camera, lens, focal length + 35mm equivalent, aperture / shutter / ISO, date, pixel dimensions); v2's photo detail panel showed it, and v3's collections bake EXIF into their manifests instead. `api/_lib/exif.js` parses it — a dependency-free JPEG APP1/TIFF reader, shared by `api/content/list.js` and `build/dev.js` so the two listings can't drift on this. It reads only the first 256KB of each file (the DSCF originals run 5MB+ and the grid asks about all 60-odd at once) and memoizes on path+mtime+size.

Every field is optional and the panel renders whatever survived: **Instagram strips EXIF**, so synced photos show only pixel dimensions plus the date recovered from the filename prefix (`list.js` fills that in). Dimensions come from the SOF frame header rather than EXIF, so they describe the file actually being served.

**`content/photos/instagram-sync.json`** records every post shortcode already handled (including video posts, so they aren't re-examined). A post is downloaded **once, ever** — which is what makes curation possible: **deleting a photo from the repo is permanent**, the sync will not re-add it. To deliberately re-pull a post, remove its entry. The file is ignored by the grid (the listing only matches image extensions). If a carousel only partially downloads, the whole post is rolled back off disk and retried next run, so half-imported albums never reach a PR.

**Env / secrets:**
- `INSTAGRAM_ACCESS_TOKEN` (required repo secret) — long-lived Instagram token. Needs a Creator or Business account; the old Basic Display API was shut down in December 2024, so this uses Instagram API with Instagram Login.
- `IG_PAT` (optional repo secret) — a PAT with `secrets: write`. Long-lived tokens expire after ~60 days; the sync refreshes on each run but a refreshed token is only useful if it replaces the stored secret, which `GITHUB_TOKEN` cannot do. Without `IG_PAT` the sync still works, but the token must be re-minted by hand before it lapses (the run summary reports days remaining).
- Opening PRs with `GITHUB_TOKEN` requires **Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests"**.

## Content Sources

Weather (Open-Meteo), YouTube oEmbed music metadata, and the v2 background image were
all consumed by the v2 front end. They are documented in `Lukevz/digital-garden-v2`;
nothing here reads them.
