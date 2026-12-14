# Wobble design system: "Workshop instrument"

Wobble looks like the objects that do its job on a real shop floor: an analogue **tachometer**,
an enamel **nameplate**, a manila **inspection tag**, a mechanic's **job card**, a
**maintenance logbook** and a **lab ledger**. Tough, legible, a little tactile. Not a dashboard.

The direction was decided by the owner (UI overhaul brief, Dec 2026). This file records what was
built, the measured numbers, and every place the brief was refined, with the reason.

## Principles

1. One question per screen, one focal point, one primary action in the thumb zone.
2. Hierarchy from type, space and position; structure from 1.5 px ink rules and hairlines, not cards.
3. Two signal colours with one meaning each. Colour is never alone: every verdict has a **shape**
   and a **word**.
4. Honest by construction: synthetic data carries a hazard-stripe label and a SYNTHETIC stamp;
   weak signals look weak (dashed needle, lighter numeral); "no reading" is a blank readout, not 0.
5. Motion explains a cause: a needle settles because a value was measured.

## Modes

| Mode | When | Built for |
|---|---|---|
| **Shop floor** (light, default) | system light, or chosen | bright workshops, daylight |
| **Night shift** (dark) | system dark, or chosen | dim corners, night |

Follows `prefers-color-scheme` until the user picks one (header toggle, or *Settings → Display*).
An inline script in `index.html` sets `data-theme` before first paint, so there is no flash.
Tokens are scoped to `[data-theme]`, so both modes can render side by side (the `#kit` view).

## Colour tokens (`src/styles.css`)

Contrast measured with the WCAG formula (script in the redesign notes), not estimated.

| Token | Shop floor | Night shift | Job | Contrast (on `--bg` / `--tag`) |
|---|---|---|---|---|
| `--bg` | `#F1EEE6` | `#121211` | page | |
| `--surface` | `#E5E1D5` | `#1C1B19` | plot plates, form cards | |
| `--rule` | `#CFC9B9` | `#34322D` | hairlines, unlit ticks (decorative only) | 1.4 / 1.5 |
| `--ink` | `#16181B` | `#EDEAE2` | text, lines, now-trace | 15.3 / 15.6 (tag 12.8 / 12.7) |
| `--ink-2` | `#565B61` | `#A7A399` | secondary text, baseline trace | 5.9 / 7.5 (tag 4.9 / 6.1) |
| `--ok` | `#1F6B4A` | `#5CC594` | HEALTHY marks and text only | 5.6 / 8.8 (tag 4.6 / 7.2) |
| `--fault` | `#C2410C` | `#FF8A4C` | FAULT marks (graphics) | **4.47** / 8.0 (tag 3.7 / 6.5) |
| `--fault-text` | `#A8370A` | `#FF8A4C` | FAULT text | 5.6 / 8.0 (tag 4.7 / 6.5) |
| `--hl` | `#F5C518` | `#F5C518` | caution yellow: change vs baseline, live recording, active tab | ink on it 10.9 |
| `--tag` | `#E9D9B4` | `#2A251B` | inspection tag paper | |
| `--plate` | `#16181B` | `#E9D9B4` | enamel nameplate | |
| `--hl-band` | `F5C518` @ 55 % | `F5C518` @ 28 % | highlighter band behind risen peaks | |

## Type

| Role | Face | Use |
|---|---|---|
| Display numerals, verdict stamps, page titles | **Big Shoulders Display** 700/800 | RPM readout (84–160 px), stamps, nameplates |
| UI text | **IBM Plex Sans** 400/600 | 16 px body, 1.5 line height |
| Data, labels, units | **IBM Plex Mono** 400/600, `tabular-nums` | every number that can change, units always shown |
| Tamil / Hindi | **Noto Sans Tamil / Devanagari** 400/600 | loaded only when the language is chosen |

- Self-hosted WOFF2 latin subsets in `src/assets/fonts/` (OFL licences alongside). Zero
  third-party requests. The two above-the-fold faces (Big Shoulders 800, Plex Sans 400) are
  preloaded by a small Vite plugin; all fonts are precached by the service worker.
- Metric-adjusted local fallbacks (`size-adjust`, `ascent-override`) keep the font swap from
  moving layout.
- Scale (1.25, fluid at the top): 12 · 14 · 16 · 18 · 20–24 · 28–40 · hero 84–160 px.

## Spacing and shape

4 px unit: 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64. Radii 0–6 px (3 px default). Shadows only on
floating layers (toast, bottom sheet) and the physical Check key. Touch targets ≥ 48 px.

## Shape language (`src/ui/glyphs.ts`)

| Meaning | Mark | Text |
|---|---|---|
| Healthy | filled **disc** with a tick | HEALTHY |
| Fault (imbalance, loose, misaligned, bearing) | filled **triangle** with "!" | the fault word |
| No baseline / no signal | hollow **hexagon** with a bar | NO BASELINE / NO SIGNAL |

All glyphs (tabs, mic, contact, share, delete, chart, print, download, sun/moon…) are drawn
SVG on a 24 grid, 1.75 stroke, `currentColor`. No icon pack, no emoji.

## Signature elements

1. **Tachometer** (`src/ui/tacho.ts`): SVG half dial, 30 engraved intervals, full scale per
   machine type (fan 3000, motor 6000, grinder 30 000, other 12 000 RPM; extends itself if a reading
   is off scale). During capture the ticks light one by one with the real capture progress (the
   head tick in caution yellow) and an input bar says "Too quiet: move closer". On result the
   needle settles once (420 ms, `cubic-bezier(.2,.7,.1,1)`, no overshoot). Weak signal: dashed
   needle, lighter numeral. Motors: a SYNC pointer on the scale and "4-pole · sync 1500 · slip x %".
2. **Spectrum plate + order ruler** (`src/ui/plot.ts`): engraved grid, mono scale labels. Under
   it a two-row ruler: 1×, 2×, 3×… of the measured speed, and blade-pass / mains hum. On a new
   result the ruler starts stretched and closes into alignment with the peaks (420 ms), then
   dashed guides fade up through the plate. Baseline = `--ink-2` dashed, now = `--ink` solid.
   Orders that rose by the threshold get a caution-yellow band swept left to right (240 ms) and a
   callout ("+11.9 dB"); callouts never overlap (biggest first, two rows).
3. **Inspection tag**: manila tag with chamfered corners, eyelet, −1.5° hang, paper grain,
   rubber-stamp verdict word + mark (presses in once with `steps(4)`), plain sentence in the chosen
   language, English title under it, machine / checked / compared-with footer.
4. **Job card** (`src/ui/report.ts`): 1080×1350 PNG on paper stock (always light): header with
   job number, enamel nameplate, big measured speed, the inspection tag, spectrum plate with ruler
   and highlights, "Measured with a phone microphone, not a certified instrument.", mechanic and
   date lines, SYNTHETIC DEMO stamp for demo data. *Print job card* prints it on A4 via
   `@media print`.
5. **Logbook** (Machines): enamel nameplates; history as ruled strips (speed, 1× above noise) with
   verdict marks on each check and a dashed BASELINE datum; checks as ruled rows with marks.
6. **Lab ledger** (Log): before → after panel (first vs latest build, mean speed error), stamped
   build tabs, ruled tables, the entry form as a card below.
7. **Loupe** (Lens): original and amplified inside a heavy loupe frame; the camera limit is printed
   on the frame like a lens marking ("30 FPS · SHOWS < 15 Hz").
8. **Coin moment**: when a check flips from HEALTHY to a fault against the same baseline, the new
   tag swings in over the old one (420 ms), then the ruler aligns and the 1× band sweeps with its
   callout.

## Motion

Micro 120 ms, standard 220 ms, hero 420 ms max. Settle easing `cubic-bezier(.2,.7,.1,1)`; linear
for live bars; `steps()` for stamps. Live spectrum redraws are throttled to ~3/s inside
`requestAnimationFrame`. `prefers-reduced-motion`: every animation and transition is effectively
instant (needle jumps, ruler appears aligned, band appears whole). Haptics: one
`navigator.vibrate(15)` when a live result lands (Settings switch). No sounds.

## Accessibility

Semantic landmarks, skip link, `aria-current` tabs with a shape (pointer notch + filled glyph
box) as well as weight. Visible focus: 3 px ink outline + caution-yellow halo. Polite live region
announces "1218 RPM. Heavier on one side (imbalance)." Every canvas has a text alternative and a
data table (order table under *Numbers behind the verdict*, logbook rows under the chart).
`prefers-contrast: more` darkens rules and drops the grain; `forced-colors` gives every key block
a system-colour border. Modal confirmations use native `<dialog>` (focus trapped, Esc closes).

## Refinements to the brief (and why)

| Brief | Built | Reason |
|---|---|---|
| `--fault` marks "4.5:1" on Shop floor | 4.47:1 measured | Still passes for graphics (3:1). Never used for text; text uses `--fault-text` `#A8370A` (5.6:1). |
| Nameplate in both modes | Night shift uses a manila plate with dark text | An ink plate on graphite has no edge; the inverted enamel keeps the object readable. |
| `--hl` band one value | 55 % on Shop floor, 28 % on Night shift | Full-strength yellow behind light traces on dark paper glared and hid the trace. |
| Stamps in the chosen language | Stamp words stay English; the sentence is localized, English title underneath | Big Shoulders has no Tamil/Devanagari glyphs; stamps read as a fixed rubber-stamp vocabulary, the sentence carries the meaning. |
| "Near (mic)" / "Contact (phone on machine)" | "Near" / "On the machine" (keys unchanged) | Wrapped to two lines at 390 px; the glyphs carry "mic" and "phone on surface". |
| `.rpm-value` e2e hook | Kept, present only while a result is shown; styling on `.rpm-num` | The readout now always exists (dial at rest); the hook keeps its old meaning. |
| `✓ Baseline saved` text in e2e | Drawn tick glyph + "Baseline saved"; e2e waits for the button text | No Unicode glyphs as icons. |
| Phone: dial 96–160 px numerals | 84–112 px on ≤ 480 px, hint hidden after a result | At 390 × 844 the tag started below the Check key; now the stamp is visible on the first screen. |
| Tamil/Hindi fonts via package | Committed WOFF2 subsets injected as `@font-face` on language change | No runtime dependency; never downloaded unless chosen; still precached for offline. |
| `confirm()` / `prompt()` | Bottom sheet (`<dialog>`) | Native prompts look broken in a designed app and block automation. |
| Desktop tab bar | Moves into the header row at ≥ 1024 px; Check becomes two columns (instrument left, numbers right) | Five tiny tabs spread across 1280 px read as unfinished. |
| (not in brief) | Tag warns when the measured speed is > 30 % from the baseline speed | A wrong peak lock otherwise reads as a confident verdict; honesty rule. |
| (not in brief) | History strips keep a minimum range (±4 % speed, 6 dB) | Auto-scaling turned a 1 RPM change into a full-height drop. |
| Resize re-rendered the screen | Resize and theme change repaint canvases only | Re-rendering closed open sections and lost scroll (audit G10). |

## Files

`src/styles.css` (tokens, components, print), `src/ui/glyphs.ts`, `src/ui/tacho.ts`,
`src/ui/plot.ts`, `src/ui/report.ts`, `src/ui/theme.ts`, `src/fonts.ts`, `src/ui/kit.ts`
(dev only: `npm run dev`, open `#kit`).
