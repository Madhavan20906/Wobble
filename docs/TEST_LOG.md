# Field test log

**Real runs only.** Every number here may end up in the submission, and judges who try the app
will notice invented claims. Synthetic results live in `SYNTHETIC_BENCH.md`, not here.

How to fill it:
1. In the app, set *Settings → Build label* to the version you are testing (v1, v2, v3).
2. For each machine, take a slow-motion ground-truth clip of a taped marker
   (RPM = 60 × fps ÷ frames per turn; the *Test log* tab has a calculator).
3. Run a check, tap *Add to test log*, fill in ground truth, verdict correct?, what you change next.
4. *Test log → Export Markdown*, paste the table below.

## Round 1: accuracy (v1)

Machines: ceiling fan at 3 regulator steps, table fan, mixer grinder, washing machine spin,
a lab or workshop motor. Faults on a table fan: coin taped near one blade tip (imbalance),
loosened base or guard screw (looseness).

| # | Version | Machine and condition | Ground truth RPM | Wobble RPM | Error | Verdict correct? | What I changed next |
|---|---|---|---|---|---|---|---|
| 1 | v1 | 3-blade **ceiling** fan (my room fan; I first logged it as a table fan by mistake), Near (mic) mode, phone standing on my bed under it | not measured | 141, shown as "clear signal" | unknown: a ceiling fan turns about 150–400 RPM, so 141 may be right on a low step | not judged | I assumed 141 was wrong and found a real weakness while looking: a phone mic's bass falls away steeply below ~60 Hz, and ripple on that slope can pass as 15–20 dB peaks. Mic peaks must now stand 6 dB above their own shoulders. New test: noise-only steep-slope spectrum gives no reading (before: 6 readings in 20 seeds). Commit 394d04a |
| 2 | v1 | same ceiling fan, Contact mode, same spot | not measured | about half of what I expected (exact reading not noted) | unknown | not judged | Found a real bug while looking: my phone delivers motion events at only 50–60 Hz, and the search stopped at half the sampling limit, so a table fan's 1× could only ever read at half speed. It now searches up to the limit. Simulated sweep: 90 of 360 cases wrong before, 0 after. Commit 5f2e241 |
| 3 | v2 | same ceiling fan, Near (mic) mode | not measured | no reading ("No signal"), every try | — | — | Expected: the rotation (2–7 Hz) and blade pass (7–20 Hz) are below what a phone mic hears. Wobble says so instead of guessing. |
| 4 | v2 | same ceiling fan, Contact mode, phone under the fan (regulator step not noted) | not measured | 439, "weak signal"; verdict Healthy vs baseline | — | plausible | Within the range of a ceiling fan on a high step. |
| 5 | v2 | same ceiling fan, Contact mode, regulator step 3 | not measured | 185, "clear signal"; verdict **Loose** (1× +10.7 dB) | — | **no**: nothing was changed on the fan | False alarm: the baseline was saved at a different speed, and vibration levels change with speed. Fix: a check more than 12 % away from the baseline speed is no longer judged; Wobble says "Different speed from the baseline" and asks to set the same speed. |
| 6 | v2 | same ceiling fan, Contact mode, step 2 | not measured | 207, "clear signal" | — | — | |
| 7 | v2 | same ceiling fan, Contact mode, step 3 again | not measured | 265, "clear signal" | — | — | Step 3 read 185 in row 5 and 265 here. A ceiling fan takes up to a minute to settle after a step change, and I did not note how long I waited, so this pair is inconclusive. Steps 2 → 3 (207 → 265) went the right way. |

| 8 | v2 | same ceiling fan, Near (mic) mode, 8:23 PM | not measured | no reading ("No signal") | — | — | Same as row 3. |
| 9 | v2 | same ceiling fan, Contact mode, **step 2**, 8:27 PM | not measured | **274**, "clear signal" | — | — | |
| 10 | v2 | same ceiling fan, Contact mode, **step 3**, 8:24 PM | not measured | **376**, "weak signal"; verdict Healthy vs baseline | — | plausible | |
| 11 | v2 | same ceiling fan, Contact mode, **step 4**, 8:23 PM | not measured | **426**, "weak signal" | — | — | |
| 12 | v2 | same ceiling fan, Contact mode, **step 4**, 8:25 PM, two checks in a row | not measured | **421**, then **420**, both "clear signal" | — | — | Two checks 1 RPM apart: the reading repeats. |

Rows 8–12 were screen-recorded. The speed rises with every regulator step:
**step 2 → 274, step 3 → 376, step 4 → 420–426 RPM.** Rows 6–7 (207 and 265 at steps 2 and 3,
taken about 20 minutes earlier) read lower; I did not time how long the fan had settled before
those, so I trust the recorded set more.

![Steps 2, 3 and 4: 274, 376 and 420 RPM](real-tests/ceiling-fan-steps-2-3-4.png)

Frames from the recordings: [274](real-tests/v2-video-step2-274rpm.png) ·
[376](real-tests/v2-video-step3-376rpm.png) · [426](real-tests/v2-video-step4-426rpm.png) ·
[421](real-tests/v2-video-step4-421rpm.png) · [420](real-tests/v2-video-step4-420rpm.png)

Phone screenshots of rows 4–7 (unedited): [439 RPM](real-tests/v2-contact-439rpm-weak-healthy.png) ·
[185 RPM, false "Loose"](real-tests/v2-contact-step3-185rpm-false-loose.png) ·
[207 RPM, step 2](real-tests/v2-contact-step2-207rpm.png) · [265 RPM, step 3](real-tests/v2-contact-step3-265rpm.png)

Not done for lack of time: a slow-motion ground-truth count, and the coin and loose-screw tests on a
real fan. Those verdicts are shown only in synthetic demo mode, labelled as synthetic.

## Round 2: real users (v2)

| # | Who (role) | Task | Time to first verdict | Where they got stuck | Could explain the verdict back? | What I changed |
|---|---|---|---|---|---|---|
| 1 | | "Check whether this fan is OK." | | | | |

Quotes (with permission):

>

## Round 3: regression (v3)

| # | Version | Machine and condition | Ground truth RPM | Wobble RPM | Error | Verdict correct? | Notes |
|---|---|---|---|---|---|---|---|
| 1 | v3 | | | | | | |

## Summary

| Build | Runs | Mean abs. RPM error | Worst | Verdicts right |
|---|---|---|---|---|
| v1 | | | | |
| v2 | | | | |
| v3 | | | | |

Verdict threshold used: 6 dB (change in *Settings* if your tests show a better value, and say so).
