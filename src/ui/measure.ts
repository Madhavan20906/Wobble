import { state, currentMachine, createMachine, refreshMachines, updateSettings, baselineFor, emitChange, type LastCapture } from '../app';
import { analyze, compactSpectrum, plotMaxHz, type MachineInfo } from '../dsp/analyze';
import { quickSpectrum, type Spectrum } from '../dsp/spectrum';
import { diagnose, type Verdict, type VerdictKey } from '../dsp/verdict';
import { FAN_KINDS, FAN_KIND_LABEL, MACHINE_TYPES, type FanKind, type MachineType } from '../dsp/machines';
import { synthMachine } from '../dsp/synth';
import { ORDERS } from '../dsp/features';
import { decodeFile, encodeWav, micSupported, recordMic } from '../audio/capture';
import { motionSupported, requestMotionPermission, startMotion } from '../sensors/motion';
import { all, put, uid, get, type AudioSample, type Machine, type Reading } from '../store/db';
import { t, getLang } from '../i18n';
import { h, clear, appendAll, toast, fmtDb, fmtDate, announce, sheet, buzz, tween } from './dom';
import { drawSpectrum, labelsFor, type Highlight, type PlotData, type PlotLabel } from './plot';
import { renderReport, shareOrDownload, download, printJobCard } from './report';
import { prefillTestLog } from './testlog';
import { go } from './nav';
import { Tacho } from './tacho';
import { glyph, mark, markKind } from './glyphs';

let root: HTMLElement;
let canvas: HTMLCanvasElement;
let tacho: Tacho;
let readoutEl: HTMLElement;
let rpmValueEl: HTMLElement;
let qualityEl: HTMLElement;
let levelEl: HTMLElement;
let tagSlot: HTMLElement;
let actionsEl: HTMLElement;
let numbersEl: HTMLElement;
let noticeEl: HTMLElement;
let synthEl: HTMLElement;
let checkBtn: HTMLButtonElement;
let demoList: HTMLElement;
let demoDetails: HTMLDetailsElement;
let legendEl: HTMLElement;
let npSlot: HTMLElement;
let mode: 'mic' | 'contact' = 'mic';
let zoom: number | null = null; // null = auto
let abort: AbortController | null = null;
let numbersOpen = false;
let shown: { key: VerdictKey; machineId: string; baselineId: string | null; readingId: string } | null = null;
let lastPlot: {
  data: PlotData | null;
  source?: Spectrum | null;
  maxHz: number;
  baseline: PlotData | null;
  labels: PlotLabel[];
  highlights: Highlight[];
  ruler: number;
  hl: number;
  hint?: string;
} = { data: null, maxHz: 1000, baseline: null, labels: [], highlights: [], ruler: 1, hl: 1 };

export const STAMP: Record<VerdictKey, string> = {
  healthy: 'Healthy',
  imbalance: 'Imbalance',
  looseness: 'Loose',
  misalignment: 'Misaligned',
  bearing: 'Bearing: check',
  'no-baseline': 'No baseline',
  'no-signal': 'No signal',
  'speed-changed': 'Speed changed',
};

const TYPE_LABEL: Record<MachineType, string> = { fan: 'Fan', motor: 'Motor', grinder: 'Mixer grinder', other: 'Other' };

export function machineInfo(m: Machine | null): MachineInfo {
  return m ? { type: m.type, blades: m.blades, fanKind: m.fanKind } : { type: 'other' };
}

export function machineSpec(m: Machine): string {
  const kind = m.type === 'fan' && m.fanKind ? `${FAN_KIND_LABEL[m.fanKind].split(' /')[0]} fan` : TYPE_LABEL[m.type];
  return `${kind}${m.blades ? ` · ${m.blades} blades` : ''}`;
}

function redrawPlot() {
  if (!canvas?.isConnected) return;
  const maxHz = zoom ?? lastPlot.maxHz;
  const data = lastPlot.source ? compactSpectrum(lastPlot.source, maxHz, 1200) : lastPlot.data;
  drawSpectrum(canvas, data, {
    maxHz,
    labels: lastPlot.labels,
    baseline: lastPlot.baseline,
    highlights: lastPlot.highlights,
    ruler: lastPlot.ruler,
    hlProgress: lastPlot.hl,
    rulerHint: lastPlot.hint ?? 'the speed ruler appears when a rotation is found',
  });
}

/** Called on resize and theme change: repaint only, never rebuild the screen. */
export function repaintMeasure(): void {
  redrawPlot();
}

function legendItem(kind: 'now' | 'base' | 'rise', text: string) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('width', '22');
  s.setAttribute('height', '10');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML =
    kind === 'now'
      ? '<path d="M1 5h20" stroke="currentColor" stroke-width="2"/>'
      : kind === 'base'
        ? '<path d="M1 5h20" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3"/>'
        : '<rect x="6" y="0" width="10" height="10" fill="var(--hl-band)"/>';
  return h('li', {}, s, text);
}

function updateLegend() {
  clear(legendEl);
  legendEl.append(legendItem('now', lastPlot.data || lastPlot.source ? 'now' : 'live'));
  if (lastPlot.baseline) legendEl.append(legendItem('base', 'baseline'));
  if (lastPlot.highlights.length) legendEl.append(legendItem('rise', `rise ≥ ${state.settings.threshold} dB`));
}

export function renderMeasure(el: HTMLElement): void {
  root = el;
  clear(root);
  const m = currentMachine();
  canvas = h('canvas', { class: 'spectrum', role: 'img', 'aria-label': 'Spectrum plot. The same numbers are in the table under “Numbers behind the verdict”.' });
  tacho = new Tacho(m?.type ?? 'fan');
  rpmValueEl = h('span', { class: 'rpm-num' }, '----');
  qualityEl = h('div', { class: 'quality' }, t('ui.ready'));
  levelEl = h('div', { class: 'level', hidden: true },
    h('span', {}, t('ui.inputLevel')),
    h('span', { class: 'bar' }, h('span', { class: 'fill' })),
    h('span', { class: 'msg' }, ''),
  );
  readoutEl = h('section', { class: 'readout none', 'aria-label': 'Speed readout' }, tacho.el, h('div', { class: 'rpm' }, rpmValueEl, h('span', { class: 'rpm-unit' }, t('ui.rpm'))), qualityEl, levelEl);
  tagSlot = h('div', { class: 'tag-slot' });
  actionsEl = h('div', { class: 'actions-slot' });
  numbersEl = h('div', { class: 'numbers-slot' });
  noticeEl = h('div', { class: 'notice-slot' });
  npSlot = h('div', { class: 'np-slot' });
  synthEl = h('div', { class: 'synthetic', hidden: true });
  demoList = h('div', { class: 'demo-list' });
  legendEl = h('ul', { class: 'legend' });
  checkBtn = h('button', { class: 'big', onclick: () => void runCheck() }) as HTMLButtonElement;
  setCheckLabel();

  const modeRow = h(
    'div',
    { class: 'seg', role: 'radiogroup', 'aria-label': 'How to hold the phone' },
    h('button', { role: 'radio', 'aria-checked': String(mode === 'mic'), onclick: () => setMode('mic') }, glyph('mic', 20), t('ui.near')),
    h('button', { role: 'radio', 'aria-checked': String(mode === 'contact'), onclick: () => setMode('contact') }, glyph('contact', 20), t('ui.contact')),
  );
  const zoomRow = h(
    'div',
    { class: 'chips', role: 'group', 'aria-label': 'Spectrum range' },
    ...([
      ['Auto', null],
      ['0–200 Hz', 200],
      ['0–1 kHz', 1000],
      ['0–5 kHz', 5000],
      ['0–12 kHz', 12000],
    ] as [string, number | null][]).map(([label, v]) =>
      h('button', {
        class: 'chip',
        'aria-pressed': String(zoom === v),
        onclick: (e: Event) => {
          zoom = v;
          (e.currentTarget as HTMLElement).parentElement!.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', 'false'));
          (e.currentTarget as HTMLElement).setAttribute('aria-pressed', 'true');
          redrawPlot();
        },
      }, label),
    ),
  );

  const fileInput = h('input', {
    type: 'file',
    accept: 'audio/*,.wav,.m4a,.mp3,.ogg,.webm',
    hidden: true,
    onchange: async (e: Event) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (!f) return;
      try {
        const a = await decodeFile(f);
        await finish({ audio: a, motion: null, source: 'file', label: f.name, warnings: [] });
      } catch (err) {
        toast(`Could not read that file: ${(err as Error).message}`);
      }
      (e.target as HTMLInputElement).value = '';
    },
  }) as HTMLInputElement;

  demoDetails = h(
    'details',
    { class: 'demo' },
    h('summary', {}, 'Demo mode and audio files', h('span', { class: 'sum-sub' }, 'synthetic')),
    h('p', { class: 'hint' }, 'For a laptop with no machine nearby. Synthetic samples come from a physics model and are always labelled SYNTHETIC; recorded samples are real recordings you saved.'),
    h('div', { class: 'demo-grid' },
      h('button', { onclick: () => void runSynthDemo('healthy') }, glyph('play', 18), 'Synthetic: healthy table fan'),
      h('button', { onclick: () => void runSynthDemo('coin') }, glyph('play', 18), 'Synthetic: coin taped to one blade'),
      h('button', { onclick: () => void runSynthDemo('loose') }, glyph('play', 18), 'Synthetic: loose guard'),
      h('button', { onclick: () => void runSynthDemo('slower') }, glyph('play', 18), 'Synthetic: same fan, lower speed'),
      h('button', { onclick: () => fileInput.click() }, glyph('file', 18), 'Analyze an audio file…'),
      fileInput,
    ),
    h('h4', {}, 'Recorded samples'),
    demoList,
  ) as HTMLDetailsElement;

  const plate = h('section', { class: 'plate', 'aria-labelledby': 'plate-title' },
    h('div', { class: 'plate-head' }, h('h3', { id: 'plate-title' }, 'Spectrum'), legendEl),
    canvas,
    zoomRow,
  );

  npSlot.append(m ? nameplateSelect(m) : newMachineForm());
  appendAll(root,
    h('h1', { class: 'sr-only' }, 'Check a machine'),
    h('div', { class: 'col-a' },
      npSlot,
      modeRow,
      h('p', { class: 'hint mode-hint' }, modeHint()),
      synthEl,
      noticeEl,
      readoutEl,
      actionsEl,
      h('div', { class: 'check-dock' }, checkBtn),
    ),
    h('div', { class: 'col-b' }, tagSlot, plate, numbersEl),
    demoDetails,
  );
  void renderDemoList();
  updateLegend();
  if (!micSupported()) {
    showNotice('unsupported');
    checkBtn.disabled = true;
  }
  if (state.analysis && state.last && state.reading && (!m || state.reading.machineId === m.id)) void showResult(false);
  else {
    lastPlot = { data: null, maxHz: 1000, baseline: null, labels: [], highlights: [], ruler: 1, hl: 1 };
    requestAnimationFrame(redrawPlot);
  }
}

function setCheckLabel(left?: number) {
  clear(checkBtn);
  const secs = state.settings.seconds;
  if (abort) {
    checkBtn.append(h('span', {}, t('ui.stop')), h('span', { class: 'sub' }, left != null ? `${Math.max(0, left).toFixed(0)} s left` : ''), h('span', { class: 'progress' }));
    checkBtn.setAttribute('aria-label', `${t('ui.stop')}. ${t('ui.checking')}`);
  } else {
    checkBtn.append(glyph('mic', 26), h('span', {}, t('ui.check', { s: secs })));
    checkBtn.removeAttribute('aria-label');
  }
}

function modeHint(): string {
  return mode === 'mic'
    ? 'Hold the phone 10–30 cm away, microphone towards the machine, and keep still.'
    : motionSupported()
      ? 'Lay the phone flat on the machine body (motor housing, fan base). Microphone and motion sensor record together.'
      : 'This device gives no motion sensor access, so contact mode uses the microphone only.';
}

function setMode(m: 'mic' | 'contact') {
  mode = m;
  renderMeasure(root);
}

function nameplateSelect(m: Machine): HTMLElement {
  const sel = h(
    'select',
    {
      'aria-label': `${t('ui.machine')}: ${m.name}. Change machine`,
      onchange: (e: Event) => {
        const v = (e.target as HTMLSelectElement).value;
        if (v === '__new') {
          clear(npSlot).append(newMachineForm(true));
          return;
        }
        updateSettings({ lastMachineId: v });
        state.analysis = null;
        shown = null;
        renderMeasure(root);
      },
    },
    ...state.machines.map((x) => h('option', { value: x.id, selected: m.id === x.id }, `${x.name} (${machineSpec(x)})`)),
    h('option', { value: '__new' }, '+ New machine…'),
  );
  return h('div', { class: 'nameplate-select machine-row' },
    h('div', { class: 'nameplate', 'aria-hidden': 'true' },
      h('div', { class: 'np-body' },
        h('div', { class: 'np-name' }, m.name),
        h('div', { class: 'np-spec' }, `${machineSpec(m)} · ${m.baselineId ? 'baseline saved' : 'no baseline yet'}`),
      ),
      h('span', { class: 'np-change' }, 'Change'),
    ),
    sel,
  );
}

function newMachineForm(cancellable = false): HTMLElement {
  const name = h('input', { placeholder: 'e.g. Hostel room fan', value: '', autocomplete: 'off' }) as HTMLInputElement;
  const type = h('select', {}, ...MACHINE_TYPES.map((x) => h('option', { value: x }, TYPE_LABEL[x]))) as HTMLSelectElement;
  const blades = h('input', { type: 'number', min: '2', max: '12', value: '3', inputmode: 'numeric' }) as HTMLInputElement;
  const bladeWrap = h('label', {}, 'Blades', blades);
  const kind = h('select', {}, ...FAN_KINDS.map((k) => h('option', { value: k }, FAN_KIND_LABEL[k]))) as HTMLSelectElement;
  const kindWrap = h('label', {}, 'Kind of fan', kind);
  type.onchange = () => {
    bladeWrap.hidden = type.value !== 'fan';
    kindWrap.hidden = type.value !== 'fan';
  };
  return h(
    'form',
    {
      class: 'new-machine form-card',
      onsubmit: async (e: Event) => {
        e.preventDefault();
        const tp = type.value as MachineType;
        await createMachine({
          name: name.value.trim() || `My ${TYPE_LABEL[tp].toLowerCase()}`,
          type: tp,
          blades: tp === 'fan' ? Math.max(2, Math.min(12, parseInt(blades.value) || 3)) : undefined,
          fanKind: tp === 'fan' ? (kind.value as FanKind) : undefined,
        });
        state.analysis = null;
        shown = null;
        renderMeasure(root);
        emitChange();
      },
    },
    h('h2', {}, 'Name this machine'),
    h('p', { class: 'hint' }, 'Each machine keeps its own healthy baseline and logbook.'),
    h('div', { class: 'grid2' },
      h('label', {}, 'Name', name),
      h('label', {}, 'Type', type),
      kindWrap,
      bladeWrap,
    ),
    h('p', { class: 'hint' }, 'The kind of fan sets the speed range to search; the blade count lets Wobble tell the blade-pass tone from the rotation speed.'),
    h('div', { class: 'row' },
      h('button', { type: 'submit', class: 'primary' }, glyph('plus', 20), 'Add machine'),
      cancellable ? h('button', { type: 'button', onclick: () => renderMeasure(root) }, 'Cancel') : null,
      !state.machines.length
        ? h('button', { type: 'button', class: 'quiet', onclick: () => { demoDetails.open = true; demoDetails.scrollIntoView({ block: 'start' }); } }, 'No machine nearby? Try the demo')
        : null,
    ),
  );
}

async function ensureMachine(): Promise<Machine> {
  let m = currentMachine();
  if (!m) m = await createMachine({ name: 'My fan', type: 'fan', blades: 3, fanKind: 'table' });
  return m;
}

type NoticeKind = 'unsupported' | 'denied' | 'error' | 'voice';

function showNotice(kind: NoticeKind, detail = '') {
  clear(noticeEl);
  const hex = mark('none', 28);
  const n: Record<NoticeKind, [string, string]> = {
    unsupported: ['This browser can’t record raw sound', 'Use Chrome on Android, or Safari 14.5+ on iPhone, over HTTPS. You can still run the synthetic demo or analyze an audio file.'],
    denied: ['Microphone is blocked', 'Wobble needs the microphone to listen. Allow it for this site (the lock icon in the address bar → Microphone → Allow), then try again.'],
    error: ['Could not record', detail],
    voice: ['Voice processing is still on', `Your browser kept ${detail} on. It can erase steady machine tones, so readings may be flat or erratic. Chrome on Android leaves it off.`],
  };
  const [title, body] = n[kind];
  noticeEl.append(
    h('div', { class: `notice${kind === 'voice' ? ' warn' : ''}`, role: kind === 'voice' ? 'note' : 'alert' },
      kind === 'voice' ? mark('fault', 26, 'warning') : hex,
      h('h2', {}, title),
      h('p', {}, body),
      kind === 'denied' || kind === 'error'
        ? h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => void runCheck() }, 'Try again'))
        : kind === 'unsupported'
          ? h('div', { class: 'row' }, h('button', { onclick: () => { demoDetails.open = true; demoDetails.scrollIntoView({ block: 'start' }); } }, 'Open demo mode'))
          : null,
    ),
  );
}

function clearResultArea() {
  clear(noticeEl);
  clear(actionsEl);
  clear(numbersEl);
  synthEl.hidden = true;
}

async function runCheck() {
  if (abort) {
    abort.abort();
    return;
  }
  const m = await ensureMachine();
  const secs = state.settings.seconds;
  let motion: ReturnType<typeof startMotion> | null = null;
  if (mode === 'contact' && motionSupported()) {
    const ok = await requestMotionPermission();
    if (ok) motion = startMotion();
    else toast('Motion sensor permission denied; using the microphone only.');
  }
  abort = new AbortController();
  checkBtn.classList.add('recording');
  setCheckLabel(secs);
  clearResultArea();
  clear(tagSlot);
  shown = null;
  readoutEl.className = 'readout none';
  rpmValueEl.textContent = '----';
  rpmValueEl.classList.remove('rpm-value');
  root.classList.remove('has-result');
  tacho.reset(m.type);
  tacho.status(t('ui.listening'));
  qualityEl.textContent = t('ui.checking');
  levelEl.hidden = false;
  lastPlot = { data: null, maxHz: lastPlot.maxHz, baseline: null, labels: [], highlights: [], ruler: 1, hl: 1, hint: 'listening…' };
  updateLegend();
  const fill = levelEl.querySelector('.fill') as HTMLElement;
  const msg = levelEl.querySelector('.msg') as HTMLElement;
  let lastLive = 0;
  let lastLabel = -1;
  try {
    const rec = await recordMic(
      secs,
      (p) => {
        tacho.listen(p.fraction);
        const prog = checkBtn.querySelector('.progress') as HTMLElement | null;
        if (prog) prog.style.width = `${(p.fraction * 100).toFixed(1)}%`;
        const left = Math.ceil(secs * (1 - p.fraction));
        if (left !== lastLabel) {
          lastLabel = left;
          const sub = checkBtn.querySelector('.sub');
          if (sub) sub.textContent = `${left} s left`;
        }
        const quiet = p.levelDb < -55;
        levelEl.classList.toggle('quiet', quiet);
        fill.style.width = `${Math.max(0, Math.min(100, (p.levelDb + 80) * 1.4))}%`;
        msg.textContent = quiet ? t('ui.moveCloser') : `${p.levelDb.toFixed(0)} dBFS`;
        const now = performance.now();
        if (now - lastLive > 300 && p.samples.length > 4096) {
          lastLive = now;
          requestAnimationFrame(() => {
            const qs = quickSpectrum(p.samples, p.sampleRate, 16384);
            lastPlot = { ...lastPlot, data: compactSpectrum(qs, 12000, 1600), source: null };
            redrawPlot();
          });
        }
      },
      abort.signal,
    );
    const motionSamples = motion ? motion.stop() : null;
    motion = null;
    abort = null;
    checkBtn.classList.remove('recording');
    setCheckLabel();
    tacho.status(t('ui.analysing'));
    qualityEl.textContent = t('ui.analysing');
    await finish({
      audio: { samples: rec.samples, sampleRate: rec.sampleRate },
      motion: motionSamples,
      source: mode === 'contact' ? 'contact' : 'mic',
      label: 'live',
      warnings: rec.warnings,
    });
  } catch (e) {
    tacho.reset();
    tacho.status('');
    qualityEl.textContent = t('ui.ready');
    if ((e as DOMException).name !== 'AbortError') {
      const name = (e as DOMException).name || '';
      const msgText = (e as Error).message || String(e);
      if (/NotAllowed|Security|denied/i.test(name + msgText)) showNotice('denied');
      else showNotice('error', msgText);
    } else qualityEl.textContent = 'Stopped. Nothing was saved.';
  } finally {
    motion?.stop();
    abort = null;
    levelEl.hidden = true;
    checkBtn.classList.remove('recording');
    setCheckLabel();
  }
}

/** Analyze a capture, save it as a reading of the current machine, show the result. */
export async function finish(cap: LastCapture, opts: { machine?: Machine; keepReadingId?: string } = {}): Promise<void> {
  const m = opts.machine ?? (await ensureMachine());
  state.last = cap;
  if (root?.isConnected) {
    tacho.status(t('ui.analysing'));
    qualityEl.textContent = t('ui.analysing');
  }
  await new Promise((r) => setTimeout(r, 20));
  const base = await baselineFor(m);
  const baseRpm = base && base.id !== opts.keepReadingId ? base.rpm ?? base.accRpm : null;
  const a = analyze(cap.audio, cap.motion, { ...machineInfo(m), baselineHz: baseRpm ? baseRpm / 60 : undefined }, state.settings);
  state.analysis = a;
  const useMic = !!a.mic?.rpm.found || !a.acc?.rpm.found;
  const cur = useMic ? a.mic?.features ?? null : a.acc?.features ?? null;
  const baseF = base ? (useMic ? base.features : base.accFeatures) : null;
  const v = diagnose(cur, base ? baseF : null, { threshold: state.settings.threshold, found: !!a.best?.found, rpm: a.best?.found ? a.best.rpm : null, baseRpm: baseRpm });
  state.verdict = v;
  const spec = a.mic?.spec ?? a.acc?.spec ?? null;
  const reading: Reading = {
    id: opts.keepReadingId ?? uid(),
    machineId: m.id,
    at: Date.now(),
    mode: cap.source,
    build: state.settings.buildLabel,
    rpm: a.best?.found ? a.best.rpm : null,
    quality: a.best?.quality ?? 'none',
    features: a.mic?.features ?? null,
    accRpm: a.acc?.rpm.found ? a.acc.rpm.rpm : null,
    accFeatures: a.acc?.features ?? null,
    accRateHz: a.acc ? a.acc.motion.rate : null,
    confirmedBy2: a.confirmedBy2,
    verdict: v.key,
    findings: v.findings,
    d1: Number.isFinite(v.d1) ? v.d1 : null,
    spectrum: spec ? compactSpectrum(spec, Math.min(spec.sampleRate / 2, plotMaxHz(a.best, spec.sampleRate) * 1.5), 1500) : null,
    note: cap.source === 'demo' || cap.source === 'file' ? cap.label : undefined,
  };
  await put('readings', reading);
  state.reading = reading;
  if (root?.isConnected) await showResult(true);
  emitChange();
}

function verdictVars(v: Verdict) {
  const f = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : '?');
  return { d1: f(v.d1), d2: f(v.d2), hf: f(v.hfDelta) };
}

function highlightsFor(v: Verdict, f0: number, hasBase: boolean): Highlight[] {
  if (!hasBase || !(f0 > 0)) return [];
  const out: Highlight[] = [];
  for (const k of ORDERS) {
    const d = v.deltas[String(k)];
    if (Number.isFinite(d) && d >= v.threshold) out.push({ freq: k * f0, text: `+${d.toFixed(1)} dB` });
  }
  return out;
}

/** UI-only honesty check: a reading far from the baseline's speed is probably a different peak. */
function disagrees(r: Reading, base: Reading | null): boolean {
  return !!base && base.id !== r.id && r.rpm != null && base.rpm != null && base.rpm > 0 && Math.abs(r.rpm / base.rpm - 1) > 0.3;
}

function buildTag(v: Verdict, m: Machine | null, r: Reading, base: Reading | null, cap: LastCapture, vars: Record<string, string>): HTMLElement {
  const lang = getLang();
  const kind = markKind(v.key);
  const neutral = kind === 'none';
  return h('article', { class: `verdict grain tag-${kind}`, 'aria-labelledby': 'verdict-title' },
    h('span', { class: 'eyelet', 'aria-hidden': 'true' }),
    h('div', { class: 'tag-head' }, h('span', {}, 'Wobble'), h('span', {}, `No. ${r.id.slice(-5).toUpperCase()}`)),
    h('div', { class: 'stamp-row' },
      h('div', { class: `stamp ${kind}` }, mark(kind, 30), h('span', {}, STAMP[v.key])),
      cap.source === 'demo' ? h('span', { class: 'synth-stamp' }, 'Synthetic') : null,
    ),
    h('h2', { id: 'verdict-title' }, t(`v.${v.key}.title`, vars)),
    h('p', {}, t(`v.${v.key}.body`, vars)),
    lang !== 'en' ? h('p', { class: 'en-sub', lang: 'en' }, t(`v.${v.key}.title`, vars, 'en')) : null,
    v.key !== 'speed-changed' && disagrees(r, base) ? h('p', { class: 'disagree' }, mark('fault', 16), `Speed ${Math.round(r.rpm!)} RPM is far from the baseline's ${Math.round(base!.rpm!)} RPM. It may have locked onto a different peak: check again before acting.`) : null,
    m?.type === 'fan' && !m.fanKind ? h('p', { class: 'disagree' }, mark('fault', 16), 'Kind of fan not set, so Wobble searches a wide speed range and can lock onto the wrong peak. Set it in Machines → Edit (table, ceiling or exhaust) for a more reliable reading.') : null,
    v.findings.length > 1 && !neutral ? h('p', { class: 'also' }, 'Also: ' + v.findings.slice(1).map((k) => t(`v.${k}.title`, vars)).join(' · ')) : null,
    v.key === 'no-baseline' && v.hints.length
      ? h('ul', { class: 'hints' }, ...v.hints.map((hn) => h('li', {}, t(`h.${hn.key}`, { v: hn.value.toFixed(hn.key === 'many-harmonics' ? 0 : 1) }))))
      : null,
    h('dl', { class: 'tag-foot' },
      h('div', {}, h('dt', {}, t('ui.machine')), h('dd', {}, m?.name ?? '—')),
      h('div', {}, h('dt', {}, t('ui.checked')), h('dd', {}, fmtDate(r.at))),
      h('div', {}, h('dt', {}, t('ui.against')), h('dd', {}, base && base.id !== r.id ? t('ui.vsBaselineOf', { d: fmtDate(base.at) }) : base ? 'this is the baseline' : t('ui.noBaselineYet'))),
    ),
  );
}

async function showResult(fresh: boolean) {
  const a = state.analysis;
  const v = state.verdict;
  const r = state.reading;
  const cap = state.last;
  if (!a || !v || !r || !cap) return;
  const m = state.machines.find((x) => x.id === r.machineId) ?? currentMachine();
  const base = await baselineFor(m);
  const best = a.best;
  const spec = a.mic?.spec ?? a.acc?.spec ?? null;
  const maxHz = spec ? plotMaxHz(best, spec.sampleRate) : 1000;
  const rpmSrc = a.mic?.rpm.found ? a.mic.rpm : best;
  const hasBase = !!base && base.id !== r.id;
  const highlights = highlightsFor(v, rpmSrc?.found ? rpmSrc.f0 : 0, hasBase);
  const vars = verdictVars(v);
  const kind = markKind(v.key);
  clearResultArea();
  rpmValueEl.setAttribute('aria-label', best?.found ? `${Math.round(best.rpm)} RPM` : 'no reading');

  // honesty first: synthetic and voice-processing labels
  if (cap.source === 'demo') {
    synthEl.hidden = false;
    clear(synthEl).append(h('span', {}, `Synthetic demo · ${cap.label}`));
  } else if (cap.source === 'file') {
    synthEl.hidden = false;
    clear(synthEl).append(h('span', {}, `From file · ${cap.label}`));
  }
  if (cap.warnings.length) showNotice('voice', cap.warnings.join(', '));

  // readout
  const found = !!best?.found;
  const weak = found && best!.quality !== 'good';
  readoutEl.className = `readout ${found ? (weak ? 'weak' : 'good') : 'none'}`;
  rpmValueEl.textContent = found ? Math.round(best!.rpm).toString() : '----';
  root.classList.add('has-result');
  rpmValueEl.classList.add('rpm-value'); // e2e hook: present only while a result is shown
  tacho.settle(found ? best!.rpm : null, { weak, animate: fresh, sync: a.slip?.syncRpm ?? null });
  clear(qualityEl);
  if (!found) qualityEl.append(h('span', { class: 'q' }, mark('none', 16), 'No reading'));
  else {
    qualityEl.append(h('span', { class: 'q' }, weak ? h('strong', {}, t('ui.weakSignal')) : t('ui.clearSignal')));
    if (a.confirmedBy2) qualityEl.append(h('span', { class: 'q' }, glyph('tick', 16), t('ui.twoSensors')));
    if (a.slip) qualityEl.append(h('span', { class: 'q' }, `${a.slip.poles}-pole · sync ${a.slip.syncRpm} RPM · slip ${a.slip.slipPct.toFixed(1)} %`));
  }

  // inspection tag (+ coin moment: a fault tag swings in over the healthy one)
  const tag = buildTag(v, m, r, base, cap, vars);
  const coin = fresh && !!shown && shown.key === 'healthy' && kind === 'fault' && shown.machineId === r.machineId && shown.baselineId === (m?.baselineId ?? null) && shown.readingId !== r.id;
  const old = tagSlot.querySelector('.verdict:not(.leaving)');
  if (coin && old) {
    old.classList.add('leaving');
    tag.classList.add('swing');
    tagSlot.prepend(tag);
    window.setTimeout(() => old.remove(), 700);
  } else {
    clear(tagSlot).append(tag);
    if (fresh) tag.classList.add('enter');
  }
  shown = { key: v.key, machineId: r.machineId, baselineId: m?.baselineId ?? null, readingId: r.id };

  // plate
  lastPlot = {
    data: r.spectrum,
    source: spec,
    maxHz,
    baseline: hasBase ? base!.spectrum : null,
    labels: labelsFor(rpmSrc, maxHz),
    highlights,
    ruler: fresh ? 0 : 1,
    hl: fresh ? 0 : 1,
    hint: 'no rotation found: nothing to line up',
  };
  updateLegend();
  if (fresh) {
    void (async () => {
      await tween(420, (p) => {
        lastPlot.ruler = p;
        redrawPlot();
      });
      await tween(highlights.length ? 240 : 0, (p) => {
        lastPlot.hl = p;
        redrawPlot();
      });
    })();
  } else requestAnimationFrame(redrawPlot);

  // say it, feel it
  if (fresh) {
    announce(`${found ? `${Math.round(best!.rpm)} RPM` : 'No reading'}. ${t(`v.${v.key}.title`, vars)}.`);
    if (cap.source === 'mic' || cap.source === 'contact') buzz(state.settings.haptics);
  }

  // actions: one primary
  const isBase = m?.baselineId === r.id;
  const saveBase = async () => {
    if (!m) return;
    m.baselineId = r.id;
    await put('machines', m);
    await refreshMachines();
    clear(npSlot).append(nameplateSelect(m));
    toast(t('ui.baselineSaved'));
    emitChange();
    await finish(cap, { machine: m, keepReadingId: r.id });
  };
  const share = async () => {
    if (!m) return;
    const blob = await renderReport(reportInput(m, r, base, vars, highlights));
    const res = await shareOrDownload(blob, `wobble-${m.name.replace(/\W+/g, '-')}-${new Date(r.at).toISOString().slice(0, 16).replace(/[:T]/g, '')}.png`, `${m.name}: ${t(`v.${v.key}.title`, vars)}`);
    if (res === 'downloaded') toast('Job card image downloaded');
  };
  const primaryIsBase = found && !m?.baselineId;
  const baseBtn = isBase
    ? h('button', { disabled: true, class: primaryIsBase ? 'primary' : '' }, glyph('tick', 20), t('ui.baselineSaved'))
    : h('button', { class: primaryIsBase ? 'primary' : '', disabled: !found, onclick: () => void saveBase() }, t('ui.saveBaseline'));
  const shareBtn = h('button', { class: primaryIsBase || isBase ? '' : 'primary', onclick: () => void share() }, glyph('share', 20), t('ui.share'));
  const logBtn = h('button', {
    onclick: () => {
      prefillTestLog({
        machine: m ? m.name : '',
        wobbleRpm: r.rpm != null ? Math.round(r.rpm) : null,
        verdict: v.key,
        readingId: r.id,
        condition: cap.source === 'demo' ? `SYNTHETIC: ${cap.label}` : '',
      });
      go('log');
    },
  }, glyph('log', 20), t('ui.addLog'));
  const ordered = primaryIsBase || isBase ? [baseBtn, shareBtn, logBtn] : [shareBtn, baseBtn, logBtn];
  actionsEl.append(
    h('div', { class: 'actions' }, ...ordered),
    h('div', { class: 'more-actions' },
      m ? h('button', { class: 'quiet small', onclick: async () => printJobCard(await renderReport(reportInput(m, r, base, vars, highlights))) }, glyph('print', 18), 'Print job card') : null,
      cap.audio ? h('button', { class: 'quiet small', onclick: () => download(encodeWav(cap.audio!.samples, cap.audio!.sampleRate), `wobble-${Date.now()}.wav`) }, glyph('download', 18), 'Export WAV') : null,
      cap.audio && cap.source !== 'demo'
        ? h('button', {
            class: 'quiet small',
            onclick: async () => {
              const name = await sheet({ title: 'Save as demo sample', body: 'Keep this recording to replay later, e.g. “Table fan, healthy” or “Table fan, coin on blade”.', confirm: 'Save sample', input: { label: 'Sample name', value: m ? m.name : '' } });
              if (!name) return;
              await put<AudioSample>('samples', { id: uid(), name, at: Date.now(), sampleRate: cap.audio!.sampleRate, samples: cap.audio!.samples });
              toast('Saved to recorded samples');
              void renderDemoList();
            },
          }, glyph('plus', 18), 'Save as demo sample')
        : null,
    ),
  );

  // numbers (progressive disclosure)
  const facts: string[] = [];
  if (a.mic?.rpm.found) {
    const mr = a.mic.rpm;
    facts.push(`Microphone: 1× = ${mr.f0.toFixed(2)} Hz${mr.bladePassHz ? `, blade pass ${mr.bladePassHz.toFixed(1)} Hz${mr.fromBladePass ? ' (speed = blade pass ÷ blades)' : ''}` : ''}`);
    if (mr.mainsEstimateHz) facts.push(`Mains hum at ${mr.mainsEstimateHz.toFixed(2)} Hz${state.settings.mainsRejection ? `: ${mr.mainsPeaks.length} electrical peaks ignored` : ' (rejection OFF)'}`);
  } else if (a.mic) facts.push('Microphone: no clear rotation tone.');
  if (a.acc) {
    const ar = a.acc.rpm;
    facts.push(
      ar.found
        ? `Motion sensor (${a.acc.motion.rate.toFixed(0)} Hz sampling): ${Math.round(ar.rpm)} RPM`
        : `Motion sensor (${a.acc.motion.rate.toFixed(0)} Hz sampling, sees up to ${Math.round(a.acc.motion.nyquist * 60)} RPM): no clear 1×`,
    );
  } else if (cap.source === 'contact') facts.push('Motion sensor: no data received.');
  if (a.slip) facts.push(`${a.slip.poles}-pole motor: synchronous ${a.slip.syncRpm} RPM, slip ${a.slip.slipPct.toFixed(1)} %`);

  const feats = a.mic?.rpm.found ? a.mic.features : a.acc?.features;
  const f0 = rpmSrc?.found ? rpmSrc.f0 : 0;
  const tbl = h('table', {},
    h('caption', { class: 'sr-only' }, 'Vibration level at each order of the rotation speed'),
    h('thead', {}, h('tr', {}, h('th', {}, 'Order'), h('th', { class: 'n' }, 'Hz'), h('th', { class: 'n' }, 'Level'), base ? h('th', { class: 'n' }, 'Δ baseline') : null)),
  );
  const tb = h('tbody', {});
  if (feats) {
    for (const k of ORDERS) {
      const lv = feats.orders[String(k)];
      const d = v.deltas[String(k)];
      tb.append(
        h('tr', { class: Number.isFinite(d) && d >= v.threshold ? 'up' : '' },
          h('td', {}, `${k}×`),
          h('td', { class: 'n' }, f0 ? (k * f0).toFixed(1) : '—'),
          h('td', { class: 'n' }, Number.isFinite(lv) ? `${lv.toFixed(1)} dB` : 'masked'),
          base ? h('td', { class: 'n' }, fmtDb(d)) : null,
        ),
      );
    }
  }
  tbl.append(tb);
  const details = h('details', { class: 'numbers', open: numbersOpen, ontoggle: (e: Event) => (numbersOpen = (e.currentTarget as HTMLDetailsElement).open) },
    h('summary', {}, t('ui.numbers'), h('span', { class: 'sum-sub' }, 'orders · A/B')),
  );
  appendAll(details,
    h('ul', { class: 'facts' }, ...facts.map((f) => h('li', {}, f))),
    h('div', { class: 'scroll' }, feats ? tbl : h('p', { class: 'hint' }, 'No order levels: no rotation was found.')),
    h('p', { class: 'hint' }, `2–10 kHz energy ${fmtDb(feats?.hfDb, false)}${base ? ` (Δ ${fmtDb(v.hfDelta)})` : ''} · kurtosis ${feats && Number.isFinite(feats.kurtosis) ? feats.kurtosis.toFixed(2) : '—'}${base ? ` (Δ ${Number.isFinite(v.kurtosisDelta) ? v.kurtosisDelta.toFixed(2) : '—'})` : ''}`),
    base ? h('p', { class: 'hint' }, `Distance correction ${fmtDb(-v.gainCorrection)} (noise floor moved ${fmtDb(v.gainCorrection)}). Threshold ${v.threshold} dB. Harmonics 3–10× up: ${v.harmonicsUp}.`) : null,
    h('p', { class: 'hint' }, `Comb score ${best ? best.score.toFixed(1) : '—'} dB, ${best?.strongHarmonics ?? 0} strong harmonics.`),
    h('div', { class: 'switches' },
      h('p', { class: 'label' }, 'Re-analyze this recording with'),
      toggle('Mains rejection', state.settings.mainsRejection, (on) => updateSettings({ mainsRejection: on })),
      toggle('Blade-pass check', state.settings.bladeCheck, (on) => updateSettings({ bladeCheck: on })),
    ),
  );
  numbersEl.append(details);
}

function reportInput(m: Machine, r: Reading, base: Reading | null, vars: Record<string, string>, highlights: Highlight[]) {
  return { machine: m, reading: r, baseline: base && base.id !== r.id ? base : null, labels: lastPlot.labels, plotMaxHz: lastPlot.maxHz, lang: getLang(), vars, highlights, synthetic: state.last?.source === 'demo' };
}

function toggle(label: string, on: boolean, set: (on: boolean) => void) {
  const cb = h('input', {
    type: 'checkbox',
    role: 'switch',
    checked: on,
    onchange: async (e: Event) => {
      set((e.target as HTMLInputElement).checked);
      if (state.last && state.reading) {
        const m = state.machines.find((x) => x.id === state.reading!.machineId);
        await finish(state.last, { machine: m, keepReadingId: state.reading.id });
      }
    },
  });
  return h('label', { class: 'switch toggle' }, h('span', {}, label), cb);
}

async function demoMachine(): Promise<Machine> {
  await refreshMachines();
  let m = state.machines.find((x) => x.name === 'Demo table fan (synthetic)');
  if (!m) m = await createMachine({ name: 'Demo table fan (synthetic)', type: 'fan', blades: 3, fanKind: 'table' });
  updateSettings({ lastMachineId: m.id });
  return m;
}

let demoBusy = false;

async function runSynthDemo(kind: 'healthy' | 'coin' | 'loose' | 'slower') {
  if (abort) return toast('Stop the recording first.');
  // One demo at a time: overlapping runs could create two demo fans or check
  // against a baseline that is still being saved.
  if (demoBusy) return;
  demoBusy = true;
  try {
    await runSynthDemoOnce(kind);
  } finally {
    demoBusy = false;
  }
}

async function runSynthDemoOnce(kind: 'healthy' | 'coin' | 'loose' | 'slower') {
  const prevId = currentMachine()?.id;
  const m = await demoMachine();
  if (prevId !== m.id || !root.querySelector('.nameplate')) {
    clear(npSlot).append(nameplateSelect(m));
    tacho.reset(m.type);
  }
  qualityEl.textContent = 'Generating synthetic signal…';
  await new Promise((r) => setTimeout(r, 20));
  const seed = Math.floor(Math.random() * 1e6);
  const samples = synthMachine({
    sampleRate: 48000,
    seconds: state.settings.seconds,
    f0: (kind === 'slower' ? 15.8 : 20.3) + (Math.random() - 0.5) * 0.1,
    blades: 3,
    oneX: 0.15,
    imbalanceDb: kind === 'coin' ? 12 : 0,
    loosenessDb: kind === 'loose' ? -6 : 0,
    mainsAmp: 0.004,
    mainsHarmonics: 8,
    noise: 0.004,
    seed,
  });
  const label = kind === 'healthy' ? 'healthy table fan, 1218 RPM' : kind === 'coin' ? 'coin taped to one blade' : kind === 'slower' ? 'same fan, regulator turned down' : 'loose guard screw';
  if (kind === 'healthy' && !m.baselineId) {
    await finish({ audio: { samples, sampleRate: 48000 }, motion: null, source: 'demo', label, warnings: [] }, { machine: m });
    m.baselineId = state.reading!.id;
    await put('machines', m);
    await refreshMachines();
    clear(npSlot).append(nameplateSelect(m));
    toast('Saved as the demo fan’s baseline. Now try “coin taped to one blade”.', 4000);
    await finish(state.last!, { machine: m, keepReadingId: state.reading!.id });
    return;
  }
  await finish({ audio: { samples, sampleRate: 48000 }, motion: null, source: 'demo', label, warnings: [] }, { machine: m });
}

interface SampleManifestEntry {
  file: string;
  name: string;
  machine: { type: MachineType; blades?: number; fanKind?: FanKind };
}

async function renderDemoList() {
  clear(demoList);
  const saved = await all<AudioSample>('samples');
  let shipped: SampleManifestEntry[] = [];
  try {
    const res = await fetch('samples/samples.json', { cache: 'no-cache' });
    if (res.ok) shipped = await res.json();
  } catch {
    /* offline or missing */
  }
  if (!saved.length && !shipped.length) {
    demoList.append(h('p', { class: 'hint' }, 'None yet. After a real check, use “Save as demo sample”. Recordings listed in public/samples/samples.json appear here too.'));
    return;
  }
  for (const s of shipped) {
    demoList.append(
      h('button', {
        onclick: async () => {
          const res = await fetch(`samples/${s.file}`);
          const a = await decodeFile(await res.blob());
          let m = state.machines.find((x) => x.name === `Sample: ${s.name}`);
          if (!m) m = await createMachine({ name: `Sample: ${s.name}`, type: s.machine.type, blades: s.machine.blades, fanKind: s.machine.fanKind });
          await finish({ audio: a, motion: null, source: 'file', label: `recorded sample: ${s.name}`, warnings: [] }, { machine: m });
        },
      }, glyph('play', 18), `${s.name} (recorded)`),
    );
  }
  for (const s of saved) {
    demoList.append(
      h('div', { class: 'row' },
        h('button', {
          onclick: async () => {
            const full = await get<AudioSample>('samples', s.id);
            if (!full) return;
            await finish({ audio: { samples: full.samples, sampleRate: full.sampleRate }, motion: null, source: 'file', label: `recorded sample: ${s.name}`, warnings: [] });
          },
        }, glyph('play', 18), s.name),
        h('button', { class: 'small', 'aria-label': `Download ${s.name} as WAV`, onclick: () => download(encodeWav(s.samples, s.sampleRate), `${s.name.replace(/\W+/g, '-')}.wav`) }, glyph('download', 18), 'WAV'),
      ),
    );
  }
}

export function refreshMeasure() {
  if (root?.isConnected) renderMeasure(root);
}
