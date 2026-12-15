import { state, refreshMachines, updateSettings, emitChange } from '../app';
import { deleteMachine, del, put, readingsFor, type Machine, type Reading } from '../store/db';
import { t } from '../i18n';
import { h, clear, fmtDate, toast, sheet, appendAll } from './dom';
import { drawHistory, drawSpectrum, type SeriesPoint } from './plot';
import { go } from './nav';
import { FAN_KINDS, FAN_KIND_LABEL, type FanKind } from '../dsp/machines';
import { glyph, mark, markKind } from './glyphs';
import { machineSpec, STAMP } from './measure';

let openId: string | null = null;
let redraw: (() => void) | null = null;

/** 1× level above the noise floor: insensitive to phone distance, so comparable over time. */
function oneXRel(r: Reading): number {
  const f = r.features ?? r.accFeatures;
  if (!f) return NaN;
  return f.orders['1'] - f.floorDb;
}

export function repaintMachines(): void {
  redraw?.();
}

function plate(m: Machine, sub: string) {
  return h('div', { class: 'nameplate' },
    h('div', { class: 'np-body' }, h('div', { class: 'np-name' }, m.name), h('div', { class: 'np-spec' }, sub)),
  );
}

export async function renderMachines(root: HTMLElement): Promise<void> {
  clear(root);
  redraw = null;
  await refreshMachines();
  if (openId && state.machines.some((m) => m.id === openId)) return renderDetail(root, state.machines.find((m) => m.id === openId)!);
  root.append(h('h1', { class: 'page-title' }, 'Machines'));
  if (!state.machines.length) {
    root.append(
      h('div', { class: 'empty' },
        mark('none', 28),
        h('strong', {}, 'No machines yet'),
        h('p', {}, 'Add one on the Check screen. Each machine gets an enamel nameplate here and a logbook of every check.'),
        h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => go('measure') }, 'Go to Check')),
      ),
    );
    return;
  }
  const list = h('div', { class: 'machine-list' });
  for (const m of state.machines) {
    const rs = await readingsFor(m.id);
    const last = rs[rs.length - 1];
    const base = rs.find((r) => r.id === m.baselineId);
    list.append(
      h('button', { class: 'machine-card', onclick: () => { openId = m.id; void renderMachines(root); } },
        plate(m, `${machineSpec(m)} · ${base ? `baseline ${fmtDate(base.at)}` : 'no baseline yet'}`),
        h('div', { class: 'last' },
          last ? mark(markKind(last.verdict), 18) : null,
          last ? h('strong', {}, STAMP[last.verdict]) : h('span', {}, 'No checks yet'),
          last ? h('span', {}, `${last.rpm ? `${Math.round(last.rpm)} RPM` : '— RPM'} · ${fmtDate(last.at)}`) : null,
          h('span', {}, `· ${rs.length} ${rs.length === 1 ? 'check' : 'checks'}`),
        ),
      ),
    );
  }
  root.append(list);
}

async function renderDetail(root: HTMLElement, m: Machine) {
  const rs = await readingsFor(m.id);
  const base = rs.find((r) => r.id === m.baselineId) ?? null;
  const chart = h('canvas', { class: 'history', role: 'img', 'aria-label': `Speed and 1× vibration over ${rs.length} checks. Every check is also listed in the logbook below.` });
  const spec = h('canvas', { class: 'spectrum small', role: 'img', 'aria-label': 'Spectrum of the selected check' });
  const specTitle = h('span', { class: 'label' }, '');
  const name = h('input', { value: m.name }) as HTMLInputElement;
  const blades = h('input', { type: 'number', min: '2', max: '12', value: m.blades ?? '' }) as HTMLInputElement;
  const kind = h('select', {},
    m.fanKind ? null : h('option', { value: '', selected: true }, 'Not set (wide range)'),
    ...FAN_KINDS.map((k) => h('option', { value: k, selected: m.fanKind === k }, FAN_KIND_LABEL[k])),
  ) as HTMLSelectElement;
  let shownSpec: Reading | null = rs[rs.length - 1] ?? null;

  const showSpec = (r: Reading | null) => {
    shownSpec = r;
    specTitle.textContent = r ? `${fmtDate(r.at)}${base && base.id !== r.id ? ' · dashed = baseline' : ''}` : '';
    if (!r) return;
    const maxHz = Math.min(r.spectrum?.maxHz ?? 1000, 2000);
    drawSpectrum(spec, r.spectrum, { maxHz, baseline: base && base.id !== r.id ? base.spectrum : null, labels: [] });
  };

  const rows = rs.slice().reverse().map((r) => {
    const kind = markKind(r.verdict);
    return h('li', { class: r.id === m.baselineId ? 'is-baseline' : '' },
      mark(kind, 22, STAMP[r.verdict]),
      h('div', {},
        h('div', { class: 'what' }, t(`v.${r.verdict}.title`)),
        h('div', { class: 'when' }, `${fmtDate(r.at)} · ${r.mode} · ${r.build}`),
        r.note ? h('div', { class: 'note' }, r.note) : null,
      ),
      h('div', { class: 'rpm-cell' }, r.rpm ? Math.round(r.rpm).toString() : '—', h('small', {}, 'RPM'), r.confirmedBy2 ? h('div', { class: 'when' }, '2 sensors') : null),
      h('div', { class: 'tools' },
        h('button', { class: 'small', 'aria-label': `Show spectrum of ${fmtDate(r.at)}`, onclick: () => { showSpec(r); spec.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }, glyph('chart', 18), 'Spectrum'),
        r.id === m.baselineId
          ? h('span', { class: 'datum' }, 'Baseline')
          : r.rpm
            ? h('button', {
                class: 'small',
                onclick: async () => {
                  m.baselineId = r.id;
                  await put('machines', m);
                  toast('Baseline updated');
                  emitChange();
                  void renderMachines(root);
                },
              }, 'Set as baseline')
            : null,
        h('button', {
          class: 'small quiet',
          'aria-label': `Delete check of ${fmtDate(r.at)}`,
          onclick: async () => {
            if (!(await sheet({ title: 'Delete this check?', body: `${fmtDate(r.at)} · ${STAMP[r.verdict]}. This cannot be undone.`, confirm: 'Delete check', danger: true }))) return;
            await del('readings', r.id);
            if (m.baselineId === r.id) {
              m.baselineId = null;
              await put('machines', m);
            }
            void renderMachines(root);
          },
        }, glyph('delete', 18), 'Delete'),
      ),
    );
  });

  appendAll(root,
    h('button', { class: 'small back', onclick: () => { openId = null; void renderMachines(root); } }, glyph('back', 18), 'All machines'),
    h('h1', { class: 'sr-only' }, `${m.name}: logbook`),
    plate(m, machineSpec(m)),
    h('div', { class: 'np-meta' },
      h('span', {}, `${rs.length} ${rs.length === 1 ? 'check' : 'checks'}`),
      h('span', {}, base ? `baseline ${fmtDate(base.at)}${base.rpm ? ` · ${Math.round(base.rpm)} RPM` : ''}` : 'no baseline yet'),
    ),
    h('div', { class: 'row', style: { marginTop: '16px' } },
      h('button', { class: 'primary', onclick: () => { updateSettings({ lastMachineId: m.id }); emitChange(); go('measure'); } }, glyph('check', 20), 'Check this machine'),
    ),
    h('h2', { class: 'section-title' }, 'Logbook'),
    rs.length ? chart : null,
    rs.length ? h('p', { class: 'hint' }, 'The 1× level is measured above background noise, so it stays comparable when the phone is a little closer or further. Dashed line = baseline. Marks: disc healthy, triangle fault, hexagon no comparison.') : null,
    rs.length
      ? h('ol', { class: 'logbook', 'aria-label': 'Checks, newest first' }, ...rows)
      : h('div', { class: 'empty' }, mark('none', 28), h('strong', {}, 'Empty logbook'), h('p', {}, 'Run a check on this machine; every check is written here with its verdict mark.')),
    rs.length ? h('div', { class: 'plate' }, h('div', { class: 'plate-head' }, h('h3', {}, 'Spectrum'), specTitle), spec) : null,
    h('details', { class: 'disclosure' },
      h('summary', {}, 'Edit machine'),
      h('div', { class: 'grid2' },
        h('label', {}, 'Name', name),
        m.type === 'fan' ? h('label', {}, 'Kind of fan', kind) : null,
        m.type === 'fan' ? h('label', {}, 'Blades', blades) : null,
      ),
      h('div', { class: 'row' },
        h('button', {
          class: 'primary',
          onclick: async () => {
            m.name = name.value.trim() || m.name;
            if (m.type === 'fan') {
              m.blades = Math.max(2, Math.min(12, parseInt(blades.value) || m.blades || 3));
              if (kind.value) m.fanKind = kind.value as FanKind;
            }
            await put('machines', m);
            toast('Saved');
            emitChange();
            void renderMachines(root);
          },
        }, 'Save'),
        h('button', {
          class: 'danger',
          onclick: async () => {
            if (!(await sheet({ title: `Delete ${m.name}?`, body: `This removes the machine and all ${rs.length} checks in its logbook. It cannot be undone.`, confirm: 'Delete machine', danger: true }))) return;
            await deleteMachine(m.id);
            openId = null;
            emitChange();
            void renderMachines(root);
          },
        }, glyph('delete', 18), 'Delete machine'),
      ),
    ),
  );

  const pts = (fn: (r: Reading) => number | null): SeriesPoint[] =>
    rs.map((r) => ({ at: r.at, value: fn(r) ?? NaN, baseline: r.id === m.baselineId, kind: markKind(r.verdict) }));
  redraw = () => {
    if (!chart.isConnected) return;
    drawHistory(chart, [
      { name: 'Speed', unit: 'RPM', points: pts((r) => r.rpm) },
      { name: '1× above noise', unit: 'dB', points: pts(oneXRel) },
    ]);
    showSpec(shownSpec);
  };
  requestAnimationFrame(() => redraw?.());
}
