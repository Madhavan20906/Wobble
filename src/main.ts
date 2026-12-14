import './styles.css';
import { state, refreshMachines, onChange, updateSettings } from './app';
import { setLang } from './i18n';
import { h, clear } from './ui/dom';
import { VIEWS, currentView, type View } from './ui/nav';
import { renderMeasure, repaintMeasure } from './ui/measure';
import { renderMachines, repaintMachines } from './ui/machines';
import { renderTestLog } from './ui/testlog';
import { renderLens, stopLens } from './ui/lens';
import { renderSettings } from './ui/settingsView';
import { glyph, brandMark } from './ui/glyphs';
import { onThemeChange, resolvedTheme, setThemePref, THEME_NAMES } from './ui/theme';

const main = document.getElementById('app')!;
const nav = document.getElementById('nav')!;
let current: View | 'kit' | null = null;

function renderNav(active: View | 'kit') {
  clear(nav);
  for (const v of VIEWS) {
    nav.append(
      h('a', { href: `#${v.id}`, 'aria-current': v.id === active ? 'page' : null },
        h('span', { class: 'ico' }, glyph(v.icon, 22)),
        h('span', {}, v.label),
      ),
    );
  }
}

async function route() {
  if (import.meta.env.DEV && location.hash === '#kit') {
    current = 'kit';
    renderNav('kit');
    const view = h('section', { class: 'view view-kit' });
    clear(main).append(view);
    (await import('./ui/kit')).renderKit(view);
    return;
  }
  const v = currentView();
  const changed = v !== current;
  current = v;
  renderNav(v);
  stopLens();
  const view = h('section', { class: `view view-${v}` });
  clear(main).append(view);
  switch (v) {
    case 'measure':
      renderMeasure(view);
      break;
    case 'machines':
      await renderMachines(view);
      break;
    case 'log':
      await renderTestLog(view);
      break;
    case 'lens':
      renderLens(view);
      break;
    case 'settings':
      renderSettings(view);
      break;
  }
  document.title = `Wobble · ${VIEWS.find((x) => x.id === v)!.label}`;
  if (changed) window.scrollTo(0, 0);
}

function repaint() {
  if (current === 'measure') repaintMeasure();
  if (current === 'machines') repaintMachines();
}

onChange(() => {
  if (currentView() === 'settings') void route();
});

window.addEventListener('hashchange', () => void route());
let rz = 0;
window.addEventListener('resize', () => {
  cancelAnimationFrame(rz);
  rz = requestAnimationFrame(repaint);
});

// header: brand, offline chip, theme toggle
const brand = document.getElementById('brand')!;
brand.prepend(brandMark(30));
const toggle = document.getElementById('theme-toggle') as HTMLButtonElement;
function paintToggle() {
  const t = resolvedTheme();
  const next = t === 'dark' ? 'light' : 'dark';
  clear(toggle).append(glyph(t === 'dark' ? 'sun' : 'moon', 24));
  toggle.setAttribute('aria-label', `Switch to ${THEME_NAMES[next]} (${next})`);
  toggle.title = `Switch to ${THEME_NAMES[next]}`;
}
toggle.addEventListener('click', () => {
  const next = resolvedTheme() === 'dark' ? 'light' : 'dark';
  updateSettings({ theme: next });
  setThemePref(next);
});
onThemeChange(() => {
  paintToggle();
  requestAnimationFrame(repaint);
  if (current === 'settings') void route();
});
const offline = document.getElementById('offline')!;
const net = () => (offline.hidden = navigator.onLine);
window.addEventListener('online', net);
window.addEventListener('offline', net);

async function boot() {
  setThemePref(state.settings.theme ?? 'system');
  paintToggle();
  net();
  setLang(state.settings.lang);
  document.getElementById('tagline')!.textContent = 'a stethoscope for machines';
  await refreshMachines();
  await route();
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}
void boot();
