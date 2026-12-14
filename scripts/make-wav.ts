// Writes synthetic test WAVs (clearly synthetic, for automated tests only).
// Usage: npx vite-node scripts/make-wav.ts <outdir>
import { writeFileSync, mkdirSync } from 'node:fs';
import { synthMachine } from '../src/dsp/synth';

const out = process.argv[2] ?? 'e2e-out';
mkdirSync(out, { recursive: true });
function wav(samples: Float32Array, sr: number): Buffer {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + samples.length * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24);
  b.writeUInt32LE(sr * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 8 * 32767))), 44 + i * 2);
  return b;
}
const base = { sampleRate: 48000, seconds: 20, f0: 20.3, blades: 3, oneX: 0.15, mainsAmp: 0.004, mainsHarmonics: 8, noise: 0.004 };
writeFileSync(`${out}/synthetic-fan-healthy.wav`, wav(synthMachine({ ...base, seed: 11 }), 48000));
writeFileSync(`${out}/synthetic-fan-coin.wav`, wav(synthMachine({ ...base, seed: 12, imbalanceDb: 12 }), 48000));
// Quiet room: background noise only, no machine (for the "no signal" state).
const quiet = new Float32Array(48000 * 20);
let seed = 7;
for (let i = 0; i < quiet.length; i++) {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  quiet[i] = ((seed / 2 ** 32) - 0.5) * 0.0006;
}
writeFileSync(`${out}/synthetic-room-quiet.wav`, wav(quiet, 48000));
console.log('wrote', out);
