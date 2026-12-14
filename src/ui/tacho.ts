// Half-dial tachometer: engraved scale matched to the machine's speed range, a listening sweep
// driven by real capture progress, and a needle that settles once on the measured RPM.
import type { MachineType } from '../dsp/machines';

const NS = 'http://www.w3.org/2000/svg';
const CX = 160;
const CY = 170;
const R = 140;
const INTERVALS = 30; // minor intervals; a major every 5

/** Default full-scale RPM per machine type (6 major divisions). */
const FULL_SCALE: Record<MachineType, number> = { fan: 3000, motor: 6000, grinder: 30000, other: 12000 };

function niceMax(rpm: number): number {
  for (const step of [100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000]) if (step * 6 >= rpm) return step * 6;
  return 60000;
}

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

const pt = (frac: number, r: number) => {
  const a = Math.PI + frac * Math.PI;
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)];
};

export class Tacho {
  readonly el: SVGSVGElement;
  private ticks: SVGLineElement[] = [];
  private scaleG: SVGGElement;
  private needle: SVGGElement;
  private statusEl: SVGTextElement;
  private unitEl: SVGTextElement;
  private syncG: SVGGElement;
  private max = 3000;
  private base = 3000;

  constructor(type: MachineType) {
    this.el = el('svg', { viewBox: '0 0 320 196', class: 'tacho idle', 'aria-hidden': 'true' });
    this.el.append(el('path', { class: 'arc', d: `M ${CX - R - 1} ${CY} A ${R + 1} ${R + 1} 0 0 1 ${CX + R + 1} ${CY}` }));
    this.scaleG = el('g', {});
    this.syncG = el('g', {});
    this.unitEl = el('text', { class: 'scale-unit', x: CX, y: 118, 'text-anchor': 'middle' });
    this.statusEl = el('text', { class: 'status-text', x: CX, y: 146, 'text-anchor': 'middle' });
    this.needle = el('g', { class: 'needle' });
    this.needle.append(el('line', { x1: CX, y1: CY + 14, x2: CX, y2: CY - R + 18 }));
    this.el.append(this.scaleG, this.syncG, this.unitEl, this.statusEl, this.needle, el('circle', { class: 'hub', cx: CX, cy: CY, r: 9 }), el('circle', { class: 'hub-inner', cx: CX, cy: CY, r: 3 }));
    this.base = FULL_SCALE[type];
    this.setScale(this.base);
    this.point(0, false);
  }

  private setScale(max: number) {
    this.max = max;
    while (this.scaleG.firstChild) this.scaleG.firstChild.remove();
    this.ticks = [];
    const big = max >= 10000;
    for (let i = 0; i <= INTERVALS; i++) {
      const major = i % 5 === 0;
      const f = i / INTERVALS;
      const [x1, y1] = pt(f, major ? R - 20 : R - 11);
      const [x2, y2] = pt(f, R);
      const t = el('line', { class: `tick${major ? ' major' : ''}`, x1, y1, x2, y2 });
      this.ticks.push(t);
      this.scaleG.append(t);
      if (major) {
        const [lx, ly] = pt(f, R - 36);
        const v = (max * i) / INTERVALS;
        const lab = el('text', { class: 'scale-label', x: lx, y: ly + 4, 'text-anchor': 'middle' });
        lab.textContent = big ? String(v / 1000) : String(v);
        this.scaleG.append(lab);
      }
    }
    this.unitEl.textContent = big ? '×1000 RPM' : 'RPM';
  }

  /** Light the scale tick by tick with the real capture progress (0–1). */
  listen(frac: number): void {
    this.el.classList.add('idle');
    this.el.classList.remove('weak');
    const n = Math.round(frac * INTERVALS);
    this.ticks.forEach((t, i) => {
      t.classList.toggle('lit', i <= n);
      t.classList.toggle('head', i === n && frac < 1);
    });
  }

  status(text: string): void {
    this.statusEl.textContent = text;
  }

  reset(type?: MachineType): void {
    if (type) this.base = FULL_SCALE[type];
    if (this.max !== this.base) this.setScale(this.base);
    this.ticks.forEach((t) => t.classList.remove('lit', 'head'));
    this.el.classList.add('idle');
    this.el.classList.remove('weak');
    this.syncMark(null);
    this.point(0, false);
  }

  /** Settle the needle once on the measured RPM (null = nothing found). */
  settle(rpm: number | null, opts: { weak?: boolean; animate?: boolean; sync?: number | null } = {}): void {
    const want = rpm != null && rpm > this.base * 0.98 ? niceMax(rpm * 1.08) : this.base;
    if (want !== this.max) this.setScale(want);
    this.ticks.forEach((t) => t.classList.remove('lit', 'head'));
    this.el.classList.toggle('idle', rpm == null);
    this.el.classList.toggle('weak', !!opts.weak);
    this.syncMark(opts.sync ?? null);
    this.status('');
    if (rpm == null) {
      this.point(0, false);
      return;
    }
    if (opts.animate) this.point(0, false);
    // force a frame so the transition runs from rest
    void this.el.getBoundingClientRect();
    requestAnimationFrame(() => this.point(Math.min(1, rpm / this.max), !!opts.animate));
  }

  private point(frac: number, animate: boolean) {
    this.needle.style.transition = animate ? '' : 'none';
    this.needle.style.transform = `rotate(${-90 + frac * 180}deg)`;
  }

  private syncMark(sync: number | null) {
    while (this.syncG.firstChild) this.syncG.firstChild.remove();
    if (sync == null || sync > this.max) return;
    const f = sync / this.max;
    const [x, y] = pt(f, R + 4);
    const [x2, y2] = pt(f - 0.018, R + 13);
    const [x3, y3] = pt(f + 0.018, R + 13);
    this.syncG.append(el('path', { class: 'sync', d: `M ${x} ${y} L ${x2} ${y2} L ${x3} ${y3} Z` }));
    const [lx, ly] = pt(f, R + 24);
    const t = el('text', { class: 'sync-label', x: lx, y: ly, 'text-anchor': 'middle' });
    t.textContent = 'SYNC';
    this.syncG.append(t);
  }
}
