import { fft, ifft, nextPow2 } from '../dsp/fft';

/**
 * Motion Lens: linear Eulerian video magnification (Wu et al., SIGGRAPH 2012),
 * reduced to what a phone can do in a couple of seconds:
 *   1. blur + downsample each grayscale frame by `down` (spatial low-pass),
 *   2. band-pass every pixel's brightness over time around the target
 *      frequency (ideal FFT band-pass),
 *   3. multiply by alpha, upsample, and add back onto the original frames.
 * Limit: a camera at `fps` frames per second can only show motion below
 * fps / 2 (≈15 Hz at 30 fps), so target the 1× wobble, not the blade pass.
 */

export interface LensInput {
  frames: Uint8Array[];
  width: number;
  height: number;
  fps: number;
}

export interface LensOptions {
  fLo: number;
  fHi: number;
  alpha: number;
  down?: number;
}

export function bandFor(centerHz: number, fps: number): { fLo: number; fHi: number } {
  const nyq = fps / 2;
  const c = Math.min(centerHz, nyq * 0.9);
  const half = Math.max(0.25, c * 0.2);
  return { fLo: Math.max(0.1, c - half), fHi: Math.min(nyq * 0.98, c + half) };
}

export function magnify(input: LensInput, o: LensOptions): Uint8ClampedArray[] {
  const { frames, width: W, height: H, fps } = input;
  const N = frames.length;
  const d = Math.max(1, o.down ?? 2);
  const w = Math.floor(W / d);
  const h = Math.floor(H / d);
  const px = w * h;

  // 1. spatial low-pass: box-average each d×d block, then 3×3 blur.
  const small = new Float32Array(px * N);
  const tmp = new Float32Array(px);
  for (let f = 0; f < N; f++) {
    const src = frames[f];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0;
        for (let yy = 0; yy < d; yy++) for (let xx = 0; xx < d; xx++) s += src[(y * d + yy) * W + x * d + xx];
        tmp[y * w + x] = s / (d * d);
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0;
        let n = 0;
        for (let yy = -1; yy <= 1; yy++) {
          const Y = y + yy;
          if (Y < 0 || Y >= h) continue;
          for (let xx = -1; xx <= 1; xx++) {
            const X = x + xx;
            if (X < 0 || X >= w) continue;
            s += tmp[Y * w + X];
            n++;
          }
        }
        small[f * px + y * w + x] = s / n;
      }
    }
  }

  // 2. temporal ideal band-pass per pixel.
  const P = nextPow2(N);
  const re = new Float64Array(P);
  const im = new Float64Array(P);
  const kLo = Math.floor((o.fLo / fps) * P);
  const kHi = Math.ceil((o.fHi / fps) * P);
  const filt = new Float32Array(px * N);
  for (let p = 0; p < px; p++) {
    let mean = 0;
    for (let f = 0; f < N; f++) mean += small[f * px + p];
    mean /= N;
    re.fill(0);
    im.fill(0);
    for (let f = 0; f < N; f++) re[f] = small[f * px + p] - mean;
    // pad by mirroring to reduce edge clicks
    for (let f = N; f < P; f++) re[f] = re[2 * N - f - 1 >= 0 ? 2 * N - f - 1 : 0];
    fft(re, im);
    for (let k = 0; k < P; k++) {
      const kk = k <= P / 2 ? k : P - k;
      if (kk < kLo || kk > kHi) {
        re[k] = 0;
        im[k] = 0;
      }
    }
    ifft(re, im);
    for (let f = 0; f < N; f++) filt[f * px + p] = re[f];
  }

  // 3. amplify, upsample (bilinear) and add back.
  const out: Uint8ClampedArray[] = [];
  for (let f = 0; f < N; f++) {
    const o8 = new Uint8ClampedArray(W * H);
    const src = frames[f];
    const base = f * px;
    for (let y = 0; y < H; y++) {
      const sy = Math.min(h - 1.001, Math.max(0, (y + 0.5) / d - 0.5));
      const y0 = Math.floor(sy);
      const fy = sy - y0;
      for (let x = 0; x < W; x++) {
        const sx = Math.min(w - 1.001, Math.max(0, (x + 0.5) / d - 0.5));
        const x0 = Math.floor(sx);
        const fx = sx - x0;
        const i00 = base + y0 * w + x0;
        const v =
          filt[i00] * (1 - fx) * (1 - fy) +
          filt[i00 + 1] * fx * (1 - fy) +
          filt[i00 + w] * (1 - fx) * fy +
          filt[i00 + w + 1] * fx * fy;
        o8[y * W + x] = src[y * W + x] + o.alpha * v;
      }
    }
    out.push(o8);
  }
  return out;
}

/** Mean absolute frame-to-frame change: a rough "how much is moving" number for the UI. */
export function motionEnergy(frames: ArrayLike<number>[]): number {
  if (frames.length < 2) return 0;
  let s = 0;
  let n = 0;
  for (let f = 1; f < frames.length; f++) {
    const a = frames[f - 1];
    const b = frames[f];
    for (let i = 0; i < a.length; i += 7) {
      s += Math.abs(b[i] - a[i]);
      n++;
    }
  }
  return s / n;
}
