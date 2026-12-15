import { describe, expect, it } from 'vitest';
import { synthMachine } from '../src/dsp/synth';
import { analyzeMic } from '../src/dsp/analyze';
import { diagnose } from '../src/dsp/verdict';

// Loose parts add ½× tones, which let the comb fit half the real speed.
// With a baseline, Wobble re-checks near the baseline speed.
const S = { mainsHz: 50, mainsRejection: true, bladeCheck: true };
const fan = { type: 'fan' as const, blades: 3, fanKind: 'table' as const };
const gen = (seed: number, extra: Record<string, number>, m: Parameters<typeof analyzeMic>[2]) =>
  analyzeMic(synthMachine({ sampleRate: 48000, seconds: 6, f0: 20.3, blades: 3, oneX: 0.15, mainsAmp: 0.004, mainsHarmonics: 8, noise: 0.004, seed, ...extra }), 48000, m, S);

describe('speed anchored to the baseline', () => {
  const base = gen(100, {}, fan);
  it('loose fan reads full speed and looseness when the baseline speed is known', () => {
    // 30 seeds: with 6, a 1-in-6 miss in the blade-pass retry went unseen.
    for (let seed = 1; seed <= 30; seed++) {
      // Same small speed spread as the in-app demo (±0.05 Hz around 20.3 Hz).
      const f0 = 20.25 + ((seed * 7) % 11) * 0.01;
      const c = gen(seed, { loosenessDb: -6, f0 }, { ...fan, baselineHz: base.rpm.f0 });
      expect(c.rpm.found).toBe(true);
      expect(Math.abs(c.rpm.f0 - f0)).toBeLessThan(0.3);
      expect(diagnose(c.features, base.features, { threshold: 6, found: true }).key).toBe('looseness');
    }
  });
  it('a real speed change is kept, not pulled back to the baseline', () => {
    const c = analyzeMic(synthMachine({ sampleRate: 48000, seconds: 6, f0: 15.2, blades: 3, oneX: 0.15, noise: 0.004, seed: 5 }), 48000, { ...fan, baselineHz: 20.3 }, S);
    expect(c.rpm.found).toBe(true);
    expect(Math.abs(c.rpm.f0 - 15.2)).toBeLessThan(0.3);
  });
  it('a check at a different speed from the baseline is not judged', () => {
    const c = gen(7, { imbalanceDb: 12 }, fan);
    const T = { threshold: 6, found: true };
    expect(diagnose(c.features, base.features, { ...T, rpm: 185, baseRpm: 265 }).key).toBe('speed-changed');
    expect(diagnose(c.features, base.features, { ...T, rpm: 1218, baseRpm: 1225 }).key).toBe('imbalance');
  });
});
