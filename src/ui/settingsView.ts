import { state, updateSettings, emitChange } from '../app';
import { LANGS, setLang, type Lang } from '../i18n';
import { all, clearAll } from '../store/db';
import { h, clear, toast } from './dom';
import { download } from './report';

export function renderSettings(root: HTMLElement): void {
  clear(root);
  const s = state.settings;
  const num = (value: number, min: number, max: number, step: number, set: (v: number) => void) =>
    h('input', {
      type: 'number',
      value: String(value),
      min: String(min),
      max: String(max),
      step: String(step),
      inputmode: 'decimal',
      onchange: (e: Event) => {
        const v = parseFloat((e.target as HTMLInputElement).value);
        if (Number.isFinite(v)) set(Math.max(min, Math.min(max, v)));
      },
    });
  const check = (on: boolean, set: (v: boolean) => void) =>
    h('input', { type: 'checkbox', checked: on, onchange: (e: Event) => set((e.target as HTMLInputElement).checked) });

  root.append(
    h('h2', {}, 'Settings'),
    h('div', { class: 'card form' },
      h('label', {}, 'Language (verdicts) ',
        h('select', {
          onchange: (e: Event) => {
            const l = (e.target as HTMLSelectElement).value as Lang;
            updateSettings({ lang: l });
            setLang(l);
            emitChange();
          },
        }, ...LANGS.map((l) => h('option', { value: l.id, selected: s.lang === l.id }, l.label))),
      ),
      h('label', {}, 'Mains frequency ',
        h('select', { onchange: (e: Event) => updateSettings({ mainsHz: parseInt((e.target as HTMLSelectElement).value) as 50 | 60 }) },
          h('option', { value: '50', selected: s.mainsHz === 50 }, '50 Hz (India, Europe, most of Asia)'),
          h('option', { value: '60', selected: s.mainsHz === 60 }, '60 Hz (Americas, parts of Japan)'),
        ),
      ),
      h('label', {}, 'Verdict threshold (dB) ', num(s.threshold, 2, 20, 0.5, (v) => updateSettings({ threshold: v }))),
      h('p', { class: 'hint' }, 'How much a vibration component must rise over the baseline before Wobble calls it a fault. 6 dB (2× amplitude) is the usual rule of thumb; tune it from your own test log.'),
      h('label', {}, 'Recording length (s) ', num(s.seconds, 3, 20, 1, (v) => updateSettings({ seconds: Math.round(v) }))),
      h('label', {}, 'Build label for the test log ',
        h('input', { value: s.buildLabel, size: 6, onchange: (e: Event) => updateSettings({ buildLabel: (e.target as HTMLInputElement).value.trim() || 'v1' }) }),
      ),
      h('p', { class: 'hint' }, 'Bump this (v1 → v2 → v3) after each fix, so the test log shows before/after.'),
      h('h3', {}, 'Analysis switches (for A/B tests)'),
      h('label', { class: 'toggle' }, check(s.mainsRejection, (v) => updateSettings({ mainsRejection: v })), ' Mains-hum rejection'),
      h('label', { class: 'toggle' }, check(s.bladeCheck, (v) => updateSettings({ bladeCheck: v })), ' Fan blade-pass check'),
      h('p', { class: 'hint' }, 'Turn one off and re-analyze the same recording to show what the fix does.'),
    ),
    h('div', { class: 'card' },
      h('h3', {}, 'Your data'),
      h('p', { class: 'hint' }, 'Everything stays on this phone (IndexedDB). Nothing is uploaded.'),
      h('div', { class: 'row wrap' },
        h('button', {
          onclick: async () => {
            const data = {
              exportedAt: new Date().toISOString(),
              machines: await all('machines'),
              readings: await all('readings'),
              testlog: await all('testlog'),
            };
            download(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), 'wobble-data.json');
          },
        }, 'Export all (JSON)'),
        h('button', {
          class: 'danger',
          onclick: async () => {
            if (!confirm('Delete all machines, checks, test log and samples on this phone?')) return;
            await clearAll();
            updateSettings({ lastMachineId: null });
            state.analysis = null;
            toast('All data deleted');
            emitChange();
          },
        }, 'Delete everything'),
      ),
    ),
    h('div', { class: 'card' },
      h('h3', {}, 'Install'),
      h('p', {}, 'Android Chrome: menu ⋮ → “Add to Home screen”. iPhone Safari: Share → “Add to Home Screen”. Wobble then works offline.'),
      h('h3', {}, 'About'),
      h('p', {}, 'Wobble: a stethoscope for machines. Spectrum analysis runs entirely on the phone: Welch-averaged 32k FFT, harmonic comb search with 50 Hz mains rejection, blade-pass check for fans, rule-based verdicts compared with a saved baseline.'),
      h('p', { class: 'hint' }, `Build ${s.buildLabel} · app ${__APP_VERSION__}`),
    ),
  );
}
