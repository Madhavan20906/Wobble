import { Spectrum, noiseFloor, peakNear } from './spectrum';

/**
 * Rotation-speed (1×) detection.
 *
 * 1. Estimate the actual mains frequency (50 Hz nominal in India) from the
 *    hum peaks, and flag every peak within ±0.3 Hz of a mains multiple as
 *    "electrical" so it never counts as rotation.
 * 2. Harmonic comb search: for each candidate fundamental c, average the
 *    peak-over-floor SNR at c, 2c, 3c … (masked mains peaks excluded), then
 *    subtract the SNR found half- and third-way between harmonics. That
 *    penalty stops the search locking onto 2× or 3× the true speed; the
 *    averaging stops it locking onto ½×.
 * 3. Fans: the comb finds the strongest periodicity g. Blade-pass check: if
 *    every B-th harmonic of g stands out (blade pattern), g is the rotation
 *    rate; otherwise g is the blade-pass frequency and f0 = g / B.
 * 4. Refine f0 to sub-bin accuracy from the interpolated harmonic peaks.
 */

export interface RpmOptions {
  fmin: number;
  fmax: number;
  maxHarmonicHz: number;
  /** Nominal mains frequency (50 or 60). */
  mainsHz: number;
  mainsRejection: boolean;
  mainsTolHz?: number;
  /** Fan blade count (enables the blade-pass check when bladeCheck is true). */
  blades?: number;
  bladeCheck: boolean;
  /** Harmonics below this are ignored (e.g. phone mic roll-off). */
  minHz?: number;
  /** Minimum harmonics a candidate needs (default 2; 1 for the low-rate accelerometer). */
  minHarmonics?: number;
  /** Require each peak to stand 6 dB above its shoulders (microphone spectra with a steep bass cut-off). */
  prominence?: boolean;
  /** Precomputed floor, if the caller already has one. */
  floor?: Float64Array;
}

export interface HarmonicInfo {
  order: number;
  freq: number;
  db: number;
  snr: number;
  mains: boolean;
}

export interface MainsPeak {
  n: number;
  freq: number;
  db: number;
  snr: number;
}

export interface SlipInfo {
  poles: number;
  syncRpm: number;
  slipPct: number;
}

export interface RpmResult {
  found: boolean;
  quality: 'good' | 'weak' | 'none';
  f0: number;
  rpm: number;
  /** Comb score in dB (mean harmonic SNR minus between-harmonic penalty). */
  strongHarmonics: number;
  score: number;
  harmonics: HarmonicInfo[];
  bladePassHz: number | null;
  /** True when the fan path decided the comb fundamental was blade-pass. */
  fromBladePass: boolean;
  mainsEstimateHz: number | null;
  mainsPeaks: MainsPeak[];
  slip: SlipInfo | null;
  floor: Float64Array;
}

const GOOD_SCORE = 2;
const GOOD_STRONG = 3;

class Ctx {
  readonly spec: Spectrum;
  readonly floor: Float64Array;
  readonly mains: number;
  readonly mainsTol: number;
  readonly reject: boolean;
  readonly minHz: number;
  minHarmonics = 2;
  /** Require tones to stand out from their shoulders (microphone spectra). */
  prominence = false;

  constructor(spec: Spectrum, floor: Float64Array, mains: number, tol: number, reject: boolean, minHz: number) {
    this.spec = spec;
    this.floor = floor;
    this.mains = mains;
    this.mainsTol = tol;
    this.reject = reject;
    this.minHz = minHz;
  }

  isMains(f: number): boolean {
    if (this.mains <= 0) return false;
    const n = Math.round(f / this.mains);
    return n >= 1 && Math.abs(f - n * this.mains) <= this.mainsTol;
  }

  tol(f: number): number {
    return Math.max(0.6 * this.spec.binHz, 0.0025 * f);
  }

  /**
   * Per-bin peak table: SNR of each local maximum (0 elsewhere, and 0 below
   * 8 dB so random noise maxima do not count). Maxima flagged as mains hum
   * are stored negative so a window that is won by a hum peak reads as masked.
   */
  private peakTable(): Float64Array {
    if (this.table) return this.table;
    const { db, binHz } = this.spec;
    const t = new Float64Array(db.length);
    const last = Math.min(db.length - 2, Math.ceil(this.maxTableHz / binHz));
    for (let i = 2; i <= last; i++) {
      if (db[i] >= db[i - 1] && db[i] > db[i + 1]) {
        let snr = db[i] - this.floor[i];
        if (snr < 8) continue;
        // A tone must also stand out from its own shoulders (3 bins out,
        // just past the Hann main lobe). On a steep slope, such as a phone
        // mic's bass cut-off, the percentile floor lags behind the curve and
        // ripples would otherwise pass as 15–20 dB "peaks".
        if (this.prominence && i >= 5 && i + 4 < db.length && db[i] - Math.max(db[i - 3], db[i + 3]) < 6) continue;
        snr = Math.min(60, snr);
        let freq = i * binHz;
        const den = db[i - 1] - 2 * db[i] + db[i + 1];
        if (den < 0) freq = (i + Math.max(-0.5, Math.min(0.5, (0.5 * (db[i - 1] - db[i + 1])) / den))) * binHz;
        t[i] = this.reject && this.isMains(freq) ? -snr : snr;
      }
    }
    this.table = t;
    return t;
  }

  private table: Float64Array | null = null;
  maxTableHz = 24000;

  /** SNR (dB, 0..60) of the strongest peak near f; NaN when that peak is mains hum. */
  snr(f: number): number {
    if (f < this.minHz || f >= this.spec.sampleRate / 2 - this.spec.binHz * 2) return NaN;
    const t = this.peakTable();
    const tol = this.tol(f);
    const lo = Math.max(1, Math.floor((f - tol) / this.spec.binHz));
    const hi = Math.min(t.length - 1, Math.ceil((f + tol) / this.spec.binHz));
    let best = 0;
    for (let i = lo; i <= hi; i++) if (Math.abs(t[i]) > Math.abs(best)) best = t[i];
    return best < 0 ? NaN : best;
  }

  /**
   * Comb score of candidate fundamental c: weighted mean SNR over its first
   * 16 harmonics (weights 0.85^(k-1), subharmonic-summation style, so the
   * low harmonics decide and a band-limited spectrum cannot favour a
   * too-high candidate), minus the mean SNR found half- and third-way
   * between harmonics (which is high when c is 2× or 3× the true speed).
   */
  comb(c: number, maxHz: number): number {
    // 16 harmonics starting at the first one the sensor can hear (phone mics
    // roll off below ~15 Hz), so a tiny candidate cannot win on one lucky peak.
    const k0 = Math.max(1, Math.ceil(this.minHz / c - 1e-9));
    const K = Math.min(k0 + 15, Math.floor(maxHz / c));
    let sum = 0;
    let wsum = 0;
    let cnt = 0;
    let w = 1;
    for (let k = k0; k <= K; k++, w *= 0.85) {
      const s = this.snr(k * c);
      if (Number.isNaN(s)) continue;
      sum += w * s;
      wsum += w;
      cnt++;
    }
    if (cnt < this.minHarmonics || wsum === 0) return -Infinity;
    const mean = sum / wsum;
    let pen = 0;
    for (const m of [2, 3]) {
      let ps = 0;
      let pw = 0;
      let wk = 1;
      for (let k = k0; k <= K; k++, wk *= 0.85) {
        for (let j = 1; j < m; j++) {
          const f = (k - j / m) * c;
          // ignore positions inside the main lobe of a candidate harmonic
          if (Math.abs(f - Math.round(f / c) * c) < 3 * this.spec.binHz) continue;
          const s = this.snr(f);
          if (Number.isNaN(s)) continue;
          ps += wk * s;
          pw += wk;
        }
      }
      if (pw > 0) pen = Math.max(pen, ps / pw);
    }
    return mean - pen;
  }
}

/** Estimate the real mains frequency from its harmonics (grid drifts around 50 Hz). */
function estimateMains(spec: Spectrum, floor: Float64Array, nominal: number): { est: number | null; peaks: MainsPeak[] } {
  if (nominal <= 0) return { est: null, peaks: [] };
  const cand: { n: number; f: number; w: number }[] = [];
  for (let n = 1; n <= 6; n++) {
    const p = peakNear(spec, n * nominal, n * nominal * 0.005 + spec.binHz * 0.5);
    const b = p.bin;
    const localMax = spec.db[b] >= spec.db[b - 1] && spec.db[b] >= spec.db[b + 1];
    const snr = p.db - floor[b];
    if (snr > 10 && localMax) cand.push({ n, f: p.freq / n, w: snr * n });
  }
  // keep the estimates that agree with each other (a machine harmonic close to
  // a mains multiple must not drag the estimate away)
  let est: number | null = null;
  if (cand.length) {
    const sorted = cand.map((c) => c.f).sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)];
    let wsum = 0;
    let fsum = 0;
    for (const c of cand) {
      if (Math.abs(c.f - med) * c.n <= 0.3 + spec.binHz * 0.25) {
        fsum += c.f * c.w;
        wsum += c.w;
      }
    }
    if (wsum > 0) est = Math.min(nominal * 1.006, Math.max(nominal * 0.994, fsum / wsum));
  }
  const ref = est ?? nominal;
  const peaks: MainsPeak[] = [];
  for (let n = 1; n * ref < Math.min(2000, spec.sampleRate / 2 - 10); n++) {
    const p = peakNear(spec, n * ref, 0.3 + spec.binHz * 0.6);
    const snr = p.db - floor[p.bin];
    if (snr > 8 && Math.abs(p.freq - n * ref) <= 0.3 + spec.binHz * 0.5) {
      peaks.push({ n, freq: p.freq, db: p.db, snr });
    }
  }
  return { est, peaks };
}

function searchComb(ctx: Ctx, lo: number, hi: number, maxHz: number): { c: number; score: number } {
  let best = { c: lo, score: -Infinity };
  const ratio = 1.0015;
  for (let c = lo; c <= hi; c *= ratio) {
    const s = ctx.comb(c, maxHz);
    if (s > best.score) best = { c, score: s };
  }
  return best;
}

/**
 * Sub-bin refinement: SNR-weighted average of (peak frequency / order),
 * done progressively (first 4 harmonics, then 8, 16, 24) so each pass looks
 * for the higher harmonics where the previous, better estimate puts them.
 */
function refine(ctx: Ctx, c0: number, maxHz: number): number {
  let c = c0;
  for (const kMax of [4, 8, 16, 24]) {
    const K = Math.min(kMax, Math.floor(maxHz / c));
    let wsum = 0;
    let fsum = 0;
    for (let k = 1; k <= K; k++) {
      const f = k * c;
      if (f < ctx.minHz) continue;
      const p = peakNear(ctx.spec, f, ctx.tol(f));
      if (ctx.reject && ctx.isMains(p.freq)) continue;
      const snr = p.db - ctx.floor[p.bin];
      if (snr < 8) continue;
      const w = snr * k;
      fsum += (p.freq / k) * w;
      wsum += w;
    }
    if (wsum > 0) c = fsum / wsum;
  }
  return c;
}

export function computeSlip(rpm: number, mainsHz: number): SlipInfo | null {
  if (mainsHz <= 0) return null;
  for (const poles of [2, 4, 6, 8, 10, 12]) {
    const sync = (120 * mainsHz) / poles;
    if (rpm <= sync * 1.002 && rpm >= sync * 0.9) {
      return { poles, syncRpm: sync, slipPct: Math.max(0, ((sync - rpm) / sync) * 100) };
    }
  }
  return null;
}

export function detectRpm(spec: Spectrum, opts: RpmOptions): RpmResult {
  const floor = opts.floor ?? noiseFloor(spec, Math.min(spec.sampleRate / 2, Math.max(opts.maxHarmonicHz * 1.2, 2000)));
  const { est, peaks } = estimateMains(spec, floor, opts.mainsHz);
  const mains = est ?? opts.mainsHz;
  const ctx = new Ctx(spec, floor, mains, opts.mainsTolHz ?? 0.3, opts.mainsRejection, opts.minHz ?? 0);
  const nyq = spec.sampleRate / 2 - spec.binHz * 4;
  const maxHz = Math.min(opts.maxHarmonicHz, nyq);
  ctx.maxTableHz = maxHz * 1.05;
  ctx.minHarmonics = opts.minHarmonics ?? 2;
  ctx.prominence = !!opts.prominence;
  const B = opts.blades && opts.blades > 1 ? Math.round(opts.blades) : 0;

  let f0: number;
  let score: number;
  let fromBladePass = false;

  if (B && opts.bladeCheck) {
    // On microphone spectra a blade-pass comb with teeth closer than 4 bins
    // (~5.9 Hz, below any real fan's blade-pass) cannot be resolved: nothing
    // lands half- or third-way between its teeth to penalise it, so it scores
    // on whatever peaks happen to fall inside its overlapping windows.
    const lo = ctx.prominence ? Math.max(opts.fmin, 4 * spec.binHz) : opts.fmin;
    const hi = Math.min(opts.fmax * B, nyq / 2);
    const g = searchComb(ctx, lo, hi, maxHz);
    score = g.score;
    const gRef = refine(ctx, g.c, maxHz);
    // Blade-pattern contrast: do harmonics k·g with k % B == 0 stand out?
    const K = Math.min(24, Math.floor(maxHz / gRef));
    let sB = 0;
    let nB = 0;
    let sO = 0;
    let nO = 0;
    for (let k = 1; k <= K; k++) {
      const s = ctx.snr(k * gRef);
      if (Number.isNaN(s)) continue;
      if (k % B === 0) {
        sB += s;
        nB++;
      } else {
        sO += s;
        nO++;
      }
    }
    const contrast = (nB ? sB / nB : 0) - (nO ? sO / nO : 0);
    if (contrast > 6 && gRef <= opts.fmax) {
      f0 = gRef;
    } else {
      f0 = gRef / B;
      fromBladePass = true;
    }
    if (f0 < opts.fmin * 0.98 || f0 > opts.fmax * 1.02) score = Math.min(score, 0);
  } else {
    // Without the blade check a fan is searched like any machine over 2–100 Hz,
    // which is how blade-pass gets mistaken for rotation (kept for A/B tests).
    // Two harmonics must fit below Nyquist, unless one is enough (the
    // accelerometer, whose 50–60 Hz rate leaves room for only the 1× of a
    // table fan: capping at Nyquist/2 there read such a fan at half speed).
    const hi = Math.min(B ? Math.max(opts.fmax, 100) : opts.fmax, ctx.minHarmonics <= 1 ? nyq : nyq / 2);
    const g = searchComb(ctx, opts.fmin, hi, maxHz);
    score = g.score;
    f0 = refine(ctx, g.c, maxHz);
  }

  // Confidence: how many of the comb fundamental's first harmonics clearly stand out.
  let strong = 0;
  const comb0 = fromBladePass && B ? f0 * B : f0;
  if (Number.isFinite(comb0) && comb0 > 0) {
    for (let k = 1; k <= 10; k++) {
      const s = ctx.snr(k * comb0);
      if (s >= 10) strong++;
    }
  }
  const found = Number.isFinite(score) && score > 0 && strong >= Math.min(2, ctx.minHarmonics);
  const quality: RpmResult['quality'] = !found ? 'none' : strong >= Math.min(GOOD_STRONG, ctx.minHarmonics + 1) && score >= GOOD_SCORE ? 'good' : 'weak';

  const harmonics: HarmonicInfo[] = [];
  if (Number.isFinite(f0) && f0 > 0) {
    for (let k = 1; k <= 10; k++) {
      const f = k * f0;
      if (f >= nyq) break;
      const p = peakNear(spec, f, ctx.tol(f));
      harmonics.push({ order: k, freq: p.freq, db: p.db, snr: p.db - floor[p.bin], mains: ctx.isMains(p.freq) });
    }
  }

  const rpm = f0 * 60;
  return {
    found,
    quality,
    f0,
    rpm,
    score: Number.isFinite(score) ? score : 0,
    strongHarmonics: strong,
    harmonics,
    bladePassHz: B ? f0 * B : null,
    fromBladePass,
    mainsEstimateHz: est,
    mainsPeaks: peaks,
    slip: null,
    floor,
  };
}
