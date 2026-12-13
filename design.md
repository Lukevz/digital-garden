Never allowing word orphans/widows (one word per line)

# Design Guidelines

Principles and UI conventions for `lukevz.com`.

## Typography & Text Wrapping
- **No orphans or widows:** Use `text-wrap: pretty` (on hero display headings and editorial copy) alongside non-breaking spaces (`&nbsp;`) on short final phrase pairs (`big&nbsp;ones.`, `and&nbsp;Studiolo.`) so a single word never lands alone on a final line across breakpoints.
- **Type pairing:** `Space Grotesk` for display headings (`h1`, `h2`), `Inter` for editorial body prose, and self-hosted `Geist Mono` (`--code` and `--label`) for terminal output, commands, eyebrows, metadata, breadcrumbs, and blueprint specs (`font-variant-ligatures: none`).
- **Stream in place:** Reveals and typing animations lay out wrapped copy in its final coordinates first (`visibility: hidden -> visible` tokens with a zero-width caret anchor) so text never reflows upward or shifts surrounding elements mid-stream.

## Shapes, Radius & Chrome
- **Unified corner radius:** Use `--edge-r: .8rem` (`--term-r`) consistently across cards, terminals, buttons, badges, pills, frames, and skeleton blocks — no mix of sharp `2px` boxes and `8px` cards.
- **Round dots, no squares:** Section eyebrow indicators, skeleton dots, and active outline markers use `border-radius: 50%` (`999px` on tracks).
- **Minimal header bar:** The terminal bar places the sidebar collapse/expand icon at the far left (no traffic-light window dots), centers the title (`$ lvz cli`), and keeps metadata pills (`EXPERIMENTAL`) muted and borderless (`var(--tint-bg)`, `var(--dim)`).
- **Clean button states:** Hover states transition color, border, and fill cleanly without corner-slicing pseudo-elements or jagged mask effects.

## Layout & Workspace Geometry
- **Asymmetric split workspace (desktop `>= 1240px`):** `1/3` interactive CLI rail/panel on the left and `2/3` active section workspace on the right, framed by uniform outer margins (`--hero-pad`) and a tight gutter (`--hero-gap`). Collapsing the CLI shrinks it to a vertical `5.2rem` rail while expanding the right pane.
- **Section framing & navigation:** Omit numeric prefixes on section headers in favor of interactive `HOME / <SECTION>` breadcrumbs where `HOME` returns to the Hero. Keep section switches grounded with a fast, layout-matched skeleton loader (`#sec-skel`) before revealing content.
- **Inline brand context:** External product links in the hero include crisp inline favicons with text-only underlines so decorations never strike through icons.

## Motion & Transitions
- **Card-to-canvas expansion:** Case studies expand directly from the clicked card’s bounding box (`clip-path: inset(...)` FLIP morph) to reveal the interactive canvas within it, and reverse back into the card on close.
- **Hero launch choreography:** `launch hero` traces perimeter blueprint rulers and live measured dimensions (`.spec`), streams hero copy in place, holds all resting positions and opacity, and fades only the guides out once finished.
- **Always respect `prefers-reduced-motion: reduce`:** Skip non-essential motion cleanly and land directly in the settled state.

## Theme & Terminal Tokens (Vercel Geist Terminal + Time-of-Day)
- **Three theme palettes:** Automatic Atlanta time-of-day themes (`morning`, `afternoon`, and `night`, overridable via `/theme`) sharing unified CSS custom properties (`--ground`, `--surface`, `--card`, `--panel`, `--hi`, `--ink`, `--soft`, `--dim`, `--line`, `--tint-bg`, `--tint-bg-hi`) layered beneath the WebGL light canvas.
- **Semantic terminal states:** User messages in `#log` sit inside subtle rounded tint pills (`.log .you`); status progression uses quiet metadata while success/output (`hero launched.`), interactive links (`--v-blue`), errors (`--v-red`), and warnings map to Geist semantic colors.
