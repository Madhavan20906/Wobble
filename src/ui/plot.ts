import type { RpmResult } from '../dsp/rpm';

export interface PlotData {
  maxHz: number;
  db: number[];
}

export interface PlotLabel {
  freq: number;
  text: string;
  kind: 'order' | 'bp' | 'mains';
}

export const COLORS = {
  bg: '#0f1418',
  grid: '#24303a',
  axis: '#8a9aa8',
  line: '#4fd1c5',
  base: '#f6ad55',
  order: '#ffffff',
  bp: '#9f7aea',
  mains: '#718096',
};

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
  for (let k = 1; k <= 12; k++) {
    const f = k * rpm.f0;
    if (f > maxHz) break;
    if (k <= 4 || k % 2 === 0) out.push({ freq: f, text: `${k}×`, kind: 'order' });
  }
  for (const m of rpm.mainsPeaks.slice(0, 6)) {
    if (m.freq <= maxHz) out.push({ freq: m.freq, text: `~${Math.round(m.freq)}`, kind: 'mains' });
  }
  return out;
}

export function drawSpectrum(
  c: HTMLCanvasElement,
  data: PlotData | null,
  opts: { maxHz: number; labels?: PlotLabel[]; baseline?: PlotData | null; title?: string } = { maxHz: 1000 },
): void {
  const g = setupCanvas(c);
  const W = c.clientWidth || c.width;
  const H = c.clientHeight || c.height;
  drawSpectrumOn(g, W, H, data, opts);
}

export function drawSpectrumOn(
  g: CanvasRenderingContext2D,
  W: number,
  H: number,
  data: PlotData | null,
  opts: { maxHz: number; labels?: PlotLabel[]; baseline?: PlotData | null; title?: string; fontScale?: number },
): void {
  const fs = opts.fontScale ?? 1;
  const padL = 34 * fs;
  const padR = 8 * fs;
  const padT = 22 * fs;
  const padB = 22 * fs;
  g.fillStyle = COLORS.bg;
  g.fillRect(0, 0, W, H);
  const pw = W - padL - padR;
  const ph = H - padT - padB;
  const maxHz = opts.maxHz;

  const valuesIn = (d: PlotData) => {
    const n = Math.max(1, Math.floor((maxHz / d.maxHz) * d.db.length));
    return d.db.slice(0, Math.min(n, d.db.length));
  };
  let top = -40;
  if (data) {
    const v = valuesIn(data).filter((x) => x > -190);
    if (v.length) top = Math.max(...v);
  }
  const yMax = Math.ceil((top + 5) / 10) * 10;
  const yMin = yMax - 70;
  const X = (f: number) => padL + (f / maxHz) * pw;
  const Y = (d: number) => padT + (1 - (Math.max(yMin, Math.min(yMax, d)) - yMin) / (yMax - yMin)) * ph;

  // grid
  g.strokeStyle = COLORS.grid;
  g.lineWidth = 1;
  g.fillStyle = COLORS.axis;
  g.font = `${10 * fs}px system-ui, sans-serif`;
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  for (let d = yMin; d <= yMax; d += 10) {
    g.beginPath();
    g.moveTo(padL, Y(d));
    g.lineTo(W - padR, Y(d));
    g.stroke();
    if ((d - yMin) % 20 === 0) g.fillText(`${d}`, padL - 4 * fs, Y(d));
  }
  const step = niceStep(maxHz / 6);
  g.textAlign = 'center';
  g.textBaseline = 'top';
  for (let f = 0; f <= maxHz + 1e-9; f += step) {
    const lastTick = f + step > maxHz + 1e-9;
    g.beginPath();
    g.moveTo(X(f), padT);
    g.lineTo(X(f), padT + ph);
    g.stroke();
    if (!lastTick || X(f) < W - padR - 40 * fs) g.fillText(f >= 1000 ? `${(f / 1000).toFixed(f % 1000 ? 1 : 0)}k` : `${Math.round(f)}`, X(f), padT + ph + 4 * fs);
  }
  g.textAlign = 'right';
  g.fillText('Hz', W - padR, padT + ph + 4 * fs);
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillText('dB', 2 * fs, 4 * fs);
  if (opts.title) {
    g.textAlign = 'right';
    g.fillText(opts.title, W - padR, 4 * fs);
  }

  const line = (d: PlotData, color: string, width: number) => {
    const v = valuesIn(d);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    for (let i = 0; i < v.length; i++) {
      const f = ((i + 0.5) / d.db.length) * d.maxHz;
      const x = X(f);
      const y = Y(v[i]);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  };
  if (opts.baseline) line(opts.baseline, COLORS.base, 1 * fs);
  if (data) line(data, COLORS.line, 1.5 * fs);

  // labels
  const used: number[] = [];
  g.font = `bold ${10 * fs}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'bottom';
  for (const l of opts.labels ?? []) {
    const x = X(l.freq);
    if (x < padL || x > W - padR) continue;
    if (used.some((u) => Math.abs(u - x) < 18 * fs)) continue;
    used.push(x);
    const color = l.kind === 'order' ? COLORS.order : l.kind === 'bp' ? COLORS.bp : COLORS.mains;
    g.strokeStyle = color;
    g.setLineDash(l.kind === 'mains' ? [2, 3] : [3, 3]);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, padT + 12 * fs);
    g.lineTo(x, padT + ph);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = color;
    g.fillText(l.text, x, padT + 11 * fs);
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
}

/** Simple time-series chart for machine history. */
export function drawHistory(c: HTMLCanvasElement, series: { name: string; color: string; points: SeriesPoint[]; unit: string }[]): void {
  const g = setupCanvas(c);
  const W = c.clientWidth || c.width;
  const H = c.clientHeight || c.height;
  g.fillStyle = COLORS.bg;
  g.fillRect(0, 0, W, H);
  const rows = series.length;
  const rowH = H / rows;
  series.forEach((s, idx) => {
    const y0 = idx * rowH;
    const pad = { l: 44, r: 10, t: 18, b: 16 };
    const pts = s.points.filter((p) => Number.isFinite(p.value));
    g.fillStyle = s.color;
    g.font = 'bold 11px system-ui, sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(`${s.name}`, 6, y0 + 3);
    if (pts.length === 0) {
      g.fillStyle = COLORS.axis;
      g.fillText('no data yet', pad.l, y0 + rowH / 2);
      return;
    }
    const tMin = Math.min(...pts.map((p) => p.at));
    const tMax = Math.max(...pts.map((p) => p.at));
    let vMin = Math.min(...pts.map((p) => p.value));
    let vMax = Math.max(...pts.map((p) => p.value));
    if (vMax - vMin < 1e-6) {
      vMin -= 1;
      vMax += 1;
    }
    const span = vMax - vMin;
    vMin -= span * 0.15;
    vMax += span * 0.15;
    const X = (t: number) => pad.l + (tMax > tMin ? (t - tMin) / (tMax - tMin) : 0.5) * (W - pad.l - pad.r);
    const Y = (v: number) => y0 + pad.t + (1 - (v - vMin) / (vMax - vMin)) * (rowH - pad.t - pad.b);
    g.strokeStyle = COLORS.grid;
    g.strokeRect(pad.l, y0 + pad.t, W - pad.l - pad.r, rowH - pad.t - pad.b);
    g.fillStyle = COLORS.axis;
    g.font = '10px system-ui, sans-serif';
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    g.fillText(fmt(vMax - span * 0.15), pad.l - 4, Y(vMax - span * 0.15));
    g.fillText(fmt(vMin + span * 0.15), pad.l - 4, Y(vMin + span * 0.15));
    g.textAlign = 'left';
    g.fillText(s.unit, 6, y0 + rowH - 10);
    const base = pts.find((p) => p.baseline);
    if (base) {
      g.strokeStyle = COLORS.base;
      g.setLineDash([4, 4]);
      g.beginPath();
      g.moveTo(pad.l, Y(base.value));
      g.lineTo(W - pad.r, Y(base.value));
      g.stroke();
      g.setLineDash([]);
    }
    g.strokeStyle = s.color;
    g.lineWidth = 1.5;
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(X(p.at), Y(p.value)) : g.moveTo(X(p.at), Y(p.value))));
    g.stroke();
    for (const p of pts) {
      g.fillStyle = p.baseline ? COLORS.base : s.color;
      g.beginPath();
      g.arc(X(p.at), Y(p.value), p.baseline ? 4 : 3, 0, Math.PI * 2);
      g.fill();
    }
  });
}

function fmt(v: number): string {
  return Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1);
}
