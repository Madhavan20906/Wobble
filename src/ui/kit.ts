// Dev-only primitives sheet (#kit). Never shipped: main.ts imports it behind import.meta.env.DEV.
import { h } from './dom';
import { glyph, mark, type GlyphName } from './glyphs';
import { Tacho } from './tacho';

const TOKENS = ['--bg', '--surface', '--rule', '--ink', '--ink-2', '--ok', '--fault', '--fault-text', '--hl', '--tag', '--plate'];
const GLYPHS: GlyphName[] = ['check', 'machines', 'log', 'lens', 'settings', 'mic', 'contact', 'share', 'delete', 'chart', 'sun', 'moon', 'plus', 'back', 'download', 'print', 'tick', 'play', 'file', 'camera', 'arrow', 'offline'];

function pane(theme: 'light' | 'dark'): HTMLElement {
  const tacho = new Tacho('fan');
  tacho.settle(1218, { animate: false });
  const weak = new Tacho('motor');
  weak.settle(1440, { weak: true, sync: 1500 });
  return h('div', { class: 'kit-pane', 'data-theme': theme },
    h('h1', { class: 'page-title' }, theme === 'light' ? 'Shop floor' : 'Night shift'),
    h('div', { class: 'kit-row' }, ...TOKENS.map((t) => h('div', { class: 'swatch' }, h('i', { style: { background: `var(${t})` } }), t))),
    h('h3', {}, 'Type'),
    h('div', { class: 'rpm' }, h('span', { class: 'rpm-num' }, '1218'), h('span', { class: 'rpm-unit' }, 'RPM')),
    h('p', {}, 'IBM Plex Sans 16/1.5 body. Calm, exact, workshop-plain.'),
    h('p', { class: 'mono' }, 'IBM Plex Mono · 20.30 Hz · −12.4 dB · 0123456789'),
    h('h3', {}, 'Marks'),
    h('div', { class: 'kit-row' }, mark('ok', 32), 'healthy', mark('fault', 32), 'fault', mark('none', 32), 'no comparison'),
    h('h3', {}, 'Glyphs'),
    h('div', { class: 'kit-row' }, ...GLYPHS.map((g) => h('span', { title: g }, glyph(g, 24)))),
    h('h3', {}, 'Controls'),
    h('div', { class: 'kit-row' }, h('button', { class: 'primary' }, 'Primary'), h('button', {}, 'Secondary'), h('button', { class: 'danger' }, 'Delete'), h('button', { class: 'quiet' }, 'Quiet'), h('button', { disabled: true }, 'Disabled')),
    h('div', { class: 'seg', role: 'radiogroup' }, h('button', { role: 'radio', 'aria-checked': 'true' }, glyph('mic', 20), 'Near'), h('button', { role: 'radio', 'aria-checked': 'false' }, glyph('contact', 20), 'On the machine')),
    h('label', {}, 'Input', h('input', { placeholder: 'e.g. Hostel room fan' })),
    h('label', {}, 'Select', h('select', {}, h('option', {}, 'Fan'), h('option', {}, 'Motor'))),
    h('label', { class: 'switch' }, h('span', {}, 'Switch'), h('input', { type: 'checkbox', role: 'switch', checked: true })),
    h('h3', {}, 'Nameplate'),
    h('div', { class: 'nameplate' }, h('div', { class: 'np-body' }, h('div', { class: 'np-name' }, 'Hostel room fan'), h('div', { class: 'np-spec' }, 'Fan · 3 blades · baseline saved')), h('span', { class: 'np-change' }, 'Change')),
    h('h3', {}, 'Tachometer'),
    h('div', { class: 'kit-row' }, h('div', { style: { width: '260px' } }, tacho.el), h('div', { style: { width: '260px' } }, weak.el)),
    h('h3', {}, 'Tag'),
    h('div', { class: 'tag-slot' },
      h('article', { class: 'verdict grain' },
        h('span', { class: 'eyelet' }),
        h('div', { class: 'tag-head' }, h('span', {}, 'Wobble'), h('span', {}, 'No. KIT01')),
        h('div', { class: 'stamp fault' }, mark('fault', 30), h('span', {}, 'Imbalance')),
        h('h2', {}, 'Heavier on one side (imbalance)'),
        h('p', {}, 'The once-per-turn vibration rose 12.1 dB.'),
      ),
    ),
    h('div', { class: 'notice' }, mark('none', 28), h('h2', {}, 'Notice'), h('p', {}, 'Plain words, one next step.')),
    h('div', { class: 'synthetic' }, h('span', {}, 'Synthetic demo · coin taped to one blade')),
    h('div', { class: 'check-dock', style: { position: 'static' } }, h('button', { class: 'big' }, glyph('mic', 26), 'Check (8 s)')),
  );
}

export function renderKit(root: HTMLElement): void {
  root.append(h('div', { class: 'kit' }, pane('light'), pane('dark')));
}
