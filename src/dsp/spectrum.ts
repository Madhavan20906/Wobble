import { fft, nextPow2 } from './fft';

/**
 * A one-sided spectrum in dB. Level convention: a sinusoid of amplitude A
 * reads 20·log10(A) dB at its peak (0 dB = full-scale sine).
 */
export interface Spectrum {
  db: Float64Array;
  /** Linear power per bin (same scale as db, before log). */
  power: Float64Array;
  binHz: number;
  sampleRate: number;
  nfft: number;
  /** Number of averaged segments (Welch). */
  segments: number;
}

const windows = new Map<number, Float64Array>();
export function hann(n: number): Float64Array {
  let w = windows.get(n);
  if (w) return w;
  w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
  windows.set(n, w);
  return w;
}

/**
 * Welch-averaged spectrum: Hann window, `nfft`-point FFT, fractional overlap.
 * If the signal is shorter than nfft it is windowed over its full length and
 * zero-padded.
 */
export function welch(
  x: ArrayLike<number>,
  sampleRate: number,
  nfft = 32768,
  overlap = 0.5,
): Spectrum {
  const n = x.length;
  const segLen = Math.min(nfft, n);
  const w = hann(segLen);
  let wsum = 0;
  for (let i = 0; i < segLen; i++) wsum += w[i];
  const hop = Math.max(1, Math.floor(segLen * (1 - overlap)));
  const bins = nfft / 2 + 1;
  const power = new Float64Array(bins);
  const re = new Float64Array(nfft);
  const im = new Float64Array(nfft);
  let segments = 0;
  for (let start = 0; start + segLen <= n; start += hop) {
    // remove the segment mean so DC leakage does not mask low orders
    let mean = 0;
    for (let i = 0; i < segLen; i++) mean += x[start + i];
    mean /= segLen;
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < segLen; i++) re[i] = (x[start + i] - mean) * w[i];
    fft(re, im);
    for (let k = 0; k < bins; k++) power[k] += re[k] * re[k] + im[k] * im[k];
    segments++;
    if (segLen === n) break;
  }
  const scale = segments > 0 ? (2 / wsum) ** 2 / segments : 0;
  const db = new Float64Array(bins);
  for (let k = 0; k < bins; k++) {
    power[k] *= scale;
    db[k] = 10 * Math.log10(power[k] + 1e-20);
  }
  return { db, power, binHz: sampleRate / nfft, sampleRate, nfft, segments };
}

/** Sum the power spectra of several equally sampled channels (e.g. x/y/z acceleration). */
export function sumSpectra(specs: Spectrum[]): Spectrum {
  const first = specs[0];
  const power = new Float64Array(first.power.length);
  for (const s of specs) for (let k = 0; k < power.length; k++) power[k] += s.power[k];
  const db = new Float64Array(power.length);
  for (let k = 0; k < power.length; k++) db[k] = 10 * Math.log10(power[k] + 1e-20);
  return { ...first, power, db };
}

/** Quick single-window spectrum of the most recent samples, for the live plot. */
export function quickSpectrum(x: ArrayLike<number>, sampleRate: number, nfft = 16384): Spectrum {
  const n = Math.min(x.length, nfft);
  const tail = new Float64Array(n);
  const off = x.length - n;
  for (let i = 0; i < n; i++) tail[i] = x[off + i];
  return welch(tail, sampleRate, nextPow2(Math.max(n, 256)), 0);
}

/**
 * Running low-percentile (20th) noise floor (dB). A median would sit on the
 * peaks when harmonics are densely packed (a slow fan's blade-pass comb).
 * Evaluated on a decimated grid and linearly
 * interpolated, up to maxHz. Bins above maxHz copy the last value.
 */
export function noiseFloor(spec: Spectrum, maxHz = 12000, halfWidthHz = 30): Float64Array {
  const { db, binHz } = spec;
  const nb = db.length;
  const last = Math.min(nb - 1, Math.ceil(maxHz / binHz));
  const half = Math.max(5, Math.round(halfWidthHz / binHz));
  const step = Math.max(1, Math.floor(half / 3));
  const floor = new Float64Array(nb);
  const pts: number[] = [];
  const vals: number[] = [];
  const buf: number[] = [];
  for (let c = 0; c <= last; c += step) {
    buf.length = 0;
    const a = Math.max(1, c - half);
    const b = Math.min(nb - 1, c + half);
    for (let i = a; i <= b; i++) buf.push(db[i]);
    buf.sort((p, q) => p - q);
    pts.push(c);
    vals.push(buf[Math.floor(buf.length * 0.2)]);
  }
  if (pts[pts.length - 1] !== last) {
    pts.push(last);
    vals.push(vals[vals.length - 1]);
  }
  let j = 0;
  for (let i = 0; i < nb; i++) {
    if (i >= last) {
      floor[i] = vals[vals.length - 1];
      continue;
    }
    while (j < pts.length - 2 && pts[j + 1] < i) j++;
    const t = (i - pts[j]) / Math.max(1, pts[j + 1] - pts[j]);
    floor[i] = vals[j] + Math.min(1, Math.max(0, t)) * (vals[j + 1] - vals[j]);
  }
  return floor;
}

export interface Peak {
  freq: number;
  db: number;
  bin: number;
}

/**
 * Highest point within [f - tol, f + tol], refined by parabolic interpolation
 * on the dB values (sub-bin frequency accuracy).
 */
export function peakNear(spec: Spectrum, f: number, tolHz: number): Peak {
  const { db, binHz } = spec;
  const lo = Math.max(1, Math.floor((f - tolHz) / binHz));
  const hi = Math.min(db.length - 2, Math.ceil((f + tolHz) / binHz));
  if (hi < lo) {
    const b = Math.min(db.length - 2, Math.max(1, Math.round(f / binHz)));
    return { freq: b * binHz, db: db[b], bin: b };
  }
  let best = lo;
  for (let i = lo + 1; i <= hi; i++) if (db[i] > db[best]) best = i;
  const a = db[best - 1];
  const b = db[best];
  const c = db[best + 1];
  const denom = a - 2 * b + c;
  let delta = 0;
  if (denom < 0) delta = Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / denom));
  return { freq: (best + delta) * binHz, db: b - 0.25 * (a - c) * delta, bin: best };
}

/** Total power (dB) in a band. */
export function bandPowerDb(spec: Spectrum, f1: number, f2: number): number {
  const lo = Math.max(1, Math.floor(f1 / spec.binHz));
  const hi = Math.min(spec.power.length - 1, Math.ceil(f2 / spec.binHz));
  let s = 0;
  for (let i = lo; i <= hi; i++) s += spec.power[i];
  // Hann window: 1.5 bins of equivalent noise bandwidth
  return 10 * Math.log10(s / 1.5 + 1e-20);
}

/** Median of the floor between two frequencies. */
export function medianFloorDb(floor: Float64Array, binHz: number, f1: number, f2: number): number {
  const lo = Math.max(1, Math.floor(f1 / binHz));
  const hi = Math.min(floor.length - 1, Math.ceil(f2 / binHz));
  const v: number[] = [];
  for (let i = lo; i <= hi; i++) v.push(floor[i]);
  v.sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : -200;
}
