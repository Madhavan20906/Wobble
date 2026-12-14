# UI audit (Phase 0, before the redesign)

Captured 14 Dec 2026 from the production build (`npm run build`), driven by `scripts/shots.mjs`
with Chromium's fake microphone playing the synthetic fan WAVs and the in-app synthetic demo.
Screens at 390 × 844 and 1280 × 900. The app had one theme (dark), so the dark set is the whole
"before". Images: [`docs/ui-audit/before/`](ui-audit/before/).

Baseline before any change: `npm test` 22/22 pass, e2e 15/15 pass (after one fix to the e2e
runner: it spawned `npx`, which does not resolve on Windows; it now runs Vite through `node`).

## Verdict in one line

It works and it is honest, but it looks like **a generic dark dev dashboard**: teal-on-navy,
rounded cards, system font, emoji icons. Nothing in a thumbnail says "machines" or "workshop",
and the two things that matter (RPM and verdict) sit below the fold on a phone, under a
plot and a row of zoom chips.

## Global

| # | Problem | Evidence | Severity |
|---|---|---|---|
| G1 | Default "AI dashboard" palette: teal accent on #0b1014 navy, red/green tinted boxes. Unrecognisable in a 5-second clip. | every shot | high |
| G2 | One dark theme only; unreadable in a bright workshop (the real context of use). No light mode, no system-preference follow. | every shot | high |
| G3 | System font stack only; RPM numerals are not tabular, so the number jitters as it changes. No display face; no hierarchy beyond size. | 05, 06 | medium |
| G4 | Teal is used for *everything*: primary button, active tab, live trace, selected chip, brand. Signal colours (red/green) are also used as decoration (card fills). Colour carries meaning alone (verdict box colour). | 05, 06 | high |
| G5 | Emoji and Unicode glyphs as icons (◉ ▤ ✎ ◎ ⚙ in tabs, 📈 and ✕ in tables, ✓✓). Render differently per platform; 📈 is a colour emoji in a mono UI. | 12 | medium |
| G6 | Wall of rounded bordered cards (`.card`, `.verdict`, `.seg`, chips), 10–16 px radii everywhere. | 06b, 14 | medium |
| G7 | Fixed tab bar has no safe spacing in long pages; toast overlaps content and buttons (it sits over the verdict and the actions). | 05 desktop, 12 | medium |
| G8 | No visible keyboard focus style beyond browser default; no `prefers-reduced-motion`, `forced-colors` or `prefers-contrast` handling. | CSS | medium |
| G9 | Desktop (1280) is the phone layout stretched to 760 px; the side space is unused, the tab bar spreads five tiny labels across 2 560 px. | *--1280 | low |
| G10 | Full re-render of the Check screen on every `resize` event (closes open `<details>`, loses scroll, repaints the plot). | found while scripting | medium |

## Check (the video screen)

| # | Problem | Severity |
|---|---|---|
| C1 | **Hierarchy is upside down.** On a 390 px phone the RPM and verdict start at ~700 px, below the button, progress bar, status, plot and zoom chips. The first thing on screen is a select box. | high |
| C2 | The primary action ("Check (8 s)") is at the top, out of the thumb zone, and becomes a red "Cancel" while recording; red = fault elsewhere, so recording looks like an error. | high |
| C3 | Recording state is two thin bars and a "-15 dBFS · Signal OK" string. No sense of "listening", progress is a 6 px strip. | high |
| C4 | Spectrum: labels collide (`2BP ~150 3BP`), BP is purple, mains grey, orders white dashed; colours have no legend except a 9 px "teal now · orange baseline" string. The plot does not *explain* how the speed was found. | high |
| C5 | No baseline vs now emphasis: an imbalance shows two near-identical lines; the 1× rise that *is* the verdict is not marked. | high |
| C6 | Verdict box: tinted fill + coloured title, no shape, no date, no "vs baseline of …". Colour-only meaning. | high |
| C7 | Six equal-weight actions in a grid (Save baseline, Add to log, Share, Export WAV, Save as demo sample) plus two checkboxes: no single next step. | medium |
| C8 | Weak signal is a small pill; "no signal" shows an empty white bar where the number should be (17). | medium |
| C9 | Permission denied / unsupported / errors are a one-line grey status string ("Could not record: Not supported"), easy to miss, no next step (20, 21). | high |
| C10 | "SYNTHETIC DEMO" label is grey 14 px text above the plot; easy to miss in a screenshot. | medium |
| C11 | Machine select shows "Demo table fan (synthetic) (fan, 3 b…" truncated at 390. | low |
| C12 | Segmented control label "Contact (phone on machine)" wraps to two lines. | low |

## Report image (`report.ts`)

R1 Dark dashboard card, same teal; not something a mechanic hands a customer. R2 No disclaimer
that it is a phone measurement. R3 Large empty verdict block (fixed 300 px height). R4 No
signature line, no machine "nameplate". R5 No print stylesheet.

## Machines

M1 List = stacked cards with a run-on sentence each. M2 Detail: two-row history chart in
teal/pink with orange baseline dots; no legend tying "orange" to "baseline" except body text.
M3 The checks table overflows at 390: date, verdict and note wrap into 7-line rows, action
buttons stack (📈 / Set baseline / ✕) and the toast covers the header. M4 Delete uses
`confirm()`, edit form hidden in a `<details>` card at the bottom.

## Test log, Lens, Settings

L1 Test log: the form comes before the results; the summary table that proves iteration is
small, plain and below the form. L2 Lens: a long yellow warning box dominates; controls are a
loose row of inputs; the output canvas has no frame or labels. L3 Settings: one long card of
`label: input` rows with justify-between, inconsistent widths, checkboxes left-aligned among
right-aligned controls; no theme setting.

## Honesty / behaviour notes (not changed by this redesign)

- **Synthetic "loose guard" demo reads 203 RPM**, a sixth of the real 1218 RPM (the extra
  harmonics and half-orders move the comb search to a sub-multiple). The verdict ("Something is
  loose") is right, but the speed is wrong and is stored in history. This is DSP behaviour,
  out of scope for a UI change (`src/dsp/*` is frozen); flagged for the owner. The UI must not
  hide it: the new design shows the number as measured.
- Headless Chrome with prompts denied reports "Not supported" rather than "denied"; the
  review script simulates a real `NotAllowedError` instead.

## What to keep

Plain-language verdicts, the order table, the A/B switches, the honest "SYNTHETIC" labelling,
offline-first, no runtime libraries, the tiny bundle (29 KB gzip).

---

# Resolution (Phase 1–5, after the redesign)

Every finding above was addressed by the "Workshop instrument" rebuild (see `docs/DESIGN.md`).
Evidence: `docs/ui-review/` (matrix 390 / 768 / 1280 × Shop floor / Night shift, plus special
states) and `docs/ui-review/checks/` (keyboard, reduced motion, forced colours, colour-blindness,
Tamil/Hindi at 360 px, coin-moment filmstrip).

## Critique loops

**Loop 1** (390 px, Shop floor), found and fixed:
- Empty readout showed "—" as a grey bar with "RPM" pushed right → the number row is hidden until a
  reading exists; the dial at rest plus "No reading" carries the state.
- Job card callouts overlapped when several orders rose → callouts sorted by rise, placed on two
  rows, never overlapping.
- Nameplate spec truncated with an ellipsis ("BASELINE …") → wraps.
- Ledger numbers wrapped ("83.3 / %") → numeric cells never wrap; summary headers shortened.
- At 390 × 844 the verdict started below the Check key → smaller dial and numeral on ≤ 480 px,
  mode hint hidden once a result exists.

**Loop 2** (full matrix, both modes, desktop), found and fixed:
- Desktop Check stacked the tag far below the fold → two columns: instrument and actions left;
  tag, spectrum and numbers right.
- Action buttons squeezed into a phantom 3-column grid from 720 px ("Save as healthy baseline" on
  three lines) → one 2-column grid at every width, columns allowed to shrink.
- Tamil at 360 px overflowed by 5 px (a long word set the grid's minimum) → fixed with the same rule.
- Logbook baseline row used a colour fade (gradient, banned) → solid surface + caution-yellow edge.
- Saving a baseline left the nameplate saying "No baseline yet" → nameplate refreshes on save.
- Settings inputs ran the full 1100 px width on tablets → capped at 560 px.
- Toast stayed in the accessibility tree while invisible → hidden when faded; its text goes to the
  persistent live region; boxed in forced-colours mode.

**Independent review** (a separate reviewer agent scored the screenshots: direction 8, phone
hierarchy 6, honesty 5, light/dark 7, craft 7). Acted on:
- Check key let text show through the gap above the tab bar → the dock is opaque and sits flush on
  the tab bar; toasts moved under the header so they never cover the stamp.
- Logbook speed axis stretched a 1 RPM change across the strip → minimum range ±4 % (≥ 50 RPM) for
  speed and 6 dB for vibration.
- A reading far from the baseline speed looked confident (loose demo, 203 vs 1218 RPM) → the tag
  now says "Speed … is far from the baseline's … RPM. It may have locked onto a different peak:
  check again before acting." (UI only; the verdict logic is unchanged.)
- Before → after ledger figure was a boxed KPI tile → ruled ledger band, no box.
- Synthetic stamp collided with the Hindi verdict stamp at 360 px → both stamps share a wrapping row.
- Gallery healthy frame used a machine name without "synthetic" → renamed "Synthetic fan".

Declined, with reason: localising tab labels and secondary buttons (the product translates
verdicts only, and Settings says so: wider translation needs native review first); moving the
caution yellow off the active tab and the SYNTHETIC hazard band (documented roles in DESIGN.md);
the light Check key in Night shift (it is the one primary action on that screen).

## Checks run (this session)

| Check | Result |
|---|---|
| `npm test` (unit, DSP untouched) | 22 / 22 pass |
| `npm run e2e` (fake mic, synthetic WAVs) | 15 / 15 pass, no console errors, offline load OK |
| axe-core 4 (Playwright), 7 screens × 2 modes (`scripts/audit.mjs`) | 0 violations of any impact |
| Third-party requests (same script) | none |
| Lighthouse 13.8 mobile (simulated throttling) | Performance 99, Accessibility 100, Best practices 100; LCP 2.0 s, CLS 0.006, TBT 90 ms |
| Keyboard walkthrough (`scripts/a11y-checks.mjs`) | skip link first; every one of 58 stops shows a ring; reaches Check key and tabs |
| `prefers-reduced-motion` | no animation or transition longer than 10 ms on the result screen |
| Forced colours, 4 colour-vision simulations | marks keep their shapes (disc / triangle / hexagon); screenshots in `checks/` |
| Tamil and Hindi at 360 px | no horizontal overflow on any screen |
| Bundle | JS 40.9 KB gzip (< 100), CSS 7.4 KB gzip (< 20) |

Not run: a real Android or iOS device (no device attached); Lighthouse on the deployed Pages URL
(run locally against `vite preview`). The Playwright **MCP server** was unavailable in this session;
all browser work used the Playwright npm package through the scripts above.

## Still open

- The loose-guard demo reads a wrong speed (203 or 607 RPM seen, varies with the random seed: the DSP locks onto a subharmonic of that synthetic signal). This is
  analysis behaviour, out of scope for a UI change (`src/dsp/*` untouched); the UI shows it honestly.
- Tamil and Hindi strings added in the redesign are marked for native-speaker review in `src/i18n.ts`.
