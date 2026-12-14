import { state } from '../app';
import { all, del, put, uid, type TestLogEntry } from '../store/db';
import { h, clear, toast, csvEscape, fmtDate, sheet } from './dom';
import { download } from './report';
import { glyph, mark } from './glyphs';

let prefill: Partial<TestLogEntry> | null = null;
export function prefillTestLog(p: Partial<TestLogEntry>) {
  prefill = p;
}

export function errorPct(e: Pick<TestLogEntry, 'groundTruthRpm' | 'wobbleRpm'>): number | null {
  if (!e.groundTruthRpm || e.wobbleRpm == null) return null;
  return ((e.wobbleRpm - e.groundTruthRpm) / e.groundTruthRpm) * 100;
}

/** RPM from a slow-motion clip: frames per revolution at a given frame rate. */
export function slowMoRpm(fps: number, framesPerRev: number): number {
  return (60 * fps) / framesPerRev;
}

export function summarize(entries: TestLogEntry[]) {
  const by = new Map<string, TestLogEntry[]>();
  for (const e of entries) by.set(e.build, [...(by.get(e.build) ?? []), e]);
  return [...by.entries()].map(([build, list]) => {
    const errs = list.map(errorPct).filter((x): x is number => x != null).map(Math.abs);
    const judged = list.filter((e) => e.verdictCorrect !== 'n/a');
    return {
      build,
      runs: list.length,
      meanAbsErr: errs.length ? errs.reduce((a, b) => a + b, 0) / errs.length : null,
      maxAbsErr: errs.length ? Math.max(...errs) : null,
      verdictOk: judged.filter((e) => e.verdictCorrect === 'yes').length,
      verdictJudged: judged.length,
    };
  });
}

export function toCsv(entries: TestLogEntry[]): string {
  const head = ['#', 'build', 'date', 'machine', 'condition', 'ground_truth_rpm', 'wobble_rpm', 'error_pct', 'verdict', 'verdict_correct', 'change_next'];
  const rows = entries.map((e, i) =>
    [i + 1, e.build, new Date(e.at).toISOString(), e.machine, e.condition, e.groundTruthRpm ?? '', e.wobbleRpm ?? '', errorPct(e)?.toFixed(2) ?? '', e.verdict, e.verdictCorrect, e.changeNext]
      .map(csvEscape)
      .join(','),
  );
  return [head.join(','), ...rows].join('\n');
}

export function toMarkdown(entries: TestLogEntry[]): string {
  const esc = (s: unknown) => String(s ?? '').replace(/\|/g, '\\|');
  const lines = [
    '| # | Version | Machine and condition | Ground truth RPM | Wobble RPM | Error | Verdict correct? | What I changed next |',
    '|---|---|---|---|---|---|---|---|',
    ...entries.map((e, i) => {
      const err = errorPct(e);
      return `| ${i + 1} | ${esc(e.build)} | ${esc(e.machine)}${e.condition ? `, ${esc(e.condition)}` : ''} | ${e.groundTruthRpm ?? ''} | ${e.wobbleRpm ?? ''} | ${err == null ? '' : `${err >= 0 ? '+' : ''}${err.toFixed(1)} %`} | ${esc(e.verdictCorrect)} (${esc(e.verdict)}) | ${esc(e.changeNext)} |`;
    }),
  ];
  return lines.join('\n');
}

const pct = (v: number | null) => (v == null ? '—' : `${v.toFixed(1)} %`);

function beforeAfter(summary: ReturnType<typeof summarize>): HTMLElement {
  const first = summary[0];
  const last = summary[summary.length - 1];
  const side = (s: typeof first, caption: string) =>
    h('div', { class: 'side' },
      h('span', { class: 'build-tab' }, s.build),
      h('span', { class: 'figure' }, pct(s.meanAbsErr)),
      h('span', { class: 'label' }, caption),
      h('span', { class: 'hint' }, `${s.runs} ${s.runs === 1 ? 'run' : 'runs'} · verdicts ${s.verdictJudged ? `${s.verdictOk}/${s.verdictJudged}` : '—'}`),
    );
  if (summary.length < 2) {
    return h('div', { class: 'ba', style: { gridTemplateColumns: '1fr' }, 'aria-label': 'Accuracy so far' },
      side(first, 'mean speed error'),
    );
  }
  return h('div', { class: 'ba', 'aria-label': `Before and after: build ${first.build} ${pct(first.meanAbsErr)} to build ${last.build} ${pct(last.meanAbsErr)} mean speed error` },
    side(first, 'before · mean error'),
    h('span', { class: 'arrow', 'aria-hidden': 'true' }, glyph('arrow', 36)),
    side(last, 'after · mean error'),
  );
}

export async function renderTestLog(root: HTMLElement): Promise<void> {
  clear(root);
  const entries = (await all<TestLogEntry>('testlog')).sort((a, b) => a.at - b.at);
  const p = prefill ?? {};
  prefill = null;

  // Ground-truth helper
  const fps = h('input', { type: 'number', value: '240', min: '1', inputmode: 'decimal' }) as HTMLInputElement;
  const frames = h('input', { type: 'number', placeholder: 'e.g. 11.8', min: '1', step: 'any', inputmode: 'decimal' }) as HTMLInputElement;
  const gtOut = h('output', { class: 'gt-out', 'aria-live': 'polite' }, '— RPM');
  const gtCalc = () => {
    const f = parseFloat(fps.value);
    const n = parseFloat(frames.value);
    gtOut.textContent = f > 0 && n > 0 ? `${slowMoRpm(f, n).toFixed(1)} RPM` : '— RPM';
  };
  fps.oninput = gtCalc;
  frames.oninput = gtCalc;

  const f = {
    build: h('input', { value: p.build ?? state.settings.buildLabel, size: 4 }) as HTMLInputElement,
    machine: h('input', { value: p.machine ?? '', placeholder: 'Table fan, 3 blades' }) as HTMLInputElement,
    condition: h('input', { value: p.condition ?? '', placeholder: 'speed 3, coin on blade 1' }) as HTMLInputElement,
    gt: h('input', { type: 'number', step: 'any', value: p.groundTruthRpm ?? '', inputmode: 'decimal' }) as HTMLInputElement,
    wob: h('input', { type: 'number', step: 'any', value: p.wobbleRpm ?? '', inputmode: 'decimal' }) as HTMLInputElement,
    verdict: h('input', { value: p.verdict ?? '' }) as HTMLInputElement,
    correct: h('select', {}, h('option', { value: 'n/a' }, 'not judged'), h('option', { value: 'yes' }, 'yes'), h('option', { value: 'no' }, 'no')) as HTMLSelectElement,
    change: h('textarea', { rows: 2, placeholder: 'What did this run teach you? What will you change?' }) as HTMLTextAreaElement,
  };
  const useGt = h('button', {
    type: 'button',
    class: 'small',
    onclick: () => {
      const v = parseFloat(fps.value) > 0 && parseFloat(frames.value) > 0 ? slowMoRpm(parseFloat(fps.value), parseFloat(frames.value)) : NaN;
      if (Number.isFinite(v)) f.gt.value = v.toFixed(1);
    },
  }, 'Use as ground truth');

  const form = h(
    'form',
    {
      class: 'form-card',
      onsubmit: async (e: Event) => {
        e.preventDefault();
        const entry: TestLogEntry = {
          id: uid(),
          at: Date.now(),
          build: f.build.value.trim() || state.settings.buildLabel,
          machine: f.machine.value.trim(),
          condition: f.condition.value.trim(),
          groundTruthRpm: f.gt.value ? parseFloat(f.gt.value) : null,
          wobbleRpm: f.wob.value ? parseFloat(f.wob.value) : null,
          verdict: f.verdict.value.trim(),
          verdictCorrect: f.correct.value as TestLogEntry['verdictCorrect'],
          changeNext: f.change.value.trim(),
          readingId: p.readingId,
        };
        await put('testlog', entry);
        toast('Logged');
        void renderTestLog(root);
      },
    },
    h('h2', {}, 'Log a test run'),
    h('p', { class: 'hint' }, 'Real runs only. Every number here can end up in the submission.'),
    h('div', { class: 'grid2' },
      h('label', {}, 'Build', f.build),
      h('label', {}, 'Machine', f.machine),
      h('label', {}, 'Condition', f.condition),
      h('label', {}, 'Ground truth RPM', f.gt),
      h('label', {}, 'Wobble RPM', f.wob),
      h('label', {}, 'Wobble verdict', f.verdict),
      h('label', {}, 'Verdict correct?', f.correct),
    ),
    h('label', {}, 'What you changed next', f.change),
    h('div', { class: 'row', style: { marginTop: '16px' } }, h('button', { type: 'submit', class: 'primary' }, 'Save row')),
  );

  const helper = h(
    'details',
    { class: 'disclosure', open: !!p.readingId },
    h('summary', {}, 'Ground truth from a slow-motion clip'),
    h('p', { class: 'hint' }, 'Tape a marker on the rotor, film it in slow motion, step through the frames and count how many frames one full turn takes. RPM = 60 × fps ÷ frames per turn. Count several turns and divide, for accuracy.'),
    h('div', { class: 'grid2' }, h('label', {}, 'Camera fps', fps), h('label', {}, 'Frames per turn', frames)),
    h('div', { class: 'row' }, gtOut, useGt),
  );

  const summary = summarize(entries);
  const sumTable = h(
    'table',
    { class: 'summary' },
    h('caption', { class: 'sr-only' }, 'Summary by build'),
    h('thead', {}, h('tr', {}, h('th', {}, 'Build'), h('th', { class: 'n' }, 'Runs'), h('th', { class: 'n' }, 'Mean error'), h('th', { class: 'n' }, 'Worst'), h('th', { class: 'n', title: 'Verdicts judged right' }, 'Right'))),
    h('tbody', {},
      ...summary.map((s) =>
        h('tr', {},
          h('td', {}, h('span', { class: 'build-tab', style: { fontSize: '14px' } }, s.build)),
          h('td', { class: 'n' }, s.runs),
          h('td', { class: 'n' }, pct(s.meanAbsErr)),
          h('td', { class: 'n' }, pct(s.maxAbsErr)),
          h('td', { class: 'n' }, s.verdictJudged ? `${s.verdictOk}/${s.verdictJudged}` : '—'),
        ),
      ),
    ),
  );

  const table = h(
    'table',
    { class: 'log' },
    h('caption', { class: 'sr-only' }, 'Every test run'),
    h('thead', {}, h('tr', {}, ...['#', 'Build', 'Machine / condition', 'Truth', 'Wobble', 'Error', 'Verdict', 'Changed next', ''].map((x, i) => h('th', { class: i >= 3 && i <= 5 ? 'n' : '' }, x)))),
    h('tbody', {},
      ...entries.map((e, i) => {
        const err = errorPct(e);
        return h('tr', {},
          h('td', {}, i + 1),
          h('td', {}, e.build),
          h('td', {}, e.machine, e.condition ? h('div', { class: 'hint' }, e.condition) : null, h('div', { class: 'hint' }, fmtDate(e.at))),
          h('td', { class: 'n' }, e.groundTruthRpm ?? '—'),
          h('td', { class: 'n' }, e.wobbleRpm ?? '—'),
          h('td', { class: `n${err != null && Math.abs(err) > 5 ? ' bad' : ''}` }, err == null ? '—' : `${err >= 0 ? '+' : ''}${err.toFixed(1)} %`),
          h('td', {}, e.verdictCorrect === 'yes' ? mark('ok', 16, 'verdict right') : e.verdictCorrect === 'no' ? mark('fault', 16, 'verdict wrong') : null, ` ${e.verdict}`),
          h('td', {}, e.changeNext),
          h('td', {}, h('button', {
            class: 'small quiet',
            'aria-label': `Delete row ${i + 1}`,
            onclick: async () => {
              if (!(await sheet({ title: `Delete row ${i + 1}?`, body: 'The row is removed from the ledger and its summaries.', confirm: 'Delete row', danger: true }))) return;
              await del('testlog', e.id);
              void renderTestLog(root);
            },
          }, glyph('delete', 18))),
        );
      }),
    ),
  );

  root.append(
    h('h1', { class: 'page-title' }, 'Test ledger'),
    h('p', { class: 'hint' }, `Current build label: ${state.settings.buildLabel}. Bump it in Settings after each fix (v1 → v2 → v3) to see before → after.`),
    ...(entries.length
      ? [beforeAfter(summary), h('div', { class: 'scroll' }, sumTable), h('h3', {}, 'Every run'), h('div', { class: 'scroll' }, table),
         h('div', { class: 'row', style: { marginTop: '12px' } },
           h('button', { class: 'small', onclick: () => download(new Blob([toCsv(entries)], { type: 'text/csv' }), 'wobble-test-log.csv') }, glyph('download', 18), 'Export CSV'),
           h('button', { class: 'small', onclick: () => download(new Blob([toMarkdown(entries)], { type: 'text/markdown' }), 'wobble-test-log.md') }, glyph('download', 18), 'Export Markdown'),
         )]
      : [h('div', { class: 'empty' }, mark('none', 28), h('strong', {}, 'The ledger is empty'), h('p', {}, 'Log real runs only: ground truth from a slow-motion clip, Wobble’s reading, whether the verdict was right, and what you changed next.'))]),
    helper,
    form,
  );
  if (p.readingId || p.wobbleRpm != null) requestAnimationFrame(() => { form.scrollIntoView({ block: 'start' }); f.gt.focus({ preventScroll: true }); });
}
