// Hand-drawn canvas plots: the spectrum "engraved plate" with its order ruler, and the
// logbook history chart. Colours come from the theme tokens (or a fixed paper palette for
// the printed job card).
import type { RpmResult } from '../dsp/rpm';
import { drawMark, type MarkKind } from './glyphs';

export interface PlotData {
  maxHz: number;
  db: number[];
}

export interface PlotLabel {
  freq: number;
  text: string;
  kind: 'order' | 'bp' | 'mains';
}

export interface Highlight {
  freq: number;
  text: string;
}

export interface Palette {
  plate: string;
  grid: string;
  axis: string;
  ink: string;
  ink2: string;
  hl: string;
  hlBand: string;
  ok: string;
  fault: string;
  bg: string;
}

/** Fixed paper palette for the job card (always printed on light stock). */
export const PAPER: Palette = {
  plate: '#E5E1D5',
  grid: '#CFC9B9',
  axis: '#565B61',
  ink: '#16181B',
  ink2: '#565B61',
  hl: '#F5C518',
  hlBand: 'rgba(245,197,24,.6)',
  ok: '#1F6B4A',
  fault: '#C2410C',
  bg: '#F1EEE6',
};

export function palette(): Palette {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string) => cs.getPropertyValue(n).trim();
  return { plate: v('--surface'), grid: v('--rule'), axis: v('--ink-2'), ink: v('--ink'), ink2: v('--ink-2'), hl: v('--hl'), hlBand: v('--hl-band'), ok: v('--ok'), fault: v('--fault'), bg: v('--bg') };
}

const MONO = "'IBM Plex Mono', 'Plex Mono Fallback', ui-monospace, monospace";

function setupCanvas(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth || c.width;
  const h = c.clientHeight || c.height;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  const g = c.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return g;
}

export function labelsFor(rpm: RpmResult | null, maxHz: number): PlotLabel[] {
  if (!rpm || !rpm.found) return [];
  const out: PlotLabel[] = [];
  if (rpm.bladePassHz) {
    for (let k = 1; k <= 3; k++) {
      const f = k * rpm.bladePassHz;
      if (f <= maxHz) out.push({ freq: f, text: k === 1 ? 'BP' : `${k}BP`, kind: 'bp' });
    }
  }
  for (let k = 1; k <= 40; k++) {
    const f = k * rpm.f0;
    if (f > maxHz) break;
    out.push({ freq: f, text: `${k}×`, kind: 'order' });
  }
  for (const m of rpm.mainsPeaks.slice(0, 6)) {
    if (m.freq <= maxHz) out.push({ freq: m.freq, text: `~${Math.round(m.freq)}`, kind: 'mains' });
  }
  return out;
}

export interface SpectrumOpts {
  maxHz: number;
  labels?: PlotLabel[];
  baseline?: PlotData | null;
  highlights?: Highlight[];
  /** 0–1: highlighter sweep progress. */
  hlProgress?: number;
  /** 0–1: ruler alignment progress (1 = aligned with the peaks). */
  ruler?: number;
  /** Reserve the ruler strip even when nothing is found (keeps the plate still). */
  rulerHint?: string;
  fontScale?: number;
  pal?: Palette;
}

export function drawSpectrum(c: HTMLCanvasElement, data: PlotData | null, opts: SpectrumOpts): void {
  const g = setupCanvas(c);
  drawSpectrumOn(g, c.clientWidth || c.width, c.clientHeight || c.height, data, opts);
}

export function drawSpectrumOn(g: CanvasRenderingContext2D, W: number, H: number, data: PlotData | null, opts: SpectrumOpts): void {
  const fs = opts.fontScale ?? 1;
  const P = opts.pal ?? palette();
  const labels = opts.labels ?? [];
  const showRuler = labels.length > 0 || !!opts.rulerHint;
  const padL = 40 * fs;
  const padR = 10 * fs;
  const padT = 12 * fs;
  const axisH = 20 * fs;
  const rulerH = showRuler ? 52 * fs : 0;
  const pw = W - padL - padR;
  const ph = H - padT - axisH - rulerH;
  const maxHz = opts.maxHz;
  const plotBottom = padT + ph;

  g.fillStyle = P.plate;
  g.fillRect(0, 0, W, H);

  const valuesIn = (d: PlotData) => {
    const n = Math.max(1, Math.floor((maxHz / d.maxHz) * d.db.length));
    return d.db.slice(0, Math.min(n, d.db.length));
  };
  let top = -40;
  if (data) {
    const v = valuesIn(data).filter((x) => x > -190);
    if (v.length) top = Math.max(...v);
  }
  const yMax = Math.ceil((top + 8) / 10) * 10;
  const yMin = yMax - 70;
  const X = (f: number) => padL + (f / maxHz) * pw;
  const Y = (d: number) => padT + (1 - (Math.max(yMin, Math.min(yMax, d)) - yMin) / (yMax - yMin)) * ph;

  // engraved grid: fine minor lines, firmer majors
  const step = niceStep(maxHz / 6);
  g.lineWidth = 1;
  g.strokeStyle = P.grid;
  g.globalAlpha = 0.5;
  g.beginPath();
  for (let f = 0; f <= maxHz + 1e-9; f += step / 5) {
    const x = Math.round(X(f)) + 0.5;
    g.moveTo(x, padT);
    g.lineTo(x, plotBottom);
  }
  for (let d = yMin; d <= yMax; d += 5) {
    const y = Math.round(Y(d)) + 0.5;
    g.moveTo(padL, y);
    g.lineTo(padL + pw, y);
  }
  g.stroke();
  g.globalAlpha = 1;
  g.beginPath();
  for (let f = 0; f <= maxHz + 1e-9; f += step) {
    const x = Math.round(X(f)) + 0.5;
    g.moveTo(x, padT);
    g.lineTo(x, plotBottom);
  }
  for (let d = yMin; d <= yMax; d += 10) {
    const y = Math.round(Y(d)) + 0.5;
    g.moveTo(padL, y);
    g.lineTo(padL + pw, y);
  }
  g.stroke();
  g.strokeStyle = P.ink;
  g.lineWidth = 1.5 * fs;
  g.strokeRect(padL, padT, pw, ph);

  // scale labels
  g.fillStyle = P.axis;
  g.font = `${10.5 * fs}px ${MONO}`;
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  for (let d = yMin; d <= yMax; d += 20) g.fillText(`${d}`, padL - 5 * fs, Y(d));
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillText('dB', 4 * fs, 0);
  g.textAlign = 'center';
  for (let f = 0; f <= maxHz + 1e-9; f += step) {
    if (X(f) > padL + pw - 30 * fs) continue;
    g.fillText(f >= 1000 ? `${(f / 1000).toFixed(f % 1000 ? 1 : 0)}k` : `${Math.round(f)}`, X(f), plotBottom + 5 * fs);
  }
  g.textAlign = 'right';
  g.fillText('Hz', padL + pw, plotBottom + 5 * fs);

  const ruler = opts.ruler ?? 1;
  const stretch = 1 + (1 - ruler) * 0.24;
  const orders = labels.filter((l) => l.kind === 'order');

  // order guides (behind the traces), fading in as the ruler aligns
  if (orders.length && ruler > 0.6) {
    g.save();
    g.globalAlpha = (ruler - 0.6) / 0.4;
    g.strokeStyle = P.ink2;
    g.lineWidth = 1;
    g.setLineDash([2 * fs, 4 * fs]);
    g.beginPath();
    for (const l of orders) {
      const x = Math.round(X(l.freq)) + 0.5;
      if (x > padL + pw) continue;
      g.moveTo(x, padT);
      g.lineTo(x, plotBottom);
    }
    g.stroke();
    g.restore();
  }

  // highlighter bands (rises over threshold), swept left to right
  const hp = opts.hlProgress ?? 1;
  for (const hlt of opts.highlights ?? []) {
    const x = X(hlt.freq);
    if (x < padL || x > padL + pw) continue;
    const bw = Math.max(14 * fs, pw * 0.028);
    g.fillStyle = P.hlBand;
    g.fillRect(x - bw / 2, padT + 1, bw * hp, ph - 2);
  }

  // traces: baseline dashed (ink-2) behind, now solid (ink)
  const line = (d: PlotData, color: string, width: number, dash: number[]) => {
    const v = valuesIn(d);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.setLineDash(dash);
    g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < v.length; i++) {
      const x = X(((i + 0.5) / d.db.length) * d.maxHz);
      const y = Y(v[i]);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    g.setLineDash([]);
  };
  g.save();
  g.beginPath();
  g.rect(padL, padT, pw, ph);
  g.clip();
  if (opts.baseline) line(opts.baseline, P.ink2, 1.25 * fs, [5 * fs, 3 * fs]);
  if (data) line(data, P.ink, 1.6 * fs, []);
  g.restore();

  // chalk callouts on the highlighted peaks: biggest rise first, never overlapping (two rows)
  if (hp >= 1) {
    g.font = `600 ${11 * fs}px ${MONO}`;
    g.textBaseline = 'middle';
    const rows: [number, number][][] = [[], []];
    const sorted = (opts.highlights ?? []).slice().sort((a, b) => parseFloat(b.text) - parseFloat(a.text));
    for (const hlt of sorted) {
      const x = X(hlt.freq);
      if (x < padL || x > padL + pw) continue;
      const tw = g.measureText(hlt.text).width + 10 * fs;
      const bx = Math.min(Math.max(x - tw / 2, padL + 2), padL + pw - tw - 2);
      const ri = rows.findIndex((row) => row.every(([a, b]) => bx + tw + 4 * fs < a || bx > b + 4 * fs));
      if (ri < 0) continue;
      rows[ri].push([bx, bx + tw]);
      const by = padT + 6 * fs + ri * 22 * fs;
      g.fillStyle = '#F5C518';
      g.fillRect(bx, by, tw, 18 * fs);
      g.strokeStyle = '#16181B';
      g.lineWidth = 1.5 * fs;
      g.strokeRect(bx, by, tw, 18 * fs);
      g.fillStyle = '#16181B';
      g.textAlign = 'left';
      g.fillText(hlt.text, bx + 5 * fs, by + 9.5 * fs);
    }
  }

  // order ruler
  if (showRuler) {
    const r0 = plotBottom + axisH;
    const rh = rulerH - 4 * fs;
    g.fillStyle = P.bg;
    g.fillRect(padL, r0, pw, rh);
    g.strokeStyle = P.ink;
    g.lineWidth = 1.5 * fs;
    g.strokeRect(padL, r0, pw, rh);
    g.strokeStyle = P.grid;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(padL, r0 + 24 * fs);
    g.lineTo(padL + pw, r0 + 24 * fs);
    g.stroke();
    g.fillStyle = P.axis;
    g.font = `600 ${9.5 * fs}px ${MONO}`;
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    g.fillText('×1', padL - 5 * fs, r0 + 12 * fs);
    g.fillText('BP~', padL - 5 * fs, r0 + 36 * fs);
    if (!labels.length) {
      g.textAlign = 'center';
      g.font = `${10 * fs}px ${MONO}`;
      g.fillText(opts.rulerHint ?? '', padL + pw / 2, r0 + rh / 2);
    }
    const row = (list: PlotLabel[], yTop: number, color: (l: PlotLabel) => string, s: number) => {
      let lastX = -1e9;
      g.font = `600 ${10 * fs}px ${MONO}`;
      g.textAlign = 'center';
      g.textBaseline = 'top';
      for (const l of list) {
        const x = X(l.freq * s);
        if (x < padL + 2 || x > padL + pw - 2) continue;
        const key = l.text === '1×' || l.text === 'BP';
        g.strokeStyle = color(l);
        g.lineWidth = (key ? 2.5 : 1.5) * fs;
        g.beginPath();
        g.moveTo(Math.round(x) + 0.5, yTop);
        g.lineTo(Math.round(x) + 0.5, yTop + (key ? 9 : 6) * fs);
        g.stroke();
        const tw = g.measureText(l.text).width;
        if (x - tw / 2 > lastX + 4 * fs && x + tw / 2 < padL + pw) {
          g.fillStyle = color(l);
          g.fillText(l.text, x, yTop + 10.5 * fs);
          lastX = x + tw / 2;
        }
      }
    };
    row(orders, r0, () => P.ink, stretch);
    row(labels.filter((l) => l.kind !== 'order'), r0 + 24 * fs, (l) => (l.kind === 'mains' ? P.ink2 : P.ink), 1);
  }
}

function niceStep(raw: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= raw) return m * p;
  return 10 * p;
}

export interface SeriesPoint {
  at: number;
  value: number;
  baseline?: boolean;
  kind?: MarkKind;
}

/** Logbook chart: one ruled strip per series, verdict marks on each check, baseline as a dashed datum. */
export function drawHistory(c: HTMLCanvasElement, series: { name: string; points: SeriesPoint[]; unit: string }[]): void {
  const g = setupCanvas(c);
  const W = c.clientWidth || c.width;
  const H = c.clientHeight || c.height;
  const P = palette();
  g.fillStyle = P.plate;
  g.fillRect(0, 0, W, H);
  const rowH = H / series.length;
  series.forEach((s, idx) => {
    const y0 = idx * rowH;
    const pad = { l: 48, r: 18, t: 30, b: 22 };
    const pts = s.points.filter((p) => Number.isFinite(p.value));
    const x0 = pad.l;
    const x1 = W - pad.r;
    const top = y0 + pad.t;
    const bot = y0 + rowH - pad.b;
    g.strokeStyle = P.grid;
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i <= 4; i++) {
      const y = Math.round(top + ((bot - top) * i) / 4) + 0.5;
      g.moveTo(x0, y);
      g.lineTo(x1, y);
    }
    g.stroke();
    if (idx > 0) {
      g.strokeStyle = P.ink;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(0, y0 + 0.75);
      g.lineTo(W, y0 + 0.75);
      g.stroke();
    }
    g.fillStyle = P.ink;
    g.font = `600 11px ${MONO}`;
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(`${s.name.toUpperCase()}  ${s.unit}`, 10, y0 + 10);
    if (pts.length === 0) {
      g.fillStyle = P.axis;
      g.font = `11px ${MONO}`;
      g.fillText('no readings yet', x0, (top + bot) / 2 - 6);
      return;
    }
    const tMin = Math.min(...pts.map((p) => p.at));
    const tMax = Math.max(...pts.map((p) => p.at));
    let vMin = Math.min(...pts.map((p) => p.value));
    let vMax = Math.max(...pts.map((p) => p.value));
    // never stretch a tiny change across the whole strip: at least ±4 % (min 50) of speed, or 6 dB
    const minSpan = s.unit === 'RPM' ? Math.max(Math.abs((vMax + vMin) / 2) * 0.08, 50) : 6;
    if (vMax - vMin < minSpan) {
      const mid = (vMax + vMin) / 2;
      vMin = mid - minSpan / 2;
      vMax = mid + minSpan / 2;
    }
    const span = vMax - vMin;
    vMin -= span * 0.18;
    vMax += span * 0.18;
    const X = (t: number) => x0 + 12 + (tMax > tMin ? (t - tMin) / (tMax - tMin) : 0.5) * (x1 - x0 - 24);
    const Y = (v: number) => top + (1 - (v - vMin) / (vMax - vMin)) * (bot - top);
    g.fillStyle = P.axis;
    g.font = `10.5px ${MONO}`;
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    const hi = vMax - span * 0.18;
    const lo = vMin + span * 0.18;
    g.fillText(fmt(hi), x0 - 6, Y(hi));
    if (Math.abs(Y(hi) - Y(lo)) > 14) g.fillText(fmt(lo), x0 - 6, Y(lo));
    const base = pts.find((p) => p.baseline);
    if (base) {
      g.strokeStyle = P.ink2;
      g.lineWidth = 1.25;
      g.setLineDash([6, 4]);
      g.beginPath();
      g.moveTo(x0, Y(base.value));
      g.lineTo(x1, Y(base.value));
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = P.ink2;
      g.textAlign = 'right';
      g.textBaseline = 'bottom';
      g.font = `600 10px ${MONO}`;
      g.fillText('BASELINE', x1, Y(base.value) - 4);
    }
    g.strokeStyle = P.ink;
    g.lineWidth = 1.75;
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(X(p.at), Y(p.value)) : g.moveTo(X(p.at), Y(p.value))));
    g.stroke();
    for (const p of pts) {
      const kind = p.kind ?? 'none';
      if (kind === 'none') {
        g.fillStyle = P.plate;
        g.beginPath();
        g.arc(X(p.at), Y(p.value), 6.5, 0, Math.PI * 2);
        g.fill();
      }
      drawMark(g, kind, X(p.at), Y(p.value), 7, kind === 'ok' ? P.ok : kind === 'fault' ? P.fault : P.ink2, P.plate);
    }
    if (idx === series.length - 1) {
      const d = (t: number) => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      g.fillStyle = P.axis;
      g.font = `10.5px ${MONO}`;
      g.textBaseline = 'top';
      g.textAlign = 'left';
      g.fillText(d(tMin), x0, bot + 6);
      if (tMax > tMin) {
        g.textAlign = 'right';
        g.fillText(d(tMax), x1, bot + 6);
      }
    }
  });
}

function fmt(v: number): string {
  return Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1);
}
