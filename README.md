<div align="center">

<img src="public/icons/icon.svg" width="88" alt="Wobble icon">

# Wobble

### A stethoscope for machines

**Hold your phone near anything that spins. In 8 seconds, get its speed and what's wrong with it.**
No sensors to buy, nothing to install, works offline. English, தமிழ், हिन्दी.

[**▶ Open the live app**](https://madhavan20906.github.io/Wobble/) · [**Watch the demo (2:41)**](https://youtu.be/IITeNEWt-GU) · [Test log](docs/TEST_LOG.md)

[![Tests and deploy](https://github.com/Madhavan20906/Wobble/actions/workflows/deploy.yml/badge.svg)](https://github.com/Madhavan20906/Wobble/actions/workflows/deploy.yml)
![29 unit tests](https://img.shields.io/badge/unit%20tests-29%20passing-2ea44f)
![15 browser checks](https://img.shields.io/badge/browser%20checks-15%20passing-2ea44f)
![No runtime libraries](https://img.shields.io/badge/runtime%20dependencies-0-blue)
[![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey)](LICENSE)

<a href="https://youtu.be/IITeNEWt-GU"><img src="docs/gallery/video-cover.png" width="820" alt="Watch the Wobble demo video: real ceiling fan readings 274, 376 and 420 RPM"></a>

*Built solo by Madhavan P for the Silicon Valley Buildathon 2026.*

</div>

---

## The problem

Fans, motors, pumps and grinders start to shake before they break. Workshops catch that with a
vibration analyser, a tool priced for factories. Small repair shops, hostels and college labs
never own one, so faults are found when something fails. Mechanics diagnose by ear and by feel.

Every phone already has a 48 kHz microphone, an accelerometer and a camera. **Wobble turns them
into a vibration analyser.**

## What you get

| Feature | What it does |
|---|---|
| **Speed in RPM** | From sound (**Near**) or from the motion sensor with the phone laid on or under the machine (**On the machine**). |
| **What changed** | Save a healthy baseline once; every later check is compared with it: *"1× vibration up 12 dB since the baseline"*. |
| **A plain verdict** | Healthy · Heavier on one side (imbalance) · Something is loose · Shaft misaligned · Possible bearing wear, with the numbers one tap away. |
| **No false alarms from speed** | A check at a different speed from the baseline is not judged, because vibration grows with speed. |
| **A job card** | One tap: a shareable card with machine, speed, verdict and spectrum for a mechanic or customer. |
| **In their language** | Verdicts in English, Tamil and Hindi. |
| **Motion Lens** | Amplifies invisible shake in a 6 s video so you can see which part moves. |
| **Works anywhere** | Installable, fully offline, no account, no backend: everything runs on the phone. |

## Real test: my ceiling fan

Phone laid flat under the fan in **On the machine** mode, regulator turned up step by step:

<div align="center">
<img src="docs/real-tests/ceiling-fan-steps-2-3-4.png" width="820" alt="Real ceiling fan: 274, 376 and 420 RPM at regulator steps 2, 3 and 4">

| Regulator step | 2 | 3 | 4 |
|---|---|---|---|
| **Wobble reading** | **274 RPM** | **376 RPM** | **421**, then **420** RPM |

</div>

The reading rises with every step, and two checks in a row agree within 1 RPM. In **Near** mode
the same fan gives **No signal**, which is correct: a ceiling fan turns 3–7 times a second, below
what a phone microphone hears, and Wobble says so instead of guessing. Every real run, failures
included, is in the public [test log](docs/TEST_LOG.md).

## Try it in 30 seconds (a laptop is fine)

1. Open the [live app](https://madhavan20906.github.io/Wobble/) and expand **Demo mode and audio files**.
2. **Synthetic: healthy table fan**: about 1218 RPM, saved as the healthy baseline.
3. **Synthetic: coin taped to one blade**: *Heavier on one side (imbalance)*.
4. **Synthetic: loose guard**: *Something is loose*.
5. **Synthetic: same fan, lower speed**: *Different speed from the baseline*, no verdict. This is the
   fix for a real false alarm (see below).
6. On a phone with a real fan: **Near** for a table fan, **On the machine** for a ceiling fan.

Demo signals are synthetic and labelled *Synthetic* everywhere they appear.

## Screens

<table>
<tr>
<td width="50%"><img src="docs/gallery/02-healthy.png" alt="Speed and a plain verdict"><br><b>Speed, then a plain verdict.</b> RPM from sound, saved as the machine's healthy baseline.</td>
<td width="50%"><img src="docs/gallery/03-coin-imbalance.png" alt="Coin on one blade: imbalance"><br><b>Coin on one blade.</b> The once-per-turn peak rises 12 dB; the tag says imbalance.</td>
</tr>
<tr>
<td><img src="docs/gallery/04-job-card.png" alt="Service job card"><br><b>A job card for the customer.</b> Speed, verdict and spectrum vs baseline, shared as an image or printed.</td>
<td><img src="docs/gallery/05-logbook.png" alt="Logbook per machine"><br><b>A logbook per machine.</b> Every check with its verdict; speed and 1× level over time.</td>
</tr>
<tr>
<td><img src="docs/gallery/08-tamil.png" alt="Verdicts in Tamil and Hindi"><br><b>Verdicts in Tamil and Hindi.</b> The plain sentence in the reader's language, numbers underneath.</td>
<td><img src="docs/gallery/07-night-shift.png" alt="Night shift dark mode"><br><b>Night shift.</b> A dark mode for dim workshops.</td>
</tr>
</table>

<sub>Gallery screens use synthetic demo signals. Real readings are in the section above and in the test log.</sub>

## How testing shaped it

| Test | What happened | What changed |
|---|---|---|
| Synthetic sweep, 45 runs | A 720 RPM motor read **5040 RPM**; 180 RPM ceiling fans were **not found** | Decaying harmonic weights; 20th-percentile noise floor. Worst error now **0.37 %** |
| Real ceiling fan, phone mic (v1) | Read 141 RPM, "clear signal". Checking it showed that ripple on a phone mic's steep bass roll-off can pass as 15–20 dB peaks | Peaks must stand 6 dB above their shoulders. Now the mic says **No signal** on this fan, which is right |
| Real fan, contact mode (v1) | My phone's motion sensor runs at only **50–60 Hz**, not the 100+ Hz I designed for, so table fans read at half speed | Search up to the sensor's limit. Simulated: 90 of 360 cases wrong before, 0 after |
| Real fan, contact mode (v2) | A **false "Loose"** with nothing changed: the baseline was saved at a different speed | Checks more than 12 % from the baseline speed are not judged |
| Contact mode (v2), regulator steps 2 → 3 → 4 | **274 → 376 → 420 RPM**; two checks in a row 1 RPM apart | Kept |

Each fix has an automated test. **Not done yet:** a slow-motion ground-truth RPM count, and real
coin and loose-screw tests (those verdicts are shown in demo mode only, on synthetic signals).

## Features in detail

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

[MIT](LICENSE) © 2026 Madhavan P. Free to use, modify and share; see [`LICENSE`](LICENSE) for the full text.
