# Wobble demo video script

Rules checked on the event page (Dec 14): the submission needs "a demo or visual walkthrough of the
core feature", "a short explanation of what you built and tested", reused tools credited and each
member's contribution. The page gives **no video length limit**; keep it under 3:00 anyway, since
judges skim. Upload to YouTube as Unlisted or Public and check the link opens while logged out.

Shot markers:
- 📱 **REAL** = needs your phone and a real fan, filmed by a second phone (or the laptop webcam / a phone propped on books).
- 💻 **SCREEN** = screen recording of the live app on your laptop. No machine needed. Demo mode is
  labelled SYNTHETIC on screen; say "simulated" out loud when you use it.

---

## Route A: fast, about 10 minutes of recording (2:30)

Record the real clip once, then read the voice-over over one screen recording. Two files, one simple edit.

### Before you press record (2 min)
1. Table fan on medium. One coin and a strip of tape ready.
2. Open https://madhavan20906.github.io/Wobble/ on the phone in Chrome. Machine: Fan, 3 blades (or your fan's count).
3. On the laptop, open the same URL, go to Check, open *Demo mode and audio files*.

### Clip 1 📱 REAL, one unbroken take, about 45 s, no voice needed (add voice later or speak live)
1. Hold the phone about 15 cm from the fan. Tap Check. Wait 8 s. RPM and verdict appear.
2. Tap Save as baseline.
3. Tape the coin near the tip of one blade. Run the fan again. Tap Check. Wait 8 s.
4. The verdict should change to "Heavier on one side (imbalance)". Hold the screen to the camera for 3 s.
Do not cut inside this clip. A cut here makes judges doubt it.
If the verdict does not change: use a heavier binder clip nearer the tip, or lay the phone on the fan base (Contact mode). Retake.

### Recording 2 💻 SCREEN with voice-over, one take, about 1:45

| Time | On screen | Voice-over (read as written, or in your own words) |
|---|---|---|
| 0:00–0:10 | App home on the laptop | "Fan and motor mechanics diagnose by ear, because a vibration analyzer costs more than a small shop can justify. Every phone already has the sensors. This is Wobble." |
| 0:10–0:55 | **Clip 1** (REAL) cut in here | "That's my table fan. Eight seconds near it and Wobble reads [X] RPM. I save that as the healthy baseline. Now one coin on one blade, check again, and Wobble says the blade is heavier on one side." **If you have a slow-motion count, add:** "The slow-motion count says [Y] RPM." **Otherwise say nothing about accuracy here.** |
| 0:55–1:20 | Demo mode → synthetic coin-loaded fan → result screen, point the cursor at the 1× peak, the blade-pass (BP) peak and the labelled mains peaks | "This is a simulated fan, so you can see the spectrum clearly. Rotation is the 1× peak. A heavy blade pushes 1× up; many harmonics rising together means something is loose. Peaks at 50 Hz and its multiples are electrical hum, and Wobble ignores them." |
| 1:20–1:35 | Same result → *Numbers* → turn **Blade-pass check** off, read the new RPM, turn it back on | "Each fix has a switch. With the blade-pass check off, the same recording reads [the RPM now on screen], because it mistakes the blade tone for rotation. In my tests, a simulated motor read 3000 RPM, which is just the 50 Hz hum, until I added mains rejection." Do one practice run first so you know what number appears. |
| 1:35–2:05 | Test log tab, then the synthetic bench table in the repo | "Testing shaped this. My simulated test bench caught a 720 RPM motor read as 5040, and slow ceiling fans not found at all. I fixed both; the worst simulated error is now under 0.4 %." Then: "But my first real test failed. My table fan read 141 RPM, and the app called it a clear signal. A real phone mic loses its bass steeply, and the app was reading peaks off that slope. Contact mode read half the speed, because my phone's motion sensor runs at only 50 to 60 hertz. I fixed both." **After the v2 re-test, add:** "Same fan now: [X] RPM; the slow-motion count says [Y]." |
| 2:05–2:20 | Share report card, Tamil verdict, Motion Lens loop (a few seconds each) | "It explains results in English, Tamil or Hindi, makes a report a mechanic can send to a customer, and Motion Lens magnifies the shake so you can see which part moves." |
| 2:20–2:30 | README credits section | "Built solo during the event. No runtime libraries; the signal processing is my own, written with help from Claude Code. Link and code below." |

Edit: drop Clip 1 into the 0:10–0:55 slot. Any editor works (YouTube's own editor, CapCut, Clipchamp).

---

## Route B: full version (2:50), if you have time for round 2

Same as Route A, plus these two segments. Cut Route A's 1:20–1:35 A/B segment if you run long.

| Time | On screen | Voice-over |
|---|---|---|
| after 0:10 | 📱 **REAL** The person you tested with, using it on their own machine | Who they are, what they check every day, why a real analyzer is out of reach. Ask permission to film or quote them. |
| in the testing segment | Test log v1 vs v2 | "When [name] tried it, they [where they got stuck]. I changed [fix]." |
| optional | 📱 **REAL** Phone lying on the fan body, Contact mode, "confirmed by 2 sensors" badge | "Lay it on the machine and the accelerometer confirms the microphone." |

---

## Backup: no voice at all (about 15 minutes, weakest on "Execution")
A screen recording of Route A's 💻 SCREEN shots with captions typed in the editor instead of
voice, plus Clip 1 if you can film it at all. Without any 📱 REAL footage, the video only shows
simulated signals, and judges may score "Does the demo show a working core feature?" low. Even a
shaky 45-second phone clip of Clip 1 fixes most of that.
