import { state, updateSettings, emitChange } from '../app';
import { LANGS, setLang, type Lang } from '../i18n';
import { all, clearAll } from '../store/db';
import { h, clear, toast, sheet } from './dom';
import { download } from './report';
import { setThemePref, type ThemePref } from './theme';
import { glyph } from './glyphs';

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
  const sw = (label: string, on: boolean, set: (v: boolean) => void) =>
    h('label', { class: 'switch' }, h('span', {}, label), h('input', { type: 'checkbox', role: 'switch', checked: on, onchange: (e: Event) => set((e.target as HTMLInputElement).checked) }));

  root.append(
    h('h1', { class: 'page-title' }, 'Settings'),
    h('section', { class: 'settings-group form' },
      h('h2', {}, 'Reading'),
      h('label', {}, 'Language for verdicts',
        h('select', {
          onchange: (e: Event) => {
            const l = (e.target as HTMLSelectElement).value as Lang;
            updateSettings({ lang: l });
            setLang(l);
            emitChange();
          },
        }, ...LANGS.map((l) => h('option', { value: l.id, selected: s.lang === l.id, lang: l.id }, l.label))),
      ),
      h('p', { class: 'hint' }, 'Tamil and Hindi verdicts show the English title underneath. They were drafted for Wobble and still need a native speaker’s review.'),
      h('label', {}, 'Display',
        h('select', {
          onchange: (e: Event) => {
            const v = (e.target as HTMLSelectElement).value as ThemePref;
            updateSettings({ theme: v });
            setThemePref(v);
          },
        },
          h('option', { value: 'system', selected: s.theme === 'system' }, 'Follow this phone'),
          h('option', { value: 'light', selected: s.theme === 'light' }, 'Shop floor (light, for bright rooms)'),
          h('option', { value: 'dark', selected: s.theme === 'dark' }, 'Night shift (dark)'),
        ),
      ),
      sw('Vibrate once when a result lands', s.haptics, (v) => updateSettings({ haptics: v })),
    ),
    h('section', { class: 'settings-group form' },
      h('h2', {}, 'Measuring'),
      h('label', {}, 'Mains frequency',
        h('select', { onchange: (e: Event) => updateSettings({ mainsHz: parseInt((e.target as HTMLSelectElement).value) as 50 | 60 }) },
          h('option', { value: '50', selected: s.mainsHz === 50 }, '50 Hz (India, Europe, most of Asia)'),
          h('option', { value: '60', selected: s.mainsHz === 60 }, '60 Hz (Americas, parts of Japan)'),
        ),
      ),
      h('label', {}, 'Verdict threshold (dB)', num(s.threshold, 2, 20, 0.5, (v) => updateSettings({ threshold: v }))),
      h('p', { class: 'hint' }, 'How far a vibration component must rise over the baseline before Wobble calls it a fault. 6 dB (2× amplitude) is the usual rule of thumb; tune it from your test ledger.'),
      h('label', {}, 'Recording length (s)', num(s.seconds, 3, 20, 1, (v) => updateSettings({ seconds: Math.round(v) }))),
      h('label', {}, 'Build label for the test ledger',
        h('input', { value: s.buildLabel, size: 6, onchange: (e: Event) => updateSettings({ buildLabel: (e.target as HTMLInputElement).value.trim() || 'v1' }) }),
      ),
      h('p', { class: 'hint' }, 'Bump this (v1 → v2 → v3) after each fix, so the ledger shows before → after.'),
    ),
    h('section', { class: 'settings-group form' },
      h('h2', {}, 'Analysis switches'),
      h('p', { class: 'hint' }, 'For A/B tests: turn one off and re-analyze the same recording to show what the fix does.'),
      sw('Mains-hum rejection', s.mainsRejection, (v) => updateSettings({ mainsRejection: v })),
      sw('Fan blade-pass check', s.bladeCheck, (v) => updateSettings({ bladeCheck: v })),
    ),
    h('section', { class: 'settings-group' },
      h('h2', {}, 'Your data'),
      h('p', { class: 'hint' }, 'Everything stays on this phone (IndexedDB). Nothing is uploaded.'),
      h('div', { class: 'row' },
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
        }, glyph('download', 20), 'Export all (JSON)'),
        h('button', {
          class: 'danger',
          onclick: async () => {
            if (!(await sheet({ title: 'Delete everything?', body: 'All machines, checks, the test ledger and saved samples on this phone are removed. This cannot be undone.', confirm: 'Delete everything', danger: true }))) return;
            await clearAll();
            updateSettings({ lastMachineId: null });
            state.analysis = null;
            toast('All data deleted');
            emitChange();
          },
        }, glyph('delete', 20), 'Delete everything'),
      ),
    ),
    h('section', { class: 'settings-group' },
      h('h2', {}, 'Install'),
      h('p', {}, 'Android Chrome: menu ⋮ → “Add to Home screen”. iPhone Safari: Share → “Add to Home Screen”. Wobble then works offline.'),
      h('h2', {}, 'About'),
      h('p', {}, 'Wobble: a stethoscope for machines. All analysis runs on the phone: Welch-averaged 32k FFT, a harmonic comb search with mains-hum rejection, a blade-pass check for fans, and rule-of-thumb verdicts compared with a saved healthy baseline. Not a certified instrument.'),
      h('p', { class: 'hint mono' }, `Build ${s.buildLabel} · app ${__APP_VERSION__}`),
    ),
  );
}
