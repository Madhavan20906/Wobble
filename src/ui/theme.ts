// Shop floor (light) / Night shift (dark). Follows the system unless the user picks one.
export type ThemePref = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

const META: Record<Theme, string> = { light: '#F1EEE6', dark: '#121211' };
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
let pref: ThemePref = 'system';
const listeners: ((t: Theme) => void)[] = [];

export function resolvedTheme(): Theme {
  return pref === 'system' ? (mq?.matches ? 'dark' : 'light') : pref;
}

function apply() {
  const t = resolvedTheme();
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META[t]);
  listeners.forEach((l) => l(t));
}

export function setThemePref(p: ThemePref): void {
  pref = p;
  apply();
}

export function onThemeChange(l: (t: Theme) => void): void {
  listeners.push(l);
}

mq?.addEventListener?.('change', () => pref === 'system' && apply());

export const THEME_NAMES: Record<Theme, string> = { light: 'Shop floor', dark: 'Night shift' };
