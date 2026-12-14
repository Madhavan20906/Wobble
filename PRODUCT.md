# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Mechanics, fan repairers, lab assistants, small-workshop maintenance staff and hostel students.
Not engineers. Many read Tamil or Hindi first. They hold a phone in one hand next to a spinning
fan, motor or grinder, in a noisy workshop or hostel room, often in bright light or a dim corner.
Secondary audience: hackathon judges (Silicon Valley Buildathon) who mostly see a video,
screenshots and a laptop demo.

## Product Purpose

A stethoscope for machines. In 8 seconds Wobble measures speed (RPM) from sound (and vibration in
contact mode), compares the vibration pattern with a saved healthy baseline, and says in plain
words whether the machine is healthy, unbalanced, loose, misaligned or wearing a bearing, with
the numbers underneath. Success: a non-engineer can check a machine, understand the verdict and
show a customer the report.

## Positioning

Runs entirely on the phone, offline, with no sensors to buy; compares against the machine's own
healthy baseline instead of guessing from absolute levels; shows how it knows the speed (orders
of the measured speed lined up with spectrum peaks).

## Operating Context

Phone held 10–30 cm from the machine or laid on its body; 8 s capture; per-machine maintenance
history; a shareable report image a mechanic shows a customer; a test log of ground truth vs
Wobble per build (v1/v2/v3) used to prove iteration; Motion Lens video amplification.

## Capabilities and Constraints

Vanilla TypeScript + Vite PWA, no UI framework, no runtime dependencies. DSP (`src/dsp/*`),
storage schema and unit tests are frozen for the UI work. Zero third-party requests at runtime;
works offline. Initial JS < 100 KB gzip, CSS < 20 KB gzip. Chrome on Android first, iOS Safari
second, desktop Chrome for judges. Languages: English, Tamil, Hindi (Tamil/Hindi need native
review).

## Brand Commitments

Name "Wobble", tagline "a stethoscope for machines". Voice: calm, exact, workshop-plain; numbers
always with units; no "AI-powered", no exclamation marks, no emoji. Visual direction decided by
the owner: "Workshop instrument" (tachometer, enamel nameplate, manila inspection tag, job card,
logbook); see DESIGN.md.

## Evidence on Hand

Synthetic signals only so far (unit tests, `docs/SYNTHETIC_BENCH.md`, e2e fake-mic WAVs). Field
test log (`docs/TEST_LOG.md`) is empty until real runs. Never fabricate measurements; synthetic
results are always labelled SYNTHETIC.

## Product Principles

1. Listen, measure, compare with healthy, explain plainly, prove it.
2. Honesty is a design requirement: every number traceable, weak signals look weak.
3. Plain words first, numbers one tap deeper.
4. One hand, bright light, arm's length.

## Accessibility & Inclusion

WCAG AA in both themes, full keyboard use, live-region announcements of RPM and verdict, shape +
text (never colour alone) for verdicts, reduced motion, forced colours, Tamil and Hindi at 360 px.
