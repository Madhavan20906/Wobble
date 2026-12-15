import { describe, expect, it } from 'vitest';
import { fft, ifft } from '../src/dsp/fft';
import { welch, peakNear } from '../src/dsp/spectrum';
import { synthMachine, synthMotion } from '../src/dsp/synth';
import { analyze, analyzeMic, analyzeMotion } from '../src/dsp/analyze';
import { diagnose } from '../src/dsp/verdict';
import { computeSlip, detectRpm } from '../src/dsp/rpm';
import { rng } from '../src/dsp/synth';
import { measuredRate } from '../src/dsp/accel';
import type { MachineInfo } from '../src/dsp/analyze';

const SR = 48000;
const ON = { mainsHz: 50, mainsRejection: true, bladeCheck: true };
const pctErr = (a: number, b: number) => (Math.abs(a - b) / b) * 100;

describe('fft', () => {
  it('round-trips and finds a tone', () => {
    const n = 1024;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = Math.sin((2 * Math.PI * 37 * i) / n);
    const orig = re.slice();
    fft(re, im);
    let best = 0;
    for (let k = 1; k < n / 2; k++) if (Math.hypot(re[k], im[k]) > Math.hypot(re[best], im[best])) best = k;
    expect(best).toBe(37);
    ifft(re, im);
    for (let i = 0; i < n; i++) expect(re[i]).toBeCloseTo(orig[i], 9);
  });
  it('welch level convention: amplitude-1 sine reads ~0 dB, sub-bin frequency', () => {
    const x = new Float32Array(SR * 2);
    for (let i = 0; i < x.length; i++) x[i] = Math.sin((2 * Math.PI * 1000.4 * i) / SR);
    const s = welch(x, SR);
    const p = peakNear(s, 1000, 3);
    expect(Math.abs(p.freq - 1000.4)).toBeLessThan(0.15);
    expect(Math.abs(p.db)).toBeLessThan(1.5);
  });
});

const cases: { name: string; f0: number; m: MachineInfo; mainsAmp?: number; mh?: number; imb?: number }[] = [
  { name: 'induction motor 1440 RPM', f0: 24, m: { type: 'motor' }, mainsAmp: 0.05 },
  { name: '2-pole motor 2880 RPM', f0: 48, m: { type: 'motor' }, mainsAmp: 0.05 },
  { name: 'table fan 1200 RPM, 3 blades', f0: 20, m: { type: 'fan', blades: 3 }, mainsAmp: 0.01 },
  { name: 'ceiling fan 300 RPM, 3 blades', f0: 5, m: { type: 'fan', blades: 3 } },
  { name: 'ceiling fan 350 RPM, 4 blades, imbalanced', f0: 350 / 60, m: { type: 'fan', blades: 4 }, imb: 20 },
  { name: 'pedestal fan 1350 RPM, 5 blades, imbalanced', f0: 22.5, m: { type: 'fan', blades: 5 }, imb: 25 },
  { name: 'mixer grinder 18000 RPM', f0: 300, m: { type: 'grinder' } },
];

describe('rotation speed on synthetic machines', () => {
  for (const c of cases) {
    it(c.name, () => {
      const x = synthMachine({ sampleRate: SR, seconds: 8, f0: c.f0, blades: c.m.blades, mainsAmp: c.mainsAmp, mainsHarmonics: c.mh, imbalanceDb: c.imb, noise: 0.003 });
      const r = analyzeMic(x, SR, c.m, ON).rpm;
      expect(r.found).toBe(true);
      expect(pctErr(r.rpm, c.f0 * 60)).toBeLessThan(1);
    });
  }
});

describe('known failure modes are fixed (A/B with the fix toggled off)', () => {
  it('mains hum: hum-dominated motor reads 3000 RPM without rejection, 1440 with it', () => {
    const x = synthMachine({ sampleRate: SR, seconds: 8, f0: 24, mainsAmp: 0.15, mainsHarmonics: 30, noise: 0.003 });
    const off = analyzeMic(x, SR, { type: 'motor' }, { ...ON, mainsRejection: false }).rpm;
    const on = analyzeMic(x, SR, { type: 'motor' }, ON).rpm;
    expect(Math.round(off.rpm)).toBe(3000);
    expect(pctErr(on.rpm, 1440)).toBeLessThan(1);
    expect(on.mainsPeaks.length).toBeGreaterThan(3);
  });
  it('blade pass: fan reads 3x speed without blade check, true speed with it', () => {
    const x = synthMachine({ sampleRate: SR, seconds: 8, f0: 20, blades: 3, noise: 0.003 });
    const off = analyzeMic(x, SR, { type: 'fan', blades: 3 }, { ...ON, bladeCheck: false }).rpm;
    const on = analyzeMic(x, SR, { type: 'fan', blades: 3 }, ON).rpm;
    expect(pctErr(off.rpm, 3600)).toBeLessThan(1);
    expect(pctErr(on.rpm, 1200)).toBeLessThan(1);
  });
});

describe('no machine', () => {
  it('pure noise is not reported as a speed', () => {
    const x = synthMachine({ sampleRate: SR, seconds: 8, f0: 20, oneX: 0, noise: 0.01, gainDb: -200 });
    for (let i = 0; i < x.length; i++) x[i] = (Math.random() - 0.5) * 0.02;
    const r = analyzeMic(x, SR, { type: 'motor' }, ON).rpm;
    expect(r.found).toBe(false);
  });
});

describe('verdicts against a baseline', () => {
  const m: MachineInfo = { type: 'motor' };
  const run = (o: Parameters<typeof synthMachine>[0]) => analyzeMic(synthMachine(o), SR, m, ON);
  const baseOpts = { sampleRate: SR, seconds: 8, f0: 24.3, noise: 0.003, seed: 1 };
  const base = run(baseOpts);
  const T = { threshold: 6, found: true };
  it('healthy re-check stays healthy (different noise seed, phone 4 dB closer)', () => {
    const c = run({ ...baseOpts, seed: 7, gainDb: 4 });
    expect(diagnose(c.features, base.features, T).key).toBe('healthy');
  });
  it('coin on the rotor -> imbalance', () => {
    const c = run({ ...baseOpts, seed: 8, imbalanceDb: 10 });
    const v = diagnose(c.features, base.features, T);
    expect(v.key).toBe('imbalance');
    expect(v.d1).toBeGreaterThan(8);
  });
  it('loose mount -> looseness', () => {
    const c = run({ ...baseOpts, seed: 9, loosenessDb: -2 });
    expect(diagnose(c.features, base.features, T).key).toBe('looseness');
  });
  it('2x rise -> misalignment', () => {
    const c = run({ ...baseOpts, seed: 10, misalignDb: 12 });
    expect(diagnose(c.features, base.features, T).key).toBe('misalignment');
  });
  it('bearing impacts -> bearing', () => {
    const c = run({ ...baseOpts, seed: 11, bearing: 0.02 });
    const v = diagnose(c.features, base.features, T);
    expect(v.key).toBe('bearing');
    expect(v.kurtosisDelta).toBeGreaterThan(1);
  });
  it('no baseline -> no-baseline with reading', () => {
    expect(diagnose(base.features, null, T).key).toBe('no-baseline');
  });
  it('fan with coin on a blade -> imbalance', () => {
    const fm: MachineInfo = { type: 'fan', blades: 3 };
    const fb = { sampleRate: SR, seconds: 8, f0: 20.5, blades: 3, oneX: 0.15, noise: 0.003, seed: 2 };
    const b = analyzeMic(synthMachine(fb), SR, fm, ON);
    const c = analyzeMic(synthMachine({ ...fb, seed: 5, imbalanceDb: 12 }), SR, fm, ON);
    expect(diagnose(c.features, b.features, T).key).toBe('imbalance');
  });
});

describe('contact mode (accelerometer)', () => {
  it('measures jittery sample rate and finds 1x; confirms with mic', () => {
    const motion = synthMotion(20, 100, 8);
    expect(Math.abs(measuredRate(motion) - 100)).toBeLessThan(5);
    const x = synthMachine({ sampleRate: SR, seconds: 8, f0: 20, blades: 3, noise: 0.003 });
    const a = analyze({ samples: x, sampleRate: SR }, motion, { type: 'fan', blades: 3 }, ON);
    expect(a.acc?.rpm.found).toBe(true);
    expect(pctErr(a.acc!.rpm.rpm, 1200)).toBeLessThan(1.5);
    expect(a.confirmedBy2).toBe(true);
  });
});

describe('slip', () => {
  it('4-pole 50 Hz motor at 1440 RPM has 4 % slip', () => {
    const s = computeSlip(1440, 50)!;
    expect(s.poles).toBe(4);
    expect(s.slipPct).toBeCloseTo(4, 5);
  });
});

// A phone mic's steep bass cut-off: airflow noise rising from about -70 dB at
// 15 Hz to -24 dB by 90 Hz, with broad ripple a few bins wide and no fan tone
// at all. The running-percentile floor lags behind the slope, so ripple used
// to look like peaks 15-20 dB above the floor and the comb read a confident
// speed from nothing (one user's 3-blade table fan read 141 RPM this way).
function slopeSpectrum(seed: number) {
  const sampleRate = 48000;
  const nfft = 32768;
  const binHz = sampleRate / nfft;
  const n = nfft / 2 + 1;
  const db = new Float64Array(n);
  const power = new Float64Array(n);
  const r = rng(seed);
  const knots: [number, number][] = [[0, -75], [15, -70], [30, -64], [50, -40], [90, -24], [24000, -26]];
  let ripple = 0;
  for (let i = 0; i < n; i++) {
    const f = i * binHz;
    let j = 0;
    while (knots[j + 1][0] < f) j++;
    const [f1, d1] = knots[j];
    const [f2, d2] = knots[j + 1];
    ripple = 0.7 * ripple + 0.3 * (r() - 0.5) * 9;
    db[i] = d1 + ((d2 - d1) * (f - f1)) / (f2 - f1) + ripple;
    power[i] = 10 ** (db[i] / 10);
  }
  return { db, power, binHz, sampleRate, nfft, segments: 22 };
}

describe('mic bass slope', () => {
  it('reads no fan speed from ripple on a steep bass cut-off', () => {
    const readings: string[] = [];
    for (let seed = 1; seed <= 20; seed++) {
      const res = detectRpm(slopeSpectrum(seed), {
        mainsHz: 50, mainsRejection: true, blades: 3, bladeCheck: true,
        fmin: 1, fmax: 45, maxHarmonicHz: 1500, minHz: 15, prominence: true,
      });
      if (res.quality !== 'none') readings.push(`seed ${seed}: ${res.rpm.toFixed(0)} RPM ${res.quality}`);
    }
    expect(readings).toEqual([]);
  });
});

describe('contact mode at a phone motion rate', () => {
  // Phones deliver motion events at 50–60 Hz, so a table fan's 1× (about
  // 16.6 Hz at 1,000 RPM) is the only harmonic below Nyquist. The comb search
  // used to stop at Nyquist/2 and read such a fan at half speed.
  for (const rate of [50, 60]) {
    it(`reads a 1,000 RPM table fan at ${rate} Hz, not half of it`, () => {
      const a = analyzeMotion(synthMotion(16.62, rate, 8), { type: 'fan', blades: 3 });
      expect(a?.rpm.found).toBe(true);
      expect(Math.abs(a!.rpm.rpm - 997)).toBeLessThan(10);
    });
  }
});
