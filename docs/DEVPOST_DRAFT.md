# Devpost submission draft

Fill every [bracket] with real results before submitting. Remove anything you did not test.

**Title:** Wobble: a stethoscope for machines

**Tagline:** Hold your phone next to anything that spins. Get its speed and what's wrong with it in 8 seconds.

## Inspiration
[One real story: the wobbling hostel fan, or the mechanic you met.] Mechanics diagnose by ear
because vibration analyzers are priced for factories. Every phone already has the sensors.

## What it does
Wobble records 8 seconds of sound (or sound plus vibration, with the phone resting on the
machine), finds the rotation speed, and compares the vibration pattern against a saved healthy
baseline. It explains the result in plain words (healthy, unbalanced, loose, misaligned or possible
bearing wear) in English, Tamil or Hindi, with the numbers underneath. It keeps a history per
machine, makes a shareable report image, and its Motion Lens amplifies video so you can see
which part is shaking.

## How I built it
A TypeScript web app that runs entirely on the phone, offline (PWA, no backend, no runtime
libraries). Raw 48 kHz audio with the phone's voice filters turned off; a Welch-averaged 32k FFT;
a harmonic comb search for the rotation frequency with 50 Hz mains-hum rejection (it estimates the
actual grid frequency first) and a blade-pass check for fans; rule-based verdicts from standard
vibration-analysis practice, compared against a baseline with distance correction. Contact mode
runs the same search on the accelerometer and shows "confirmed by 2 sensors" when both agree.

## How testing changed it
- Synthetic test bench (simulated machines, before any field test): caught a 720 RPM motor read
  as 5040 RPM and slow ceiling fans not detected at all; fixed both (worst synthetic error now 0.37 %).
- Field: I tested on [N] machines against slow-motion ground truth and with [N] people who had
  never seen it. [Failure 1 and fix.] [Failure 2 and fix.] Speed error went from [a] % in v1 to
  [b] % in v2. [Paste the test log table.]

## Challenges
[Real ones only.]

## What I'm proud of
One coin taped to one fan blade is visible in the spectrum: [N] dB at 1×.

## Limits
Microphone readings depend on distance and background noise, which is why verdicts compare to a
baseline. Phone mics roll off below ~15–20 Hz. Contact mode is limited to half the accelerometer
rate. Motion Lens can only show motion below half the camera frame rate.

## What's next
[e.g. trying it in [mechanic]'s shop for a week.]

## Built with
TypeScript, Vite, Web Audio API (AudioWorklet), DeviceMotion API, Canvas, IndexedDB, Service Worker.
Tests: Vitest, Playwright.

## Reused components and credits
No runtime libraries; FFT and all signal processing written for this project. Dev tools: Vite,
TypeScript, Vitest, Playwright. Methods: harmonic summation pitch estimation (Hermes 1988),
Eulerian video magnification (Wu et al. 2012). Code written with AI assistance (Claude Code)
during the event.

## Team
Madhavan P, solo: design, signal processing, app, testing, video.

## Links
Live app: https://madhavan20906.github.io/Wobble/ · GitHub: https://github.com/Madhavan20906/Wobble · Video: [URL]

---

# Demo video script (2:50)

| Time | On screen | Voice-over |
|---|---|---|
| 0:00–0:12 | A ceiling fan wobbling; someone listening to it | "Every fan and motor mechanic diagnoses by ear. I turned a phone into the ear." |
| 0:12–0:30 | The user you tested with | Who they are, what they check daily, why a real analyzer is out of reach |
| 0:30–1:05 | Open the URL, hold to the table fan, RPM appears; slow-mo ground truth beside it | "Wobble says [X] RPM. The slow-motion count says [Y]." |
| 1:05–1:40 | Tape a coin to one blade, check again, verdict flips; remove coin, healthy again (one take) | "One coin. The 1× peak jumps [N] dB and Wobble says the blade is heavier on one side." |
| 1:40–2:00 | Motion Lens loop, or contact mode "confirmed by 2 sensors" | The "see the invisible shake" moment |
| 2:00–2:35 | Test log v1 vs v2; the A/B switch on a real recording | "My first test went wrong: [real failure]. I changed [fix]. Error went from [a] to [b]." |
| 2:35–2:50 | Spectrum, credits card | What's next, "built solo", tools reused, AI assistance |
