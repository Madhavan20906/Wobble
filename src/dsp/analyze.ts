import { Spectrum, noiseFloor, welch } from './spectrum';
import { RpmResult, SlipInfo, computeSlip, detectRpm } from './rpm';
import { Features, extractFeatures } from './features';
import { MotionSample, MotionSpectrum, motionSpectrum, sensorsAgree } from './accel';
import { MachineType, PROFILES } from './machines';

export interface AnalysisSettings {
  mainsHz: number;
  mainsRejection: boolean;
  bladeCheck: boolean;
}

export interface MachineInfo {
  type: MachineType;
  blades?: number;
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
  const prof = PROFILES[m.type];
  const floor = noiseFloor(spec, Math.min(sampleRate / 2, 12000));
  const rpm = detectRpm(spec, {
    ...prof,
    mainsHz: s.mainsHz,
    mainsRejection: s.mainsRejection,
    blades: m.type === 'fan' ? m.blades : undefined,
    bladeCheck: s.bladeCheck,
    minHz: MIC_MIN_HZ,
    prominence: true,
    floor,
  });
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
  const prof = PROFILES[m.type];
  const fmax = Math.min(prof.fmax, ms.nyquist * 0.9);
  if (fmax <= prof.fmin) return null;
  const rpm = detectRpm(ms.spec, {
    fmin: Math.max(prof.fmin, 1),
    fmax,
    maxHarmonicHz: ms.nyquist * 0.96,
    mainsHz: 0,
    mainsRejection: false,
    bladeCheck: false,
    minHarmonics: 1,
  });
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
