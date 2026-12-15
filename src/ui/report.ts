// The shared report is a service job card: nameplate, speed, inspection tag, spectrum plate with
// the order ruler, an honest "phone, not a certified instrument" line and a signature line.
// Always printed on light paper, whatever the screen theme.
import type { Machine, Reading } from '../store/db';
import { t, type Lang } from '../i18n';
import { drawSpectrumOn, PAPER, type Highlight, type PlotLabel } from './plot';
import { drawMark, markKind } from './glyphs';

const DISPLAY = "'Big Shoulders Display', 'Shoulders Fallback', 'Arial Narrow', sans-serif";
const SANS = "'IBM Plex Sans', 'Wobble Script', system-ui, sans-serif";
const MONO = "'IBM Plex Mono', 'Wobble Script', ui-monospace, monospace";
const STAMP: Record<string, string> = {
  healthy: 'HEALTHY',
  imbalance: 'IMBALANCE',
  looseness: 'LOOSE',
  misalignment: 'MISALIGNED',
  bearing: 'BEARING: CHECK',
  'no-baseline': 'NO BASELINE',
  'no-signal': 'NO SIGNAL',
};
const TYPE: Record<string, string> = { fan: 'FAN', motor: 'MOTOR', grinder: 'MIXER GRINDER', other: 'MACHINE' };

function wrapText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number, maxLines = 99): number {
  const words = text.split(/\s+/);
  let line = '';
  let n = 0;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) {
      if (++n >= maxLines) {
        g.fillText(`${line}…`, x, y);
        return y + lh;
      }
      g.fillText(line, x, y);
      y += lh;
      line = w;
    } else line = test;
  }
  if (line) g.fillText(line, x, y);
  return y + lh;
}

export interface ReportInput {
  machine: Machine;
  reading: Reading;
  baseline: Reading | null;
  labels: PlotLabel[];
  plotMaxHz: number;
  lang: Lang;
  vars: Record<string, string | number>;
  highlights?: Highlight[];
  synthetic?: boolean;
}

const day = (t0: number) => new Date(t0).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const stamp = (t0: number) => new Date(t0).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

async function fontsReady(): Promise<void> {
  if (!document.fonts) return;
  await Promise.all(
    ['800 60px "Big Shoulders Display"', '700 60px "Big Shoulders Display"', '400 20px "IBM Plex Sans"', '600 20px "IBM Plex Sans"', '400 20px "IBM Plex Mono"', '600 20px "IBM Plex Mono"'].map((f) => document.fonts.load(f).catch(() => [])),
  );
  await document.fonts.ready;
}

/** Render a 1080×1350 job card PNG. */
export async function renderReport(r: ReportInput): Promise<Blob> {
  await fontsReady();
  const W = 1080;
  const H = 1350;
  const M = 56;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const P = PAPER;
  g.fillStyle = P.bg;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = P.ink;
  g.lineWidth = 3;
  g.strokeRect(24, 24, W - 48, H - 48);

  // header
  g.textBaseline = 'alphabetic';
  g.fillStyle = P.ink;
  g.fillRect(M, 58, 52, 52);
  g.strokeStyle = P.bg;
  g.lineWidth = 4;
  g.beginPath();
  g.arc(M + 26, 96, 17, Math.PI, 0);
  g.stroke();
  g.strokeStyle = P.hl;
  g.lineWidth = 4.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(M + 26, 96);
  g.lineTo(M + 36, 84);
  g.stroke();
  g.lineCap = 'butt';
  g.fillStyle = P.ink;
  g.font = `800 60px ${DISPLAY}`;
  g.fillText('WOBBLE', M + 68, 108);
  g.textAlign = 'right';
  g.font = `600 22px ${MONO}`;
  g.fillText('SERVICE JOB CARD', W - M, 80);
  g.font = `400 20px ${MONO}`;
  g.fillStyle = P.ink2;
  g.fillText(`No. ${r.reading.id.slice(-5).toUpperCase()}  ·  ${stamp(r.reading.at)}`, W - M, 110);
  g.textAlign = 'left';
  g.fillStyle = P.ink;
  g.fillRect(M, 132, W - 2 * M, 3);

  // nameplate
  const npY = 158;
  const npH = 116;
  g.fillStyle = P.ink;
  roundRect(g, M, npY, W - 2 * M, npH, 8);
  g.fill();
  for (const x of [M + 22, W - M - 22]) {
    g.strokeStyle = P.bg;
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(x, npY + npH / 2, 8, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(x - 5, npY + npH / 2 + 5);
    g.lineTo(x + 5, npY + npH / 2 - 5);
    g.stroke();
  }
  g.fillStyle = P.bg;
  g.font = `800 56px ${DISPLAY}`;
  fitText(g, r.machine.name.toUpperCase(), M + 50, npY + 62, W - 2 * M - 100);
  g.font = `400 21px ${MONO}`;
  const spec = [r.machine.type === 'fan' && r.machine.fanKind ? `${r.machine.fanKind.toUpperCase()} FAN` : TYPE[r.machine.type] ?? r.machine.type.toUpperCase(), r.machine.blades ? `${r.machine.blades} BLADES` : null, r.baseline ? `BASELINE ${day(r.baseline.at).toUpperCase()}` : 'NO BASELINE'].filter(Boolean).join('  ·  ');
  g.fillText(spec, M + 50, npY + 96);

  // speed
  const sy = 330;
  g.fillStyle = P.ink2;
  g.font = `600 20px ${MONO}`;
  g.fillText('MEASURED SPEED', M, sy);
  g.fillStyle = r.reading.quality === 'good' ? P.ink : P.ink2;
  g.font = `800 188px ${DISPLAY}`;
  const rpmText = r.reading.rpm ? Math.round(r.reading.rpm).toString() : '—';
  g.fillText(rpmText, M - 4, sy + 176);
  const rw = g.measureText(rpmText).width;
  g.fillStyle = P.ink;
  g.font = `600 30px ${MONO}`;
  g.fillText('RPM', M + rw + 10, sy + 176);
  g.font = `400 20px ${MONO}`;
  g.fillStyle = P.ink2;
  const q: string[] = [];
  q.push(r.reading.quality === 'good' ? 'clear signal' : r.reading.quality === 'weak' ? 'weak signal' : 'no clear rotation');
  if (r.reading.confirmedBy2) q.push('confirmed by 2 sensors');
  if (r.reading.accRpm) q.push(`contact ${Math.round(r.reading.accRpm)} RPM`);
  wrapText(g, q.join(' · '), M, sy + 222, 440, 28);
  if (r.reading.d1 != null && Number.isFinite(r.reading.d1) && r.baseline) {
    g.fillStyle = P.ink;
    g.font = `600 22px ${MONO}`;
    g.fillText(`1× ${r.reading.d1 >= 0 ? '+' : ''}${r.reading.d1.toFixed(1)} dB vs baseline`, M, sy + 290);
  }

  // inspection tag
  drawTag(g, r, 552, 300, W - M - 552, 384);

  // spectrum plate
  const py = 724;
  g.fillStyle = P.ink2;
  g.font = `600 20px ${MONO}`;
  g.fillText('SPECTRUM', M, py);
  legend(g, W - M, py, !!r.baseline, !!r.highlights?.length);
  g.save();
  g.translate(M, py + 14);
  drawSpectrumOn(g, W - 2 * M, 420, r.reading.spectrum, {
    maxHz: r.plotMaxHz,
    labels: r.labels,
    baseline: r.baseline?.spectrum ?? null,
    highlights: r.highlights ?? [],
    rulerHint: 'no rotation found',
    fontScale: 1.9,
    pal: P,
  });
  g.restore();

  // footer: honesty + signature
  const fy = 1196;
  g.fillStyle = P.ink;
  g.fillRect(M, fy - 18, W - 2 * M, 2);
  g.font = `600 21px ${MONO}`;
  g.fillText('Measured with a phone microphone, not a certified instrument.', M, fy + 10);
  g.fillStyle = P.ink2;
  g.font = `400 18px ${MONO}`;
  g.fillText(`${r.reading.mode} mode · build ${r.reading.build} · Wobble ${typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : ''}`, M, fy + 40);
  g.fillStyle = P.ink;
  g.font = `400 20px ${MONO}`;
  g.fillText('MECHANIC', M, fy + 104);
  g.fillText('DATE', 700, fy + 104);
  g.fillRect(M + 120, fy + 104, 500, 2);
  g.fillRect(770, fy + 104, W - M - 770, 2);

  if (r.synthetic) {
    g.save();
    g.translate(W - 250, 214);
    g.rotate(-0.12);
    g.fillStyle = P.hl;
    g.fillRect(-150, -34, 300, 68);
    g.strokeStyle = P.ink;
    g.lineWidth = 4;
    g.strokeRect(-150, -34, 300, 68);
    g.fillStyle = P.ink;
    g.textAlign = 'center';
    g.font = `800 40px ${DISPLAY}`;
    g.fillText('SYNTHETIC DEMO', 0, 14);
    g.restore();
    g.textAlign = 'left';
  }

  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'));
}

function drawTag(g: CanvasRenderingContext2D, r: ReportInput, x: number, y: number, w: number, hgt: number) {
  const P = PAPER;
  const vk = r.reading.verdict;
  const kind = markKind(vk);
  g.save();
  g.translate(x, y);
  g.rotate((-1.5 * Math.PI) / 180);
  const cut = 26;
  g.fillStyle = '#E9D9B4';
  g.beginPath();
  g.moveTo(cut, 0);
  g.lineTo(w - cut, 0);
  g.lineTo(w, cut);
  g.lineTo(w, hgt);
  g.lineTo(0, hgt);
  g.lineTo(0, cut);
  g.closePath();
  g.fill();
  g.strokeStyle = '#B9A77E';
  g.lineWidth = 1.5;
  g.stroke();
  // eyelet + string
  g.fillStyle = P.bg;
  g.beginPath();
  g.arc(40, 34, 12, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = P.ink2;
  g.lineWidth = 4;
  g.stroke();
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(40, 34);
  g.bezierCurveTo(10, 0, -10, -20, -30, -10);
  g.stroke();
  g.fillStyle = P.ink2;
  g.font = `600 17px ${MONO}`;
  g.fillText('INSPECTION', 66, 40);
  // stamp
  const col = kind === 'ok' ? P.ok : kind === 'fault' ? '#A8370A' : P.ink2;
  g.save();
  g.translate(28, 74);
  g.rotate(-0.035);
  g.font = `800 52px ${DISPLAY}`;
  const word = STAMP[vk] ?? vk;
  const sw = g.measureText(word).width + 90;
  g.strokeStyle = col;
  g.lineWidth = 4.5;
  if (kind === 'none') g.setLineDash([10, 6]);
  g.strokeRect(0, 0, Math.min(sw, w - 50), 72);
  g.setLineDash([]);
  drawMark(g, kind, 38, 36, 18, col, '#E9D9B4');
  g.fillStyle = col;
  g.fillText(word, 70, 56);
  g.restore();
  // words
  g.fillStyle = P.ink;
  g.font = `600 28px ${SANS}`;
  let ty = wrapText(g, t(`v.${vk}.title`, r.vars, r.lang), 28, 196, w - 56, 34, 2);
  g.font = `400 20px ${SANS}`;
  g.fillStyle = P.ink;
  ty = wrapText(g, t(`v.${vk}.body`, r.vars, r.lang), 28, ty + 4, w - 56, 27, r.lang === 'en' ? 4 : 3);
  if (r.lang !== 'en') {
    g.fillStyle = P.ink2;
    g.font = `400 18px ${SANS}`;
    wrapText(g, t(`v.${vk}.title`, r.vars, 'en'), 28, Math.min(ty + 2, hgt - 54), w - 56, 22, 1);
  }
  g.strokeStyle = P.ink2;
  g.setLineDash([6, 5]);
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(28, hgt - 40);
  g.lineTo(w - 28, hgt - 40);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = P.ink2;
  g.font = `400 17px ${MONO}`;
  g.fillText(r.baseline ? `vs baseline of ${day(r.baseline.at)}` : 'no baseline yet', 28, hgt - 14);
  g.restore();
}

function legend(g: CanvasRenderingContext2D, right: number, y: number, base: boolean, rise: boolean) {
  const P = PAPER;
  g.font = `400 18px ${MONO}`;
  g.textAlign = 'left';
  const items: [string, (x: number) => void][] = [['now', (x) => line(x, [])]];
  if (base) items.push(['baseline', (x) => line(x, [7, 5])]);
  if (rise) items.push(['rise', (x) => { g.fillStyle = P.hlBand; g.fillRect(x + 8, y - 16, 16, 18); }]);
  function line(x: number, dash: number[]) {
    g.strokeStyle = dash.length ? P.ink2 : P.ink;
    g.lineWidth = dash.length ? 2 : 3;
    g.setLineDash(dash);
    g.beginPath();
    g.moveTo(x, y - 7);
    g.lineTo(x + 32, y - 7);
    g.stroke();
    g.setLineDash([]);
  }
  let x = right;
  for (let i = items.length - 1; i >= 0; i--) {
    const [label, draw] = items[i];
    const tw = g.measureText(label).width;
    x -= tw;
    g.fillStyle = P.ink2;
    g.fillText(label, x, y);
    x -= 42;
    draw(x);
    x -= 24;
  }
}

function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number) {
  let s = text;
  while (g.measureText(s).width > maxW && s.length > 4) s = s.slice(0, -2);
  g.fillText(s === text ? s : `${s}…`, x, y);
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, hh: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + hh, r);
  g.arcTo(x + w, y + hh, x, y + hh, r);
  g.arcTo(x, y + hh, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** A4 print of the job card (see @media print in styles.css). */
export function printJobCard(blob: Blob): void {
  document.getElementById('print-card')?.remove();
  const url = URL.createObjectURL(blob);
  const wrap = document.createElement('div');
  wrap.id = 'print-card';
  const img = document.createElement('img');
  img.alt = 'Wobble service job card';
  img.src = url;
  wrap.append(img);
  document.body.append(wrap);
  img.onload = () => {
    window.addEventListener('afterprint', () => {
      wrap.remove();
      URL.revokeObjectURL(url);
    }, { once: true });
    window.print();
  };
}

export async function shareOrDownload(blob: Blob, filename: string, text: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'Wobble job card', text });
      return 'shared';
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'shared';
    }
  }
  download(blob, filename);
  return 'downloaded';
}

export function download(blob: Blob, filename: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
