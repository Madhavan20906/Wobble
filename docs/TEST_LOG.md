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
| 1 | v1 | 3-blade table fan, Near (mic) mode, phone standing on my bed next to the fan | not measured | 141, shown as "clear signal" | far too low (a table fan turns roughly 900–1400 RPM) | no | Found why: a phone mic's bass falls away steeply below ~60 Hz, and ordinary ripple on that slope passed as 15–20 dB peaks. Mic peaks must now stand 6 dB above their own shoulders, and blade-pass combs under ~5.9 Hz are no longer tried. New test: a noise-only steep-slope spectrum gives no reading (before: 6 readings in 20 seeds). Commit 394d04a |
| 2 | v1 | same table fan, Contact mode, same spot | not measured | about half the true speed (exact reading not noted) | about −50 % | no | Found why: my phone delivers motion events at only 50–60 Hz, so the fan's 1× (≈16.6 Hz at 1000 RPM) is the only harmonic the accelerometer sees, and the search stopped at half the sampling limit, so only the half-speed answer was possible. It now searches up to the limit when one harmonic is allowed. Simulated sweep: 90 of 360 cases wrong before, 0 after. Commit 5f2e241 |
| 3 | v2 | same fan, same spot, Near mode (re-test after both fixes) | ⚠ to do | ⚠ to do | | | |
| 4 | v2 | same fan, Contact mode with the phone on the fan's base (not the bed) | ⚠ to do | ⚠ to do | | | |
| 5 | v2 | same fan, healthy → save baseline → coin on one blade → coin removed | | ⚠ to do | | ⚠ to do | |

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
