import { Spectrum, bandPowerDb, medianFloorDb, peakNear } from './spectrum';

/** Orders measured for every reading (multiples of the rotation frequency). */
export const ORDERS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export interface Features {
  /** Peak level (dB) at each order, keyed by order as a string ("1", "1.5" …). NaN when unusable. */
  orders: Record<string, number>;
  /** Median noise floor 20–2000 Hz (dB): used to correct for phone distance. */
  floorDb: number;
  /** Broadband energy 2–10 kHz (dB). NaN for the accelerometer. */
  hfDb: number;
  /** Kurtosis of the 2 kHz high-passed signal (3 = Gaussian; impacts push it up). */
  kurtosis: number;
  /** Blade-pass level (dB), fans only. */
  bladePassDb: number;
}

export function isMainsFreq(f: number, mainsHz: number, tol = 0.3): boolean {
  if (mainsHz <= 0) return false;
  const n = Math.round(f / mainsHz);
  return n >= 1 && Math.abs(f - n * mainsHz) <= tol;
}

/** 2nd-order Butterworth high-pass (RBJ biquad), applied forward. */
export function highpass(x: ArrayLike<number>, sampleRate: number, fc: number): Float64Array {
  const w0 = (2 * Math.PI * fc) / sampleRate;
  const q = Math.SQRT1_2;
  const alpha = Math.sin(w0) / (2 * q);
  const cs = Math.cos(w0);
  const a0 = 1 + alpha;
  const b0 = (1 + cs) / 2 / a0;
  const b1 = -(1 + cs) / a0;
  const b2 = (1 + cs) / 2 / a0;
  const a1 = (-2 * cs) / a0;
  const a2 = (1 - alpha) / a0;
  const y = new Float64Array(x.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const xi = x[i];
    const yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    y[i] = yi;
    x2 = x1;
    x1 = xi;
    y2 = y1;
    y1 = yi;
  }
  return y;
}

export function kurtosis(x: ArrayLike<number>, skip = 0): number {
  let m = 0;
  const n = x.length - skip;
  if (n < 16) return NaN;
  for (let i = skip; i < x.length; i++) m += x[i];
  m /= n;
  let m2 = 0;
  let m4 = 0;
  for (let i = skip; i < x.length; i++) {
    const d = x[i] - m;
    const d2 = d * d;
    m2 += d2;
    m4 += d2 * d2;
  }
  m2 /= n;
  m4 /= n;
  return m2 > 0 ? m4 / (m2 * m2) : NaN;
}

export function extractFeatures(
  spec: Spectrum,
  floor: Float64Array,
  f0: number,
  opts: { mainsHz: number; blades?: number; samples?: ArrayLike<number> },
): Features {
  const orders: Record<string, number> = {};
  const nyq = spec.sampleRate / 2 - spec.binHz * 2;
  for (const k of ORDERS) {
    const f = k * f0;
    if (!(f > 0) || f >= nyq) {
      orders[String(k)] = NaN;
      continue;
    }
    const p = peakNear(spec, f, Math.max(0.6 * spec.binHz, 0.003 * f));
    orders[String(k)] = isMainsFreq(p.freq, opts.mainsHz) ? NaN : p.db;
  }
  const floorDb = medianFloorDb(floor, spec.binHz, 20, Math.min(2000, nyq));
  let hfDb = NaN;
  let kurt = NaN;
  if (spec.sampleRate >= 22000) {
    hfDb = bandPowerDb(spec, 2000, Math.min(10000, nyq));
    if (opts.samples) {
      const hp = highpass(opts.samples, spec.sampleRate, 2000);
      kurt = kurtosis(hp, Math.round(spec.sampleRate * 0.05));
    }
  }
  let bladePassDb = NaN;
  if (opts.blades && opts.blades > 1 && f0 * opts.blades < nyq) {
    const f = f0 * opts.blades;
    bladePassDb = peakNear(spec, f, Math.max(0.6 * spec.binHz, 0.003 * f)).db;
  }
  return { orders, floorDb, hfDb, kurtosis: kurt, bladePassDb };
}
