# Wobble: Devpost submission, ready to paste

Filled from what is real on Dec 14: the code, the synthetic test bench and the README.
**⚠ FILL** marks a blank that needs your own words or your round 1 / round 2 readings.
Delete any ⚠ line you cannot fill truthfully; do not leave brackets in the final text.

Event page requirements this covers: description of the problem; demo or walkthrough (video);
what you built and tested; project links; credits for reused tools and assets; each member's
contribution. Deadline: Dec 15 11:45 PM EST = **Wed Dec 16, 10:15 AM IST**.

---

## Project name
Wobble: a stethoscope for machines

## Elevator pitch (short tagline field)
Hold your phone next to anything that spins. Wobble tells you its speed and what's wrong with it in 8 seconds, offline, with no sensors to buy.

## Built with (tags)
typescript, vite, web-audio-api, audioworklet, devicemotion, canvas, indexeddb, service-worker, pwa, vitest, playwright, github-pages

## Try it out (links)
- https://madhavan20906.github.io/Wobble/
- https://github.com/Madhavan20906/Wobble

## Video demo link
⚠ FILL: YouTube link (Unlisted or Public; open it in a private window to check)

## Image gallery
Already in the repo, ready to upload: `docs/gallery/` (01-listening, 02-healthy, 03-coin-imbalance,
04-job-card, 05-logbook, 08-tamil) and `docs/gallery/thumbnail-640x360.png` as the thumbnail.
These come from simulated signals; caption them "Synthetic demo" until you add real screenshots.
A phone screenshot of your real fan reading is the best first image once you have it.

---

## About the project (paste into the story field)

## Inspiration
⚠ FILL: one real story in 2–3 sentences (the wobbling hostel fan, a mechanic you know, the lab motor).

Fan and motor mechanics diagnose by ear and by feel, because vibration analyzers are priced for
factories, not for a small repair shop or a hostel. Every phone already has a 48 kHz microphone,
a camera and an accelerometer. I wanted to see how far those could go.

## What it does
Wobble is a phone web app. Hold the phone next to a fan, motor or grinder for 8 seconds, or lay it
on the machine's body, and Wobble:

- finds the **rotation speed in RPM** and shows a live spectrum with the rotation peak, its
  harmonics, the fan's blade-pass tone and mains hum labelled;
- compares the vibration pattern with a **saved healthy baseline** for that machine, so it says
  "1× vibration up 9 dB since Monday" instead of guessing from absolute levels;
- explains the result in plain words (healthy, heavier on one side, something is loose, shaft
  misaligned, or possible bearing wear) in **English, Tamil or Hindi**, with the numbers underneath;
- keeps a **history per machine** and makes a **shareable report card** a mechanic can send to a
  customer;
- **Contact mode**: the accelerometer runs the same analysis and shows "confirmed by 2 sensors"
  when it agrees with the microphone;
- **Motion Lens**: records 6 s of video and magnifies the invisible shake so you can see which part moves;
- a built-in **test log** with ground-truth entry and error %, and a **demo mode** (always labelled
  SYNTHETIC) for judges on a laptop.

It works offline as an installable PWA. There is no backend; everything runs on the phone.

## How I built it
A TypeScript app built with Vite, with no runtime libraries: the FFT, signal processing, charts,
storage and WAV encoder are written for this project.

1. **Capture:** raw 48 kHz audio through an AudioWorklet, with the phone's echo cancellation,
   noise suppression and auto gain switched off (they erase the steady tones a motor makes).
   Wobble checks the browser's actual settings and warns if they stay on.
2. **Spectrum:** Welch-averaged 32,768-point FFT (Hann window, 50 % overlap, about 1.46 Hz bins),
   with a running 20th-percentile noise floor.
3. **Mains rejection:** estimates the real grid frequency from the 50/100/150 Hz peaks and
   excludes them, so electrical hum is never mistaken for rotation.
4. **Rotation search:** a harmonic comb over the machine's speed range, with decaying weights
   over 16 harmonics and a penalty for energy between harmonics, which stops 2× and ½× errors.
   For fans, a blade-pass check decides whether the strongest tone is rotation or blades × rotation.
5. **Verdicts:** standard vibration-analysis rules of thumb (1× up: imbalance; 2× dominant:
   misalignment; many harmonics or half-orders up: looseness; 2–10 kHz energy and kurtosis up:
   bearing wear), measured as changes against the baseline after correcting for the change in
   noise floor, so holding the phone at a different distance doesn't look like a fault.
6. **Contact mode:** DeviceMotion samples, rate measured at runtime, resampled and run through the same search.
7. **Motion Lens:** linear Eulerian video magnification at 192×144, with a temporal band-pass
   around the target frequency.

Every push runs the unit tests and the build on GitHub Actions before deploying to GitHub Pages.

## How testing changed it
**Simulated test bench (before any field test).** I built a physics-style simulator of fans,
induction motors and mixer grinders (harmonics, blade pass, 50 Hz hum with harmonics, noise,
speed wander) and swept 45 runs from 180 to 20,000 RPM. It caught two real bugs:

- A 720 RPM motor read as **5040 RPM**. Averaging the comb score over a fixed band favoured
  too-high candidates when a machine's harmonics stop early. Fix: decaying harmonic weights.
- Slow ceiling fans (180 RPM) were **not found at all**: a running-median noise floor sat on top
  of the densely packed harmonics. Fix: a 20th-percentile floor and progressive refinement.

After both fixes the worst simulated error is **0.37 %**. Each fix also has an on/off switch in
the app, so anyone can re-analyze the same recording with it disabled and see what it does.

**Real machines.** My first real test (v1) was my 3-blade table fan, with the phone standing on
my bed next to it. Both modes failed, and both failures changed the app:

- **Near (mic) mode read 141 RPM and called it a "clear signal".** A table fan turns roughly
  900–1400 RPM. The cause: a phone microphone's bass falls away steeply below about 60 Hz, and
  ordinary ripple on that slope passed as 15–20 dB peaks. The fix: a peak must now stand 6 dB
  above its own shoulders, and comb spacings too fine to resolve are no longer tried. A new test
  feeds pure noise with that slope and expects no reading (before the fix: 6 readings in 20 runs).
- **Contact mode read about half the true speed.** My phone delivers motion events at only
  50–60 Hz, not the 100+ Hz I had designed for, so the fan's rotation tone is the only harmonic
  the accelerometer can see, and the search stopped too early to reach it. The fix: search up to
  the sensor's limit when one harmonic is enough. Simulated check: 90 of 360 cases wrong before,
  0 after.

⚠ FILL after the v2 re-test: "On the same fan, v2 reads [X] RPM (slow-motion count: [Y] RPM).
A coin taped to one blade raised the 1× peak by [N] dB and the verdict changed to imbalance."

⚠ FILL after round 2 (or delete): "[N] people who had never seen it tried it with no
instructions. [Where they got stuck and what I changed.]"

⚠ FILL: paste the test log table exported from the app (Test log → Export Markdown).

## Challenges I ran into
- Phone browsers are built for voice calls, so their audio filters strip out exactly the steady
  tones a machine makes. I had to turn them off and verify they stayed off.
- Phone microphones barely hear below 15–20 Hz, but a ceiling fan turns at 3–6 times a second. Wobble
  measures slow machines through their harmonics and blade-pass tone instead of the rotation tone itself.
- Indian mains hum sits at 50 Hz, right where a 3000 RPM motor would be. Telling electrical hum
  from rotation needed its own step.
- My first real test failed in both modes: the mic read a table fan at 141 RPM with full
  confidence, and contact mode read it at half speed. Both causes were things the simulator could
  not show: the steep bass roll-off of a real phone mic, and a real phone's 50–60 Hz motion sensor.

## Accomplishments I'm proud of
- A complete vibration-analysis pipeline running on a phone, offline, with no runtime libraries.
- Verdicts a non-expert can read, in three languages, with the evidence one tap away.
- ⚠ FILL after round 1: "One coin taped to one fan blade shows up in the spectrum: [N] dB at 1×."

## What I learned
- How much a simulator catches before the first field test, and what it can't: real rooms,
  real phones and real distances.
- A confident wrong answer is worse than no answer. After my first real test, Wobble would rather
  say "no clear rotation found" than show a number it cannot back up.
- Check the real hardware's numbers early: I designed contact mode for 100+ Hz motion sensors,
  and my own phone gives 50–60 Hz.

## Limits
Microphone readings depend on distance and background noise, which is why verdicts compare against
a baseline. Some browsers keep voice processing on; Chrome on Android is the reference. Contact
mode can only see rotation up to half the accelerometer rate (about 3000 RPM at 100 Hz). Motion
Lens can only show motion below half the camera frame rate. Verdicts are rules of thumb, not a
certified diagnosis.

## What's next
- ⚠ FILL or keep: a week with [a mechanic or the college workshop] on their own machines.
- Real healthy and faulty recordings in demo mode, so judges on a laptop hear real machines.
- Native-speaker review of the Tamil and Hindi text.

## Reused tools, assets and credits
- No runtime libraries. FFT, signal processing, storage wrapper, charts and WAV encoder written for this project.
- Dev tools: Vite, TypeScript, Vitest, Playwright.
- Fonts (SIL Open Font License, self-hosted): Big Shoulders Display, IBM Plex Sans and Mono, Noto Sans Tamil and Devanagari.
- Icon and interface glyphs drawn for this project.
- Methods: harmonic summation pitch estimation (Hermes, 1988); Eulerian video magnification
  (Wu et al., SIGGRAPH 2012); standard vibration-analysis rules of thumb.
- AI assistance: code and documentation written with help from Claude Code, during the event.

## Team
Madhavan P, solo: design, signal processing, app, testing and video.
