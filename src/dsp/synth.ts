import { highpass } from './features';
/**
 * Synthetic machine sounds / vibrations.
 *
 * Used by the automated tests and by the in-app "Synthetic demo" (always
 * labelled SYNTHETIC in the UI). These are simple physical models, not
 * recordings: tones at rotation harmonics, blade-pass harmonics for fans,
 * mains hum, broadband noise, and optional fault signatures.
 */

export interface SynthOptions {
  sampleRate: number;
  seconds: number;
  /** Rotation frequency, Hz. */
  f0: number;
  /** Fan blade count; 0 = not a fan. */
  blades?: number;
  /** Relative amplitude of 1× (linear, 1 = reference). */
  oneX?: number;
  /** Extra 1× gain in dB (imbalance). */
  imbalanceDb?: number;
  /** Extra 2× gain in dB (misalignment). */
  misalignDb?: number;
  /** Looseness: adds harmonics 3–10 and half orders at this level (dB re 1×). 0 = off. */
  loosenessDb?: number;
  /** Bearing: impacts ringing at 4 kHz at this amplitude (linear). 0 = off. */
  bearing?: number;
  /** Mains hum amplitude (linear) at 50 Hz and harmonics. */
  mainsAmp?: number;
  mainsHz?: number;
  /** Number of mains harmonics (default 3). Real motor hum is rich in them. */
  mainsHarmonics?: number;
  /** White noise RMS. */
  noise?: number;
  /**
   * Real-phone effects (all optional, off by default):
   * pink room noise RMS, fan air turbulence (brown, low-frequency heavy) RMS,
   * and the phone mic's bass cut-off (4th-order high-pass at this frequency).
   */
  roomNoise?: number;
  turbulence?: number;
  micHighpassHz?: number;
  /** Overall gain (dB), e.g. to mimic a different phone distance. */
  gainDb?: number;
  /** Relative speed wander (e.g. 0.002 = ±0.2 %). */
  wander?: number;
  seed?: number;
}

/** Small deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(r: () => number): number {
  const u = Math.max(1e-12, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

const db2lin = (d: number) => Math.pow(10, d / 20);

export function synthMachine(o: SynthOptions): Float32Array {
  const sr = o.sampleRate;
  const n = Math.round(sr * o.seconds);
  const out = new Float32Array(n);
  const r = rng(o.seed ?? 1);
  const B = o.blades ?? 0;
  const base = 0.02;
  const amps: { order: number; amp: number; phase: number }[] = [];

  const add = (order: number, amp: number) => amps.push({ order, amp, phase: r() * Math.PI * 2 });

  if (B > 1) {
    // Fan: blade-pass harmonics dominate; weak once-per-turn component.
    for (let h = 1; h <= 12; h++) add(h * B, base * Math.pow(h, -0.7));
    add(1, base * (o.oneX ?? 0.08) * db2lin(o.imbalanceDb ?? 0));
    add(2, base * 0.04 * db2lin(o.misalignDb ?? 0));
  } else {
    add(1, base * (o.oneX ?? 1) * db2lin(o.imbalanceDb ?? 0));
    add(2, base * 0.5 * db2lin(o.misalignDb ?? 0));
    for (let h = 3; h <= 14; h++) add(h, base * 0.35 * Math.pow(h, -0.8));
  }
  if (o.loosenessDb && o.loosenessDb > -100) {
    const l = base * db2lin(o.loosenessDb);
    for (let h = 3; h <= 10; h++) if (!B || h % B !== 0) add(h, l * 0.8);
    for (const h of [0.5, 1.5, 2.5, 3.5]) add(h, l * 0.6);
  }

  const wander = o.wander ?? 0.0015;
  // slow random-walk speed variation
  let speed = 1;
  let phaseRot = 0;
  const g = db2lin(o.gainDb ?? 0);
  const mainsHz = o.mainsHz ?? 50;
  const mainsAmp = o.mainsAmp ?? 0;
  const mainsH = o.mainsHarmonics ?? 3;
  const noise = o.noise ?? 0.002;
  const room = o.roomNoise ?? 0;
  const turb = o.turbulence ?? 0;
  let p0 = 0;
  let p1 = 0;
  let p2 = 0;
  let brown = 0;
  const bearing = o.bearing ?? 0;
  const bpfo = 3.57; // outer-race defect order for a typical small bearing
  let nextImpact = 0;
  let ring = 0;
  let ringPhase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if (i % 480 === 0) {
      speed += (r() - 0.5) * wander * 0.2;
      speed = 1 + Math.max(-wander, Math.min(wander, speed - 1));
    }
    phaseRot += (2 * Math.PI * o.f0 * speed) / sr;
    let s = 0;
    for (const a of amps) s += a.amp * Math.sin(a.order * phaseRot + a.phase);
    if (mainsAmp) {
      for (let h = 1; h <= mainsH; h++) s += (mainsAmp / Math.sqrt(h)) * Math.sin(2 * Math.PI * h * mainsHz * t + h);
    }
    if (bearing) {
      if (t >= nextImpact) {
        ring = bearing * (0.7 + 0.6 * r());
        nextImpact = t + 1 / (o.f0 * bpfo);
      }
      ringPhase += (2 * Math.PI * 4000) / sr;
      s += ring * Math.sin(ringPhase);
      ring *= Math.exp(-1 / (sr * 0.0015));
    }
    s += noise * gauss(r);
    if (room) {
      // Paul Kellet's economy pink-noise filter
      const w = gauss(r);
      p0 = 0.99765 * p0 + w * 0.099046;
      p1 = 0.963 * p1 + w * 0.2965164;
      p2 = 0.57 * p2 + w * 1.0526913;
      s += room * 0.25 * (p0 + p1 + p2 + w * 0.1848);
    }
    if (turb) {
      brown = 0.995 * brown + gauss(r) * 0.1;
      s += turb * brown;
    }
    out[i] = s * g;
  }
  if (o.micHighpassHz) {
    let y = highpass(out, sr, o.micHighpassHz);
    y = highpass(y, sr, o.micHighpassHz);
    for (let i = 0; i < n; i++) out[i] = y[i];
  }
  return out;
}

/** Synthetic accelerometer stream: irregular timestamps like DeviceMotionEvent. */
export function synthMotion(f0: number, rateHz: number, seconds: number, seed = 3, imbalance = 1) {
  const r = rng(seed);
  const samples: { t: number; x: number; y: number; z: number }[] = [];
  let t = 0;
  while (t < seconds * 1000) {
    const ts = t / 1000;
    const v = 0.05 * imbalance * Math.sin(2 * Math.PI * f0 * ts) + 0.01 * Math.sin(2 * Math.PI * 2 * f0 * ts + 1);
    samples.push({
      t,
      x: v + 0.004 * gauss(r),
      y: 0.6 * v + 0.004 * gauss(r),
      z: 9.81 + 0.3 * v + 0.004 * gauss(r),
    });
    t += (1000 / rateHz) * (0.9 + 0.2 * r());
  }
  return samples;
}
