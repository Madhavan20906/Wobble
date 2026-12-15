// Realistic-phone sweep: a phone mic's steep bass cut-off, pink room noise,
// fan air turbulence (often louder than the tones) and motor tones that are
// not blade-pass harmonics. The rule under test: Wobble may say "no clear
// rotation", but it must not show a wrong speed.
import { it, expect } from 'vitest';
import { synthMachine } from '../src/dsp/synth';
import { analyzeMic } from '../src/dsp/analyze';
import type { FanKind } from '../src/dsp/machines';

const SR = 48000;
const ON = { mainsHz: 50, mainsRejection: true, bladeCheck: true };

function run(kind: FanKind, rpms: number[], turb: number, withKind: boolean) {
  const res = { n: 0, ok: 0, none: 0, wrong: 0, examples: [] as string[] };
  for (const rpm of rpms) for (const b of [3, 4, 5]) for (const seed of [1, 2]) {
    const x = synthMachine({ sampleRate: SR, seconds: 8, f0: rpm / 60, blades: b, oneX: 0.1, noise: 0.001, roomNoise: 0.01, turbulence: turb, micHighpassHz: 120, mainsAmp: 0.003, mainsHarmonics: 6, wander: 0.004, seed });
    for (let i = 0; i < x.length; i++) x[i] += 0.004 * Math.sin((2 * Math.PI * 437.3 * i) / SR) + 0.003 * Math.sin((2 * Math.PI * 713.9 * i) / SR + 1);
    const r = analyzeMic(x, SR, { type: 'fan', blades: b, fanKind: withKind ? kind : undefined }, ON).rpm;
    res.n++;
    if (!r.found) res.none++;
    else if (Math.abs(r.rpm - rpm) / rpm < 0.03) res.ok++;
    else {
      res.wrong++;
      if (res.examples.length < 3) res.examples.push(`${rpm}/${b}b→${Math.round(r.rpm)} (${r.quality})`);
    }
  }
  return res;
}

const CASES: { kind: FanKind; rpms: number[] }[] = [
  { kind: 'table', rpms: [900, 1050, 1200, 1350] },
  { kind: 'ceiling', rpms: [180, 240, 300, 350] },
  { kind: 'exhaust', rpms: [1300, 2300] },
];

it('realistic phone: no wrong speeds when the fan kind is known', () => {
  let wrong = 0;
  let tableOk = 0;
  for (const turb of [0.01, 0.03, 0.06]) for (const c of CASES) {
    const before = run(c.kind, c.rpms, turb, false);
    const after = run(c.kind, c.rpms, turb, true);
    console.log(`air ${turb} ${c.kind.padEnd(8)} wide range: ok ${before.ok}/${before.n} none ${before.none} WRONG ${before.wrong} ${before.examples.join(' ')} | with kind: ok ${after.ok}/${after.n} none ${after.none} WRONG ${after.wrong} ${after.examples.join(' ')}`);
    wrong += after.wrong;
    if (c.kind === 'table' && turb <= 0.03) tableOk += after.ok;
  }
  expect(wrong).toBe(0);
  // table fans at normal noise must actually be measured, not just "not found"
  expect(tableOk).toBeGreaterThanOrEqual(40);
}, 600000);
