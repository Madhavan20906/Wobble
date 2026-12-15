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

**Real machines.** All my real tests were on my 3-blade ceiling fan, with my own phone under it.
No slow-motion count was taken, so none of these numbers has a ground truth.

- **v1, Near (mic) mode: 141 RPM, "clear signal".** At first I thought it was a table fan and that
  141 was wrong. It is a ceiling fan, which turns about 150–400 RPM, so it may have been right.
  Looking for the "bug" still found a real one: a phone mic's bass falls away steeply below
  about 60 Hz, and ripple on that slope could pass as 15–20 dB peaks. A peak must now stand 6 dB
  above its own shoulders. A new test feeds pure noise with that slope and expects no reading
  (before the fix: 6 readings in 20 runs).
- **v1, Contact mode: a real bug.** My phone delivers motion events at only 50–60 Hz, not the
  100+ Hz I had designed for, and the search stopped too early, so a table fan could only read at
  half speed. It now searches up to the sensor's limit. Simulated check: 90 of 360 cases wrong
  before, 0 after.
- **v2, Near mode: "No signal" every time.** Correct behaviour: a ceiling fan's rotation and blade
  pass are below what a phone mic hears, and Wobble says so instead of guessing.
- **v2, Contact mode: the speed follows the regulator.** Screen-recorded, phone flat under the
  fan: **step 2 → 274 RPM, step 3 → 376 RPM, step 4 → 420–426 RPM**. Two step-4 checks in a row
  read 421 and 420. An earlier, untimed set read lower (207 at step 2, 265 at step 3): a ceiling
  fan needs up to a minute to settle after a step change, and I hadn't waited for it.
- **v2, a false alarm.** One check said "Loose" with nothing changed on the fan, because the
  baseline had been saved at a different speed. Vibration grows with speed, so that comparison
  meant nothing. Now Wobble refuses to judge a check more than 12 % away from the baseline speed
  and asks for the same speed.

I did not get to the coin and loose-screw tests on a real fan before the deadline. Those verdicts
are shown in demo mode on synthetic signals, labelled as synthetic everywhere they appear.

Phone screenshots and frames from the screen recordings are in the repo under `docs/real-tests/`
(`ceiling-fan-steps-2-3-4.png` shows all three steps side by side; a good Devpost gallery image).

The full log, every run with what I changed after it:
https://github.com/Madhavan20906/Wobble/blob/main/docs/TEST_LOG.md

## Challenges I ran into
- Phone browsers are built for voice calls, so their audio filters strip out exactly the steady
  tones a machine makes. I had to turn them off and verify they stayed off.
- Phone microphones barely hear below 15–20 Hz, but a ceiling fan turns at 3–6 times a second. Wobble
  measures slow machines through their harmonics and blade-pass tone instead of the rotation tone itself.
- Indian mains hum sits at 50 Hz, right where a 3000 RPM motor would be. Telling electrical hum
  from rotation needed its own step.
- Real tests turned up things the simulator could not show: the steep bass roll-off of a real
  phone mic, a real phone's 50–60 Hz motion sensor, and a "Loose" false alarm that came from
  comparing the fan against a baseline saved at a different speed.

## Accomplishments I'm proud of
- A complete vibration-analysis pipeline running on a phone, offline, with no runtime libraries.
- Verdicts a non-expert can read, in three languages, with the evidence one tap away.

## What I learned
- How much a simulator catches before the first field test, and what it can't: real rooms,
  real phones and real distances.
- A confident wrong answer is worse than no answer. After my first real test, Wobble would rather
  say "no clear rotation found" than show a number it cannot back up.
- Check the real hardware's numbers early: I designed contact mode for 100+ Hz motion sensors,
  and my own phone gives 50–60 Hz.
- Write down what you test: I logged my ceiling fan as a table fan and chased the wrong "bug".

## Limits
Microphone readings depend on distance and background noise, which is why verdicts compare against
a baseline, at the same speed. A phone mic cannot hear a ceiling fan's slow rotation, so use
contact mode for those. Some browsers keep voice processing on; Chrome on Android is the reference. Contact
mode can only see rotation up to half the accelerometer rate (about 3000 RPM at 100 Hz). Motion
Lens can only show motion below half the camera frame rate. Verdicts are rules of thumb, not a
certified diagnosis.

## What's next
- Ground-truth tests with a slow-motion count, and the coin and loose-screw tests on real fans.
- A week with a mechanic or the college workshop on their own machines.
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
