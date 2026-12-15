import type { Features } from './features';

/**
 * Rule-based verdicts from standard vibration-analysis rules of thumb,
 * evaluated as changes against a saved healthy baseline:
 *   1× up ≥ T dB (others flat)          → imbalance (heavier on one side)
 *   2× up ≥ T dB and above the 1× rise  → shaft / mount misalignment
 *   many harmonics or half-orders up    → something is loose
 *   2–10 kHz energy up and spikier      → possible bearing wear
 * T defaults to 6 dB and is adjustable in Settings (tune it from your tests).
 *
 * Every delta is first corrected by the change in the broadband noise floor,
 * so holding the phone a little closer or further does not look like a fault.
 */

export type VerdictKey =
  | 'healthy'
  | 'imbalance'
  | 'misalignment'
  | 'looseness'
  | 'bearing'
  | 'no-baseline'
  | 'no-signal'
  | 'speed-changed';

export interface Verdict {
  key: VerdictKey;
  /** Every rule that fired, strongest first. */
  findings: VerdictKey[];
  threshold: number;
  /** Floor-corrected change per order, dB (NaN when not measurable). */
  deltas: Record<string, number>;
  d1: number;
  d2: number;
  harmonicsUp: number;
  halfOrderDelta: number;
  hfDelta: number;
  kurtosisDelta: number;
  /** dB removed from every delta to correct for distance (floor change). */
  gainCorrection: number;
  /** Absolute-reading hints when there is no baseline. */
  hints: { key: 'two-x-dominant' | 'many-harmonics' | 'spiky' | 'half-orders'; value: number }[];
}

/** Largest speed difference from the baseline that still allows a comparison. */
export const SPEED_TOLERANCE = 0.12;

const HARMONIC_ORDERS = ['3', '4', '5', '6', '7', '8', '9', '10'];
const HALF_ORDERS = ['0.5', '1.5', '2.5'];

function mean(v: number[]): number {
  const f = v.filter(Number.isFinite);
  return f.length ? f.reduce((a, b) => a + b, 0) / f.length : NaN;
}

function emptyVerdict(key: VerdictKey, threshold: number): Verdict {
  return {
    key,
    findings: [key],
    threshold,
    deltas: {},
    d1: NaN,
    d2: NaN,
    harmonicsUp: 0,
    halfOrderDelta: NaN,
    hfDelta: NaN,
    kurtosisDelta: NaN,
    gainCorrection: 0,
    hints: [],
  };
}

export function absoluteHints(cur: Features): Verdict['hints'] {
  const hints: Verdict['hints'] = [];
  const o = cur.orders;
  if (Number.isFinite(o['1']) && Number.isFinite(o['2']) && o['2'] - o['1'] >= 6) {
    hints.push({ key: 'two-x-dominant', value: o['2'] - o['1'] });
  }
  const above = HARMONIC_ORDERS.filter((k) => Number.isFinite(o[k]) && o[k] - cur.floorDb >= 15).length;
  if (above >= 6) hints.push({ key: 'many-harmonics', value: above });
  const half = mean(HALF_ORDERS.map((k) => o[k] - cur.floorDb));
  if (Number.isFinite(half) && half >= 12) hints.push({ key: 'half-orders', value: half });
  if (Number.isFinite(cur.kurtosis) && cur.kurtosis >= 5) hints.push({ key: 'spiky', value: cur.kurtosis });
  return hints;
}

export function diagnose(
  cur: Features | null,
  base: Features | null,
  opts: { threshold: number; found: boolean; rpm?: number | null; baseRpm?: number | null },
): Verdict {
  const T = opts.threshold;
  if (!opts.found || !cur) return emptyVerdict('no-signal', T);
  if (!base) {
    const v = emptyVerdict('no-baseline', T);
    v.hints = absoluteHints(cur);
    return v;
  }
  // Vibration levels change with speed, so a baseline only means something at
  // the same speed (a fan regulator step is a 15–30 % change).
  if (opts.rpm && opts.baseRpm && Math.abs(opts.rpm / opts.baseRpm - 1) > SPEED_TOLERANCE) return emptyVerdict('speed-changed', T);

  let gain = cur.floorDb - base.floorDb;
  if (!Number.isFinite(gain)) gain = 0;
  gain = Math.max(-12, Math.min(12, gain));

  const deltas: Record<string, number> = {};
  for (const k of Object.keys(cur.orders)) {
    const a = cur.orders[k];
    const b = base.orders[k];
    deltas[k] = Number.isFinite(a) && Number.isFinite(b) ? a - b - gain : NaN;
  }
  const d1 = deltas['1'];
  const d2 = deltas['2'];
  const harmonicsUp = HARMONIC_ORDERS.filter((k) => deltas[k] >= T).length;
  const halfOrderDelta = mean(HALF_ORDERS.map((k) => deltas[k]));
  const hfDelta = Number.isFinite(cur.hfDb) && Number.isFinite(base.hfDb) ? cur.hfDb - base.hfDb - gain : NaN;
  const kurtosisDelta =
    Number.isFinite(cur.kurtosis) && Number.isFinite(base.kurtosis) ? cur.kurtosis - base.kurtosis : NaN;

  const scored: { key: VerdictKey; strength: number }[] = [];
  const upHarmonicsMean = mean(HARMONIC_ORDERS.map((k) => deltas[k]).filter((d) => d >= T));
  if (harmonicsUp >= 3 || halfOrderDelta >= T) {
    scored.push({ key: 'looseness', strength: Math.max(upHarmonicsMean || 0, halfOrderDelta || 0) - T + 1 });
  }
  if (hfDelta >= T && (kurtosisDelta >= 1 || cur.kurtosis >= 4 || hfDelta >= T + 4)) {
    scored.push({ key: 'bearing', strength: hfDelta - T });
  }
  if (d2 >= T && !(d1 >= d2 - 2)) scored.push({ key: 'misalignment', strength: d2 - T });
  if (d1 >= T) {
    // A pure 1× rise is imbalance; if everything rose it is looseness instead.
    scored.push({ key: 'imbalance', strength: d1 - T + (harmonicsUp >= 3 ? -3 : 0.5) });
  }
  scored.sort((a, b) => b.strength - a.strength);
  const findings = scored.length ? scored.map((s) => s.key) : (['healthy'] as VerdictKey[]);
  return {
    key: findings[0],
    findings,
    threshold: T,
    deltas,
    d1,
    d2,
    harmonicsUp,
    halfOrderDelta,
    hfDelta,
    kurtosisDelta,
    gainCorrection: gain,
    hints: absoluteHints(cur),
  };
}
