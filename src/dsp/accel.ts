import { Spectrum, sumSpectra, welch } from './spectrum';
import { nextPow2 } from './fft';

export interface MotionSample {
  /** Timestamp, ms. */
  t: number;
  x: number;
  y: number;
  z: number;
}

export interface MotionSpectrum {
  spec: Spectrum;
  /** Measured sample rate, Hz. */
  rate: number;
  samples: number;
  /** Highest frequency the accelerometer can show (Nyquist), Hz. */
  nyquist: number;
}

/** Measured average sample rate from timestamps. */
export function measuredRate(s: MotionSample[]): number {
  if (s.length < 2) return 0;
  return ((s.length - 1) * 1000) / (s[s.length - 1].t - s[0].t);
}

/**
 * DeviceMotion events arrive with jittery timing. Resample each axis onto a
 * uniform grid at the measured rate (linear interpolation), then sum the
 * three axis power spectra (orientation-independent and linear, unlike the
 * magnitude of the vector).
 */
export function motionSpectrum(s: MotionSample[]): MotionSpectrum | null {
  if (s.length < 64) return null;
  const rate = measuredRate(s);
  if (!(rate > 10)) return null;
  const t0 = s[0].t;
  const dur = (s[s.length - 1].t - t0) / 1000;
  const n = Math.floor(dur * rate);
  const axes = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + (i * 1000) / rate;
    while (j < s.length - 2 && s[j + 1].t < t) j++;
    const a = s[j];
    const b = s[j + 1];
    const u = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
    axes[0][i] = a.x + (b.x - a.x) * u;
    axes[1][i] = a.y + (b.y - a.y) * u;
    axes[2][i] = a.z + (b.z - a.z) * u;
  }
  // One Hann window over the whole record, zero-padded: best resolution for 8 s.
  const nfft = Math.max(4096, nextPow2(n) * 2);
  const specs = axes.map((ax) => welch(ax, rate, nfft, 0));
  return { spec: sumSpectra(specs), rate, samples: n, nyquist: rate / 2 };
}

/** Do two rotation estimates agree within tolerance (default 2 %)? */
export function sensorsAgree(fMic: number, fAcc: number, tol = 0.02): boolean {
  if (!(fMic > 0) || !(fAcc > 0)) return false;
  return Math.abs(fMic - fAcc) / fMic <= tol;
}
