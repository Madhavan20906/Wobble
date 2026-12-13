import { state, refreshMachines, updateSettings, emitChange } from '../app';
import { deleteMachine, del, put, readingsFor, type Machine, type Reading } from '../store/db';
import { t } from '../i18n';
import { h, clear, fmtDate, toast } from './dom';
import { drawHistory, drawSpectrum, type SeriesPoint } from './plot';
import { go } from './nav';

let openId: string | null = null;

/** 1× level above the noise floor: insensitive to phone distance, so comparable over time. */
function oneXRel(r: Reading): number {
  const f = r.features ?? r.accFeatures;
  if (!f) return NaN;
  return f.orders['1'] - f.floorDb;
}

export async function renderMachines(root: HTMLElement): Promise<void> {
  clear(root);
  await refreshMachines();
  if (openId && state.machines.some((m) => m.id === openId)) return renderDetail(root, state.machines.find((m) => m.id === openId)!);
  root.append(h('h2', {}, 'Machines'));
  if (!state.machines.length) {
    root.append(h('p', { class: 'hint' }, 'No machines yet. Add one on the Check screen.'), h('button', { onclick: () => go('measure') }, 'Go to Check'));
    return;
  }
  for (const m of state.machines) {
    const rs = await readingsFor(m.id);
    const last = rs[rs.length - 1];
    root.append(
      h(
        'button',
        { class: 'card machine-card', onclick: () => { openId = m.id; void renderMachines(root); } },
        h('strong', {}, m.name),
        h('span', { class: 'hint' }, ` ${m.type}${m.blades ? `, ${m.blades} blades` : ''} · ${rs.length} checks`),
        last ? h('div', {}, `Last: ${last.rpm ? Math.round(last.rpm) + ' RPM' : '—'} · ${t(`v.${last.verdict}.title`)} · ${fmtDate(last.at)}`) : null,
        h('div', { class: 'hint' }, m.baselineId ? 'Baseline saved' : 'No baseline yet'),
      ),
    );
  }
}

async function renderDetail(root: HTMLElement, m: Machine) {
  const rs = await readingsFor(m.id);
  const base = rs.find((r) => r.id === m.baselineId) ?? null;
  const chart = h('canvas', { class: 'history' });
  const spec = h('canvas', { class: 'spectrum small' });
  const name = h('input', { value: m.name }) as HTMLInputElement;
  const blades = h('input', { type: 'number', min: '2', max: '12', value: m.blades ?? '' }) as HTMLInputElement;

  root.append(
    h('button', { class: 'small', onclick: () => { openId = null; void renderMachines(root); } }, '← All machines'),
    h('h2', {}, m.name),
    h('p', { class: 'hint' }, `${m.type}${m.blades ? `, ${m.blades} blades` : ''} · ${rs.length} checks · ${base ? `baseline ${fmtDate(base.at)}` : 'no baseline'}`),
    chart,
    h('p', { class: 'hint' }, '1× level is measured above the background noise, so it stays comparable when the phone is held a little closer or further. Orange = baseline.'),
    spec,
    h('h3', {}, 'Checks'),
    h('div', { class: 'scroll' },
      h('table', { class: 'log' },
        h('tr', {}, ...['When', 'RPM', 'Verdict', 'Mode', 'Build', ''].map((x) => h('th', {}, x))),
        ...rs.slice().reverse().map((r) =>
          h('tr', { class: r.id === m.baselineId ? 'baseline' : '' },
            h('td', {}, fmtDate(r.at), r.note ? h('div', { class: 'hint' }, r.note) : null),
            h('td', {}, r.rpm ? Math.round(r.rpm) : '—', r.confirmedBy2 ? ' ✓✓' : ''),
            h('td', {}, t(`v.${r.verdict}.title`)),
            h('td', {}, r.mode),
            h('td', {}, r.build),
            h('td', {},
              h('button', {
                class: 'small',
                title: 'Show spectrum',
                onclick: () => drawSpectrum(spec, r.spectrum, { maxHz: Math.min(r.spectrum?.maxHz ?? 1000, 2000), baseline: base?.spectrum, title: fmtDate(r.at) }),
              }, '📈'),
              r.id !== m.baselineId && r.rpm
                ? h('button', {
                    class: 'small',
                    onclick: async () => {
                      m.baselineId = r.id;
                      await put('machines', m);
                      toast('Baseline updated');
                      emitChange();
                      void renderMachines(root);
                    },
                  }, 'Set baseline')
                : r.id === m.baselineId ? h('span', { class: 'chip' }, 'baseline') : null,
              h('button', {
                class: 'small',
                onclick: async () => {
                  if (!confirm('Delete this check?')) return;
                  await del('readings', r.id);
                  if (m.baselineId === r.id) {
                    m.baselineId = null;
                    await put('machines', m);
                  }
                  void renderMachines(root);
                },
              }, '✕'),
            ),
          ),
        ),
      ),
    ),
    h('details', { class: 'card' },
      h('summary', {}, 'Edit machine'),
      h('label', {}, 'Name ', name),
      m.type === 'fan' ? h('label', {}, 'Blades ', blades) : null,
      h('div', { class: 'row wrap' },
        h('button', {
          class: 'primary',
          onclick: async () => {
            m.name = name.value.trim() || m.name;
            if (m.type === 'fan') m.blades = Math.max(2, Math.min(12, parseInt(blades.value) || m.blades || 3));
            await put('machines', m);
            toast('Saved');
            emitChange();
            void renderMachines(root);
          },
        }, 'Save'),
        h('button', {
          onclick: () => {
            updateSettings({ lastMachineId: m.id });
            emitChange();
            go('measure');
          },
        }, 'Check this machine'),
        h('button', {
          class: 'danger',
          onclick: async () => {
            if (!confirm(`Delete ${m.name} and all its checks?`)) return;
            await deleteMachine(m.id);
            openId = null;
            emitChange();
            void renderMachines(root);
          },
        }, 'Delete machine'),
      ),
    ),
  );

  const pts = (fn: (r: Reading) => number | null): SeriesPoint[] =>
    rs.map((r) => ({ at: r.at, value: fn(r) ?? NaN, baseline: r.id === m.baselineId }));
  requestAnimationFrame(() => {
    drawHistory(chart, [
      { name: 'Speed', color: '#4fd1c5', unit: 'RPM', points: pts((r) => r.rpm) },
      { name: '1× vibration above noise', color: '#f687b3', unit: 'dB', points: pts(oneXRel) },
    ]);
    const latest = rs[rs.length - 1];
    if (latest) drawSpectrum(spec, latest.spectrum, { maxHz: Math.min(latest.spectrum?.maxHz ?? 1000, 2000), baseline: base && base.id !== latest.id ? base.spectrum : null, title: 'latest' });
  });
}
