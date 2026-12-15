# Wobble: a stethoscope for machines

**Hold your phone next to anything that spins. Get its speed, and what's wrong with it, in 8 seconds.**

Wobble is a phone web app that listens to (and, in contact mode, feels) a spinning machine,
measures its speed in RPM, and tells you in plain words whether it is healthy, unbalanced,
loose, misaligned or wearing out a bearing. You don't need to buy sensors or install anything,
and it works offline.

- **Live app:** https://madhavan20906.github.io/Wobble/ (deployed by GitHub Actions, see *Deploy*)
- **Code:** https://github.com/Madhavan20906/Wobble
- Built for the Silicon Valley Buildathon (Nov 8 – Dec 15, 2026). Solo project.

### Try it in 30 seconds (laptop is fine)

1. Open the [live app](https://madhavan20906.github.io/Wobble/) and open **Demo mode and audio files**.
2. Tap **Synthetic: healthy table fan**. It reads about 1218 RPM and saves that check as the healthy baseline.
3. Tap **Synthetic: coin taped to one blade**: *Heavier on one side (imbalance)*.
   Then **Synthetic: loose guard**: *Something is loose*.
4. Tap **Synthetic: same fan, lower speed**: Wobble refuses to judge (*Different speed from the
   baseline*). This is the fix for a false alarm from a real test (below).
5. On a phone, try a real fan: **Near** for table fans, **On the machine** (phone laid flat on or
   under it) for ceiling fans.

Demo signals are synthetic and labelled *Synthetic* everywhere they appear.

| First check | Coin on one blade | Shareable report |
|---|---|---|
| ![](docs/screenshots/01-first-check.png) | ![](docs/screenshots/02-coin-imbalance.png) | ![](docs/screenshots/03-report.png) |

> Screenshots come from the automated browser test (`npm run e2e`), where the "microphone" plays a
> **synthetic** fan signal. They show the app working; they are not field measurements.

**Real test, my ceiling fan, phone in contact mode:** regulator step 2 → **274 RPM**, step 3 →
**376 RPM**, step 4 → **420 RPM** (a second check right after read 421). Every real run, failures
included, is in [`docs/TEST_LOG.md`](docs/TEST_LOG.md).

![Real ceiling fan: 274, 376 and 420 RPM at regulator steps 2, 3 and 4](docs/real-tests/ceiling-fan-steps-2-3-4.png)

## How testing shaped it

| Test | What happened | What changed |
|---|---|---|
| Synthetic sweep, 45 runs | A 720 RPM motor read **5040 RPM**; 180 RPM ceiling fans were **not found** | Decaying harmonic weights; 20th-percentile noise floor. Worst error now **0.37 %** |
| Real ceiling fan, phone mic (v1) | Read 141 RPM, "clear signal". Checking it showed that ripple on a phone mic's steep bass roll-off can pass as 15–20 dB peaks | Peaks must stand 6 dB above their shoulders. Now the mic says **No signal** on this fan, which is right: a ceiling fan turns too slowly for a phone mic |
| Real fan, contact mode (v1) | My phone's motion sensor runs at only **50–60 Hz**, so table fans read at half speed | Search up to the sensor's limit. Simulated: 90 of 360 cases wrong before, 0 after |
| Real fan, contact mode (v2) | A **false "Loose"** with nothing changed: the baseline was saved at a different speed | Checks more than 12 % from the baseline speed are not judged |
| Contact mode (v2), regulator steps 2 → 3 → 4 | **274 → 376 → 420 RPM**; two checks in a row 1 RPM apart | Kept |

Each fix has an automated test, and every real run is in [`docs/TEST_LOG.md`](docs/TEST_LOG.md).

## Why

Mechanics, fan repairers, lab assistants and small-workshop maintenance staff diagnose motors,
fans, pumps and grinders by ear and by feel. Vibration analyzers cost more than a small workshop or
hostel can justify, so faults are found only when something breaks. Every phone already has a
48 kHz microphone, a camera and an accelerometer.

## What it does

1. **Pick the machine** (fan, motor, grinder, other; blade count for fans).
2. **Check (8 s):** hold the phone near the machine (**Near**), or lay it on or under the machine
   (**On the machine**, also called contact mode: microphone and accelerometer record together).
3. **Read the result:** RPM, a live spectrum with 1×, 2×…, blade-pass (BP) and mains-hum peaks
   labelled, and a plain-language verdict with the numbers underneath.
4. **Save a healthy baseline.** Every later check is compared to it ("1× vibration up 9 dB since
   Monday") instead of guessing from absolute levels.
5. **Machines:** per-machine history (speed and 1× level over time) and every past spectrum.
6. **Test log:** ground-truth RPM from a slow-motion clip, error %, verdict right/wrong, what you
   changed next. Summary per build (v1 → v2 → v3), CSV and Markdown export.
7. **Motion Lens:** record 6 s of video; Wobble amplifies the invisible shake (Eulerian video
   magnification) so you can see which part moves. Save the loop as a video.
8. **Share report:** a PNG card (machine, RPM, verdict, spectrum vs baseline) to send to a customer.
9. **Tamil and Hindi** verdict text.
10. **Demo mode:** synthetic healthy / coin-loaded / loose fan for judges on a laptop (always
    labelled SYNTHETIC), plus any real recordings you save or ship in `public/samples/`.

## How it works

Everything runs on the phone; there is no backend.

```
mic (48 kHz, echo cancellation / noise suppression / AGC OFF) ─► AudioWorklet ─► 8 s buffer
   ─► Welch spectrum (Hann, 32 768-pt FFT, 50 % overlap, ≈1.46 Hz bins, dB re full-scale sine)
   ─► noise floor (running 20th percentile)
   ─► mains: estimate the real grid frequency from 50/100/150… Hz peaks; flag peaks within ±0.3 Hz
   ─► harmonic comb search over the machine's speed range
   ─► (fans) blade-pass check ─► sub-bin refinement ─► RPM (+ slip for induction motors)
   ─► features: levels at 0.5×…10×, 2–10 kHz energy, kurtosis of the 2 kHz high-passed signal
   ─► verdict vs baseline (floor-corrected deltas, threshold T = 6 dB, adjustable)
accelerometer (DeviceMotion, rate measured at runtime) ─► resample to uniform grid
   ─► x+y+z power spectra ─► same comb search ─► "confirmed by 2 sensors" if within 2 %
```

**Rotation search.** For each candidate fundamental *c* the comb score is the weighted mean
peak-over-floor SNR of its first 16 audible harmonics (weights 0.85^(k−1)), minus the SNR found
half- and third-way between harmonics. The weighting stops a band-limited spectrum from favouring
a too-high candidate; the between-harmonic penalty stops 2× and 3× errors; averaging stops ½×
errors. Peaks flagged as mains hum never count.

**Fans.** A fan's sound is dominated by the blade-pass tone (B × rotation). Wobble finds the
strongest periodicity *g*; if every B-th harmonic of *g* stands out, *g* is the rotation rate,
otherwise *g* is blade pass and RPM = 60·g/B.

**Verdict rules** (standard vibration rules of thumb, as changes against the baseline, after
subtracting the change in noise floor so a different phone distance does not look like a fault):

| Pattern | Verdict |
|---|---|
| 1× up ≥ T, other orders flat | Heavier on one side (imbalance) |
| 2× up ≥ T and more than 1× | Shaft or mount misaligned |
| ≥ 3 of 3×–10× up ≥ T, or half-orders up ≥ T | Something is loose |
| 2–10 kHz energy up ≥ T and kurtosis up | Possible bearing wear: get it checked |
| no baseline yet | Reading + hints, "save a baseline when it's healthy" |

**Contact mode.** Phones deliver motion events at roughly 50–200 Hz (mine: 50–60 Hz). Wobble
measures the actual rate and searches up to that limit, so at 60 Hz it can read rotation up to
30 Hz (1800 RPM), and at 100 Hz up to 50 Hz (3000 RPM).

**Motion Lens.** 192×144 grayscale frames → 2×2 block average + 3×3 blur → ideal temporal
band-pass per pixel (FFT) around the target frequency → ×α → bilinear upsample → added back.
Limit: a 30 fps camera can only show motion below 15 Hz.

Code map: `src/dsp/` (FFT, spectrum, RPM, features, verdicts, accelerometer, synthetic signals),
`src/audio/capture.ts`, `src/sensors/motion.ts`, `src/lens/magnify.ts`, `src/store/db.ts`
(IndexedDB), `src/ui/` (screens), `src/sw-template.js` (offline service worker).

## Testing

### Automated (synthetic signals)

```bash
npm install
npm test          # 29 tests: FFT, RPM on 7 synthetic machines, failure-mode A/B tests,
                  # verdicts (imbalance, looseness, misalignment, bearing), accelerometer (50 and 60 Hz), slip,
                  # simulated phone sweep (room noise, wind, mic high-pass), speed anchored to baseline
npm run bench     # synthetic accuracy sweep → docs/SYNTHETIC_BENCH.md
npm run build && npx vite-node scripts/make-wav.ts e2e-out && npm run e2e
                  # 15 browser checks with Chromium's fake mic playing synthetic fan WAVs
```

Results at the time of writing: all unit tests pass; synthetic sweep worst error **0.37 %** over
fans (180–2300 RPM), induction motors (720–2880 RPM) and mixer grinders (8000–20 000 RPM);
all 15 browser checks pass (live mic path, baseline → coin → imbalance, A/B switch, report, test
log, demo mode, Tamil, Motion Lens, offline reload, no console errors).

**These are simulated signals.** They prove the algorithm does what it claims on clean inputs.
They say nothing about real phones, rooms and machines.

Two bugs the synthetic sweep caught and that were fixed while building:
- A comb score averaged over a fixed frequency band read a 720 RPM motor as **5040 RPM** (7×),
  because a machine whose harmonics stop early favours a too-high candidate. Fixed with
  decaying harmonic weights over the first 16 harmonics.
- Slow ceiling fans (180 RPM, blade pass 9 Hz) were **not found**: a running-median noise floor
  sat on top of the densely packed harmonics. Fixed with a 20th-percentile floor and progressive
  refinement (180 RPM error went from "not found" to under 0.4 %).

### Built-in A/B switches

*Settings → Analysis switches* (also on every result) turn **mains-hum rejection** and the
**blade-pass check** off, then re-analyze the same recording. On synthetic signals: a hum-dominated
1440 RPM motor reads **3000 RPM** with rejection off; a 1218 RPM table fan reads **3650 RPM** with
the blade check off. Use the switches on your own recordings to show what each fix does.

### Field testing: real numbers only

The real test log lives in [`docs/TEST_LOG.md`](docs/TEST_LOG.md) and in the app's *Test log*
tab (export it as Markdown and paste it there). So far: 12 runs on my ceiling fan; what they
found is in *How testing shaped it* above. Not done yet: a slow-motion ground-truth count, and
real coin and loose-screw tests (those verdicts are shown in demo mode only, on signals labelled
*Synthetic*).

## Deploy

1. Push to `main` on GitHub.
2. Repository *Settings → Pages → Build and deployment → Source: GitHub Actions*.
3. The workflow in `.github/workflows/deploy.yml` runs the tests, builds and publishes to
   `https://<user>.github.io/<repo>/` (HTTPS, which the microphone needs).

Local development: `npm run dev` then open the printed URL. Phones need HTTPS for the microphone;
use the deployed URL, or `npx vite --host` with a tunnel.

## Limits

- Microphone readings depend on distance and background noise, which is why verdicts compare
  against a baseline and correct for the change in noise floor.
- Phone microphones roll off below ~15–20 Hz; slow machines are measured through their harmonics
  (or the blade-pass tone), not the 1× tone itself.
- Some browsers keep voice processing on; Wobble checks `getSettings()` and warns. Chrome on
  Android is the reference.
- Accelerometer rate (50–200 Hz, phone-dependent) caps contact-mode speed at half the rate.
- A phone mic cannot hear a ceiling fan's slow rotation; use **On the machine** for ceiling fans.
- Motion Lens only shows motion below half the camera frame rate.
- Verdicts are rules of thumb, not a certified diagnosis.

## Credits and reused components

- **No runtime libraries.** FFT, spectrum, signal processing, IndexedDB wrapper, charts and
  WAV encoder are written for this project.
- Dev tools: [Vite](https://vitejs.dev), [TypeScript](https://www.typescriptlang.org),
  [Vitest](https://vitest.dev), [Playwright](https://playwright.dev) (end-to-end test and icon rendering).
- Method references: harmonic / subharmonic summation pitch estimation (Hermes, 1988); Eulerian
  video magnification (Wu et al., SIGGRAPH 2012); standard vibration-analysis rules of thumb
  (1× imbalance, 2× misalignment, harmonics/half-orders looseness, high-frequency energy and
  kurtosis for bearings).
- **AI assistance:** the code and documentation were written with the help of an AI coding
  assistant (Claude Code), during the event.
- Tamil and Hindi strings were drafted for the project; native-speaker review is recommended.
- Icon and all interface glyphs: drawn for this project (`public/icons/icon.svg`, `src/ui/glyphs.ts`).
- Fonts (SIL Open Font License 1.1, self-hosted, licences in `src/assets/fonts/`):
  [Big Shoulders Display](https://fonts.google.com/specimen/Big+Shoulders+Display),
  [IBM Plex Sans and Mono](https://github.com/IBM/plex),
  [Noto Sans Tamil and Devanagari](https://notofonts.github.io/).
- Visual design ("Workshop instrument": tachometer, inspection tag, job card, logbook): see
  [docs/DESIGN.md](docs/DESIGN.md); gallery images in `docs/gallery/`.

## Team

Madhavan P, solo: design, signal processing, app, testing, video.

## License

MIT
