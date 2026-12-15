# Final demo video: plan, narration and Claude Code prompt

Target: **2:50**, 1920×1080, uploaded to YouTube as Unlisted. Every number below is a real
reading from `docs/TEST_LOG.md` or is shown on screen as *Synthetic*. Do not change a number
without changing the log.

## Before you start

1. Make a folder `~/wobble-video/raw/` and copy in your four screen recordings
   (8:23, 8:24, 8:25 and 8:27 PM) and, if you have one, a 5–10 s phone clip of the ceiling
   fan itself (filmed from below, no faces, no room details you don't want shown).
2. Record your voice: one file per segment below (`n01.m4a` … `n09.m4a`) with the phone's
   voice recorder, in a quiet room, phone 20 cm from your mouth. Copy them into
   `~/wobble-video/voice/`. Read slowly; a few seconds over is fine, the edit adapts.
3. Paste the prompt at the end into Claude Code in a terminal, started in the `Wobble` repo.

## Shot list and narration

| # | Time | On screen | Narration (read this) |
|---|---|---|---|
| 1 | 0:00–0:12 | Black. White text types on: **"Every fan, motor and pump shakes before it breaks."** Then the Wobble logo. | "Every fan, motor and pump starts to shake before it breaks. Workshops catch that with a vibration analyser: an expensive tool most small shops and hostels will never own." |
| 2 | 0:12–0:27 | Live site on a phone frame: Check screen, the tacho, *Near* and *On the machine*. Caption: **"Free · offline · no install · English, தமிழ், हिन्दी"** | "Wobble turns the phone you already have into one. It's a web app: open the link, and it measures how fast a machine spins and what changed since it was healthy, from the microphone or the motion sensor. It works offline, in English, Tamil and Hindi." |
| 3 | 0:27–0:42 | Real recording, 8:23 PM: *Near* mode → **No signal**. Caption: **"REAL · ceiling fan · phone mic"** | "Here's my real ceiling fan. First, the microphone. It says no signal, and that's correct: a ceiling fan turns a few times a second, below what a phone mic can hear. Wobble says so instead of guessing." |
| 4 | 0:42–1:12 | Real recordings, *On the machine*: step 2 → **274**, step 3 → **376**, step 4 → **420** and **421** (waits sped up ×8). Then `ceiling-fan-steps-2-3-4.png` full screen. Caption: **"REAL · regulator 2 → 3 → 4"** | "So I lay the phone flat under the fan and switch to the motion sensor. Regulator step two: 274 RPM. Step three: 376. Step four: 420, and 421 on a second check. Turn the regulator up and the reading goes up, and checks taken one after another agree within one RPM." |
| 5 | 1:12–1:47 | Live site, **Try the demo** (banner reads *Synthetic*): healthy → baseline saved → coin on one blade → **Imbalance** stamp and the 1× bar rising in the spectrum → loose guard → **Loose**. Caption: **"SYNTHETIC demo signal: labelled in the app"** | "Speed is half the job. The other half is what changed. Wobble saves a healthy baseline, then compares every check with it. This is the built-in demo, on a synthetic fan: tape a coin to one blade and the once-per-turn peak jumps, so Wobble says heavier on one side. Loosen the guard and many harmonics rise together: something is loose. It also checks misalignment and bearing wear." |
| 6 | 1:47–2:15 | The real job card (`v2-contact-step3-185rpm-false-loose.png`) with a red circle on **LOOSE**, then the demo button *Synthetic: same fan, lower speed* showing **"Different speed from the baseline"**. Caption: **"REAL false alarm → fixed"** | "Testing on a real fan also caught me out. One check said loose with nothing changed: my baseline was saved at a different speed, and vibration grows with speed. So now Wobble refuses to compare across speeds and asks you to match them. A wrong alarm is worse than no answer." |
| 7 | 2:15–2:35 | `docs/TEST_LOG.md` scrolling on GitHub, then `npm test` output **29 passed**, then the spectrum on the result screen. Caption: **"29 automated tests · every real run logged"** | "Every real run is in a public test log, failures included. Twenty-nine automated tests guard the signal processing: mains hum rejection, blade-pass checks, and a simulated phone with room noise and wind." |
| 8 | 2:35–2:45 | Live site: service job card, Share report, language switch to தமிழ். | "Each check makes a job card you can share with a mechanic, in the language they read." |
| 9 | 2:45–2:52 | Logo + **madhavan20906.github.io/Wobble** + GitHub link. | "Wobble. Your phone hears the wobble before it breaks. Try it on any fan." |

Word count ≈ 400, about 2:50 at a calm pace.

## What must never appear

- Anything outside the Wobble app: WhatsApp, the home screen, the screen-recorder app,
  notifications. The 8:23 PM recording starts on WhatsApp: **cut everything before Wobble
  appears.** The recordings also end on the screen-recorder app: cut that too.
- The phone's status bar (clock, battery, icons), the browser address bar and the Android
  buttons: crop them off every frame.
- Faces, names, phone numbers, room details you don't want public.

---

## Prompt for Claude Code (paste into the terminal)

```text
You are editing the final demo video for my hackathon project Wobble (repo: this folder;
live site https://madhavan20906.github.io/Wobble/). Read docs/FINAL_VIDEO.md first: its
shot list, narration and "What must never appear" section are the spec. Read
docs/TEST_LOG.md so every number on screen matches a real logged reading. Never invent or
change a number, and keep the "SYNTHETIC" label on every demo-mode shot.

Inputs:
- ~/wobble-video/raw/  : my phone screen recordings (8:23, 8:24, 8:25, 8:27 PM) and maybe a
  short clip of the fan. Recordings are 478x850 or 720x1280 with the 720x1600 phone screen
  pillarboxed inside.
- ~/wobble-video/voice/: n01..n09 narration files, one per shot. If a file is missing,
  generate that line with a local TTS (piper if installable, else espeak-ng) and tell me.
- docs/real-tests/*.png : app-only proof images, already cropped.

Steps:
1. Check that ffmpeg is installed (install it if not). Use the Playwright and Chromium that
   are already installed if present; otherwise install Playwright.
2. For each raw recording, extract one frame per second into a contact sheet and LOOK at
   it. Find the exact time ranges where only the Wobble app is on screen. Cut away every
   second that shows WhatsApp, the home screen, the screen-recorder app or a notification.
   Crop every kept frame to the app area only: no status bar, no browser bar, no Android
   buttons (for the 720x1600 screen that is y 168..1508; scale the crop to each file).
3. Record the live-site shots (shots 2, 5, 6, 8, 9) with Playwright at a 390x844 phone
   viewport, deviceScaleFactor 2, recordVideo on: the Check screen; Try the demo ->
   healthy -> coin -> loose; after the demo baseline, the "Synthetic: same fan, lower
   speed" button, which shows "Different speed from the baseline"; the job card and Share report; switching the language to Tamil.
   Never type my personal details anywhere.
4. Assemble a 1920x1080, 30 fps video: the phone footage in a clean phone frame on the left
   two-thirds, a large caption panel on the right with the caption from the shot list
   ("REAL ..." in green, "SYNTHETIC ..." in amber). Speed up the 8-second listening waits
   about 8x with a small "x8" tag. Show the proof PNGs full-height with a slow zoom. Put a
   red circle around LOOSE on the false-alarm job card. Fit each shot to its narration
   file's length (trim or hold the last frame; never cut a reading before it is readable for
   at least 1.5 s).
5. Mix: narration at full level, no music or very quiet music (-28 dB) with no copyrighted
   tracks. Normalise loudness to -14 LUFS. Burn in English subtitles from the narration
   text in the shot list.
6. Write ~/wobble-video/out/wobble-demo.mp4 (H.264, AAC) and an .srt next to it.
7. Verify before you say it is done: extract one frame every second of the final video,
   look at every one of them, and confirm that no frame shows anything from my phone outside
   the Wobble app (no status bar, notification, WhatsApp, contacts, home screen or recorder
   app). Confirm the total length is under 3:00 and that the readings on screen are 274,
   376, 420/421 and No signal exactly as logged. Report anything you could not check.
8. Do not upload anything anywhere and do not commit the video to the repo. Tell me the
   output path and the length.
```
