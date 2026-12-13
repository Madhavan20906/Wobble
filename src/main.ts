import './styles.css';
import { state, refreshMachines, onChange } from './app';
import { setLang, t } from './i18n';
import { h, clear } from './ui/dom';
import { VIEWS, currentView, type View } from './ui/nav';
import { renderMeasure } from './ui/measure';
import { renderMachines } from './ui/machines';
import { renderTestLog } from './ui/testlog';
import { renderLens, stopLens } from './ui/lens';
import { renderSettings } from './ui/settingsView';

const main = document.getElementById('app')!;
const nav = document.getElementById('nav')!;

function renderNav(active: View) {
  clear(nav);
  for (const v of VIEWS) {
    nav.append(
      h('a', { href: `#${v.id}`, class: v.id === active ? 'on' : '', 'aria-current': v.id === active ? 'page' : null },
        h('span', { class: 'ico', 'aria-hidden': 'true' }, v.icon),
        h('span', {}, v.label),
      ),
    );
  }
}

async function route() {
  const v = currentView();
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
}

onChange(() => {
  const v = currentView();
  if (v === 'settings') void route();
});

window.addEventListener('hashchange', () => void route());
window.addEventListener('resize', () => {
  if (currentView() === 'measure') void route();
});

async function boot() {
  setLang(state.settings.lang);
  await refreshMachines();
  await route();
  document.getElementById('tagline')!.textContent = 'a stethoscope for machines';
  void t;
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}
void boot();
