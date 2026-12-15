import { Spectrum, noiseFloor, welch } from './spectrum';
import { RpmResult, SlipInfo, computeSlip, detectRpm } from './rpm';
import { Features, extractFeatures } from './features';
import { MotionSample, MotionSpectrum, motionSpectrum, sensorsAgree } from './accel';
import { FanKind, MachineType, profileFor } from './machines';

export interface AnalysisSettings {
  mainsHz: number;
  mainsRejection: boolean;
  bladeCheck: boolean;
}

export interface MachineInfo {
  type: MachineType;
  blades?: number;
  /** Fans only: narrows the speed search to that kind of fan. */
  fanKind?: FanKind;
  /** Rotation frequency (Hz) of this machine's baseline, if it has one. */
  baselineHz?: number;
}

/**
 * Loose parts and blade-pass patterns add tones at ½× and ⅓×, so the comb can
 * fit half or a third of the real speed. When the baseline speed is known and
 * the first answer is missing or sits at ½ or ⅓ of it, search again within
 * ±8 % of the baseline and keep that answer if it is found.
 */
export function nearBaseline(first: RpmResult, baselineHz: number | undefined, retry: (fmin: number, fmax: number) => RpmResult | null): RpmResult {
  if (!baselineHz || !(baselineHz > 0)) return first;
  const subMultiple = first.found && [2, 3].some((n) => Math.abs(first.f0 * n - baselineHz) / baselineHz < 0.04);
  if (first.found && !subMultiple) return first;
  const again = retry(baselineHz * 0.92, baselineHz * 1.08);
  return again?.found ? again : first;
}

export interface SensorAnalysis {
  spec: Spectrum;
  rpm: RpmResult;
  features: Features | null;
}

export interface Analysis {
  mic: SensorAnalysis | null;
  acc: (SensorAnalysis & { motion: MotionSpectrum }) | null;
  /** Mic and accelerometer agree on the rotation frequency. */
  confirmedBy2: boolean;
  /** Best rotation estimate (mic first, accelerometer if the mic found nothing). */
  best: RpmResult | null;
  slip: SlipInfo | null;
}

/** Lowest frequency trusted from a phone microphone (they roll off below ~20 Hz). */
export const MIC_MIN_HZ = 15;

export function analyzeMic(samples: Float32Array, sampleRate: number, m: MachineInfo, s: AnalysisSettings): SensorAnalysis {
  const nfft = sampleRate > 30000 ? 32768 : 16384;
  const spec = welch(samples, sampleRate, nfft, 0.5);
  const prof = profileFor(m.type, m.fanKind);
  const floor = noiseFloor(spec, Math.min(sampleRate / 2, 12000));
  const opts = {
    ...prof,
    mainsHz: s.mainsHz,
    mainsRejection: s.mainsRejection,
    blades: m.type === 'fan' ? m.blades : undefined,
    bladeCheck: s.bladeCheck,
    minHz: MIC_MIN_HZ,
    prominence: true,
    floor,
  };
  const rpm = nearBaseline(detectRpm(spec, opts), m.baselineHz, (fmin, fmax) => detectRpm(spec, { ...opts, fmin, fmax, blades: undefined }));
  const features = rpm.found
    ? extractFeatures(spec, floor, rpm.f0, {
        mainsHz: s.mainsRejection ? rpm.mainsEstimateHz ?? s.mainsHz : 0,
        blades: m.type === 'fan' ? m.blades : undefined,
        samples,
      })
    : null;
  return { spec, rpm, features };
}

export function analyzeMotion(motion: MotionSample[], m: MachineInfo): (SensorAnalysis & { motion: MotionSpectrum }) | null {
  const ms = motionSpectrum(motion);
  if (!ms) return null;
  const prof = profileFor(m.type, m.fanKind);
  const fmax = Math.min(prof.fmax, ms.nyquist * 0.9);
  if (fmax <= prof.fmin) return null;
  const opts = {
    fmin: Math.max(prof.fmin, 1),
    fmax,
    maxHarmonicHz: ms.nyquist * 0.96,
    mainsHz: 0,
    mainsRejection: false,
    bladeCheck: false,
    minHarmonics: 1,
  };
  const rpm = nearBaseline(detectRpm(ms.spec, opts), m.baselineHz, (lo, hi) =>
    hi <= ms.nyquist * 0.9 ? detectRpm(ms.spec, { ...opts, fmin: lo, fmax: hi }) : null,
  );
  const floor = rpm.floor;
  const features = rpm.found ? extractFeatures(ms.spec, floor, rpm.f0, { mainsHz: 0 }) : null;
  return { spec: ms.spec, rpm, features, motion: ms };
}

export function analyze(
  audio: { samples: Float32Array; sampleRate: number } | null,
  motion: MotionSample[] | null,
  m: MachineInfo,
  s: AnalysisSettings,
): Analysis {
  const mic = audio ? analyzeMic(audio.samples, audio.sampleRate, m, s) : null;
  const acc = motion && motion.length ? analyzeMotion(motion, m) : null;
  const confirmedBy2 = !!(mic?.rpm.found && acc?.rpm.found && sensorsAgree(mic.rpm.f0, acc.rpm.f0));
  const best = mic?.rpm.found ? mic.rpm : acc?.rpm.found ? acc.rpm : mic?.rpm ?? acc?.rpm ?? null;
  const slip = best?.found && m.type === 'motor' ? computeSlip(best.rpm, best.mainsEstimateHz ?? s.mainsHz) : null;
  return { mic, acc, confirmedBy2, best, slip };
}

/** Peak-preserving downsample of a spectrum to `points` values between 0 and maxHz (for storage and reports). */
export function compactSpectrum(spec: Spectrum, maxHz: number, points = 1200): { maxHz: number; db: number[] } {
  const db: number[] = [];
  const top = Math.min(maxHz, spec.sampleRate / 2);
  for (let i = 0; i < points; i++) {
    const a = Math.floor(((i / points) * top) / spec.binHz);
    const b = Math.max(a, Math.floor((((i + 1) / points) * top) / spec.binHz) - 1);
    let m = -200;
    for (let k = a; k <= b && k < spec.db.length; k++) m = Math.max(m, spec.db[k]);
    db.push(Math.round(m * 10) / 10);
  }
  return { maxHz: top, db };
}

/** Sensible plot range for a result: show the first ~12 orders / blade-pass harmonics. */
export function plotMaxHz(rpm: RpmResult | null, sampleRate: number): number {
  if (!rpm || !rpm.found) return Math.min(2000, sampleRate / 2);
  const top = Math.max(rpm.f0 * 12, (rpm.bladePassHz ?? 0) * 6, 200);
  return Math.min(sampleRate / 2, Math.ceil(top / 50) * 50);
}
