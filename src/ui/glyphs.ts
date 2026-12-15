// Drawn SVG glyphs: one stroke weight (1.75 on a 24 grid), currentColor, no icon pack.
// Verdict marks carry shape as well as colour: healthy = disc + tick, fault = triangle + "!",
// no baseline / no signal = hollow hexagon.
import type { VerdictKey } from '../dsp/verdict';

const NS = 'http://www.w3.org/2000/svg';

const PATHS = {
  // tabs
  check: '<path d="M3.5 17a8.5 8.5 0 0 1 17 0"/><path d="M5.6 11.2l1.3 1M12 8.5v1.6M18.4 11.2l-1.3 1"/><path d="M12 17l4.2-5.2"/><circle cx="12" cy="17" r="1.4" fill="currentColor"/>',
  machines: '<rect x="2.5" y="6" width="19" height="12" rx="1"/><circle cx="5.5" cy="12" r=".9" fill="currentColor"/><circle cx="18.5" cy="12" r=".9" fill="currentColor"/><path d="M8.5 10h7M8.5 14h4.5"/>',
  log: '<path d="M5 3.5h12.5a1 1 0 0 1 1 1V20.5H6a1 1 0 0 1-1-1z"/><path d="M5 17h13.5M8.5 7.5h6.5M8.5 11h6.5"/>',
  lens: '<circle cx="10" cy="10" r="6.2"/><path d="M14.6 14.6L20.5 20.5"/><path d="M7.2 10q1.4-2.6 2.8 0t2.8 0"/>',
  settings: '<path d="M4 7h16M4 12h16M4 17h16"/><rect x="7" y="5.2" width="3" height="3.6" fill="currentColor"/><rect x="14" y="10.2" width="3" height="3.6" fill="currentColor"/><rect x="9.5" y="15.2" width="3" height="3.6" fill="currentColor"/>',
  // actions
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  contact: '<rect x="7" y="2.5" width="10" height="14" rx="1.5"/><path d="M2.5 20.5h19M5 18.5l-1 2M19 18.5l1 2"/><path d="M10.5 5h3"/>',
  share: '<path d="M12 3.5v11M7.8 7.7L12 3.5l4.2 4.2"/><path d="M5 11.5v8h14v-8"/>',
  delete: '<path d="M4 6.5h16M9.5 6.5V4h5v2.5M6.5 6.5l1 13.5h9l1-13.5M10 10v6.5M14 10v6.5"/>',
  chart: '<path d="M3.5 3.5v17h17"/><path d="M6.5 15l3.5-4 3 2.5 5-6.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M19 12H5.5M11 6l-6 6 6 6"/>',
  download: '<path d="M12 3.5v11.5M7.8 10.8L12 15l4.2-4.2M5 19.5h14"/>',
  print: '<path d="M7 9V3.5h10V9"/><rect x="3.5" y="9" width="17" height="8" rx="1"/><path d="M7 14.5h10v6H7z"/>',
  tick: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  file: '<path d="M6 2.5h8l4 4v15H6z"/><path d="M14 2.5v4h4"/><path d="M9 14.5q1.5-3 3 0t3 0"/>',
  offline: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 16a5 5 0 0 1 6.4 0"/><circle cx="12" cy="19.5" r="1" fill="currentColor"/><path d="M3.5 3.5l17 17"/>',
  arrow: '<path d="M3 12h17M14.5 6.5L20 12l-5.5 5.5"/>',
  camera: '<path d="M3 7.5h4l1.5-2.5h7L17 7.5h4v12H3z"/><circle cx="12" cy="13" r="3.8"/>',
} as const;

export type GlyphName = keyof typeof PATHS;

export function glyph(name: GlyphName, size = 24, label?: string): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', String(size));
  s.setAttribute('height', String(size));
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.75');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  if (label) {
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', label);
  } else s.setAttribute('aria-hidden', 'true');
  s.innerHTML = PATHS[name];
  return s;
}

export type MarkKind = 'ok' | 'fault' | 'none';

export function markKind(v: VerdictKey): MarkKind {
  return v === 'healthy' ? 'ok' : v === 'no-baseline' || v === 'no-signal' || v === 'speed-changed' ? 'none' : 'fault';
}

const MARKS: Record<MarkKind, string> = {
  ok: '<circle cx="12" cy="12" r="10.5" fill="currentColor"/><path class="on-mark" d="M7 12.3l3.3 3.3L17.2 8.7" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  fault: '<path d="M12 1.8L23 21.5H1z" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/><path class="on-mark" d="M12 8.5v6.2" stroke-width="2.6" stroke-linecap="round"/><circle class="on-mark-fill" cx="12" cy="18.1" r="1.45"/>',
  none: '<path d="M12 1.8l8.8 5.1v10.2L12 22.2l-8.8-5.1V6.9z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};
const MARK_LABEL: Record<MarkKind, string> = { ok: 'healthy', fault: 'fault', none: 'no comparison' };

/** Verdict mark: shape + colour + (screen-reader) text. */
export function mark(kind: MarkKind, size = 22, label = MARK_LABEL[kind]): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', String(size));
  s.setAttribute('height', String(size));
  s.setAttribute('class', `mark mark-${kind}`);
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', label);
  s.innerHTML = MARKS[kind];
  return s;
}

/** Canvas versions of the marks, for plots and the report. */
export function drawMark(g: CanvasRenderingContext2D, kind: MarkKind, x: number, y: number, r: number, color: string, onColor: string): void {
  g.save();
  g.translate(x, y);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (kind === 'ok') {
    g.fillStyle = color;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = onColor;
    g.lineWidth = r * 0.24;
    g.beginPath();
    g.moveTo(-r * 0.47, r * 0.03);
    g.lineTo(-r * 0.15, r * 0.34);
    g.lineTo(r * 0.5, -r * 0.31);
    g.stroke();
  } else if (kind === 'fault') {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, -r * 1.05);
    g.lineTo(r * 1.05, r * 0.85);
    g.lineTo(-r * 1.05, r * 0.85);
    g.closePath();
    g.fill();
    g.strokeStyle = onColor;
    g.lineWidth = r * 0.24;
    g.beginPath();
    g.moveTo(0, -r * 0.35);
    g.lineTo(0, r * 0.22);
    g.stroke();
    g.fillStyle = onColor;
    g.beginPath();
    g.arc(0, r * 0.55, r * 0.13, 0, Math.PI * 2);
    g.fill();
  } else {
    g.strokeStyle = color;
    g.lineWidth = Math.max(1.5, r * 0.18);
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 3;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    }
    g.closePath();
    g.stroke();
    g.beginPath();
    g.moveTo(-r * 0.4, 0);
    g.lineTo(r * 0.4, 0);
    g.stroke();
  }
  g.restore();
}

/** Brand mark: a half-dial with a needle. */
export function brandMark(size = 28): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 32 32');
  s.setAttribute('width', String(size));
  s.setAttribute('height', String(size));
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML =
    '<rect x="1" y="1" width="30" height="30" rx="3" fill="currentColor"/><path d="M6 22a10 10 0 0 1 20 0" fill="none" stroke="var(--bg)" stroke-width="2.2"/><path d="M8.3 15.2l1.5 1.1M16 12v1.9M23.7 15.2l-1.5 1.1" stroke="var(--bg)" stroke-width="2" stroke-linecap="round"/><path d="M16 22l5-6.4" stroke="#F5C518" stroke-width="2.6" stroke-linecap="round"/><circle cx="16" cy="22" r="2" fill="#F5C518"/>';
  return s;
}
