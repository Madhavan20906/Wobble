import type { Machine, Reading } from '../store/db';
import { t, type Lang } from '../i18n';
import { drawSpectrumOn, type PlotLabel } from './plot';

function wrapText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number): number {
  const words = text.split(/\s+/);
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) {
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
}

/** Render a shareable 1080×1350 report card (machine, RPM, verdict, spectrum). */
export async function renderReport(r: ReportInput): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0b1014';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#4fd1c5';
  g.fillRect(0, 0, W, 10);

  g.textBaseline = 'top';
  g.textAlign = 'left';
  g.fillStyle = '#4fd1c5';
  g.font = 'bold 44px system-ui, sans-serif';
  g.fillText('Wobble', 60, 50);
  g.fillStyle = '#a0aec0';
  g.font = '28px system-ui, sans-serif';
  g.fillText('machine check report', 230, 62);
  g.textAlign = 'right';
  g.fillText(new Date(r.reading.at).toLocaleString(), W - 60, 62);
  g.textAlign = 'left';

  g.fillStyle = '#ffffff';
  g.font = 'bold 52px system-ui, sans-serif';
  const typeLabel = r.machine.type + (r.machine.blades ? `, ${r.machine.blades} blades` : '');
  g.fillText(r.machine.name, 60, 130);
  g.fillStyle = '#a0aec0';
  g.font = '30px system-ui, sans-serif';
  g.fillText(typeLabel, 60, 195);

  // RPM
  g.fillStyle = '#ffffff';
  g.font = 'bold 140px system-ui, sans-serif';
  const rpmText = r.reading.rpm ? Math.round(r.reading.rpm).toString() : '—';
  g.fillText(rpmText, 60, 250);
  const rw = g.measureText(rpmText).width;
  g.font = 'bold 44px system-ui, sans-serif';
  g.fillStyle = '#a0aec0';
  g.fillText('RPM', 80 + rw, 330);
  if (r.reading.confirmedBy2) {
    g.fillStyle = '#48bb78';
    g.font = 'bold 30px system-ui, sans-serif';
    g.fillText('✓ ' + t('ui.twoSensors', {}, r.lang), 60, 410);
  }

  // Verdict
  const vk = r.reading.verdict;
  const good = vk === 'healthy';
  const neutral = vk === 'no-baseline' || vk === 'no-signal';
  g.fillStyle = good ? '#1c4532' : neutral ? '#2a3440' : '#5f2120';
  g.fillRect(40, 470, W - 80, 300);
  g.fillStyle = good ? '#9ae6b4' : neutral ? '#e2e8f0' : '#feb2b2';
  g.font = 'bold 50px system-ui, sans-serif';
  let y = wrapText(g, t(`v.${vk}.title`, r.vars, r.lang), 70, 500, W - 140, 60);
  g.fillStyle = '#e2e8f0';
  g.font = '30px system-ui, sans-serif';
  y = wrapText(g, t(`v.${vk}.body`, r.vars, r.lang), 70, y + 10, W - 140, 40);
  if (r.lang !== 'en') {
    g.fillStyle = '#a0aec0';
    g.font = '24px system-ui, sans-serif';
    wrapText(g, t(`v.${vk}.title`, r.vars, 'en'), 70, Math.min(y + 4, 730), W - 140, 30);
  }

  // Numbers
  g.fillStyle = '#a0aec0';
  g.font = '26px system-ui, sans-serif';
  const nums: string[] = [];
  if (r.reading.d1 != null && Number.isFinite(r.reading.d1)) nums.push(`1× ${r.reading.d1 >= 0 ? '+' : ''}${r.reading.d1.toFixed(1)} dB ${t('ui.vsBaseline', {}, 'en')}`);
  if (r.baseline) nums.push(`baseline ${new Date(r.baseline.at).toLocaleDateString()}${r.baseline.rpm ? `, ${Math.round(r.baseline.rpm)} RPM` : ''}`);
  if (r.reading.accRpm) nums.push(`contact sensor ${Math.round(r.reading.accRpm)} RPM`);
  g.fillText(nums.join('  ·  '), 60, 790);

  // Spectrum
  g.save();
  g.translate(40, 840);
  drawSpectrumOn(g, W - 80, 420, r.reading.spectrum, {
    maxHz: r.plotMaxHz,
    labels: r.labels,
    baseline: r.baseline?.spectrum ?? null,
    title: r.baseline ? 'teal: now   orange: baseline' : 'spectrum',
    fontScale: 2,
  });
  g.restore();

  g.fillStyle = '#718096';
  g.font = '24px system-ui, sans-serif';
  g.fillText(`Measured with Wobble (${r.reading.mode} mode, build ${r.reading.build}) · phone microphone${r.reading.accRpm ? ' + accelerometer' : ''}`, 60, 1290);

  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'));
}

export async function shareOrDownload(blob: Blob, filename: string, text: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'Wobble report', text });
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
