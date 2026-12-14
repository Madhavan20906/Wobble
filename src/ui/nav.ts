import type { GlyphName } from './glyphs';

export type View = 'measure' | 'machines' | 'log' | 'lens' | 'settings';
export const VIEWS: { id: View; label: string; icon: GlyphName }[] = [
  { id: 'measure', label: 'Check', icon: 'check' },
  { id: 'machines', label: 'Machines', icon: 'machines' },
  { id: 'log', label: 'Log', icon: 'log' },
  { id: 'lens', label: 'Lens', icon: 'lens' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

export function go(v: View) {
  if (location.hash !== `#${v}`) location.hash = v;
  else window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function currentView(): View {
  const v = location.hash.replace('#', '') as View;
  return VIEWS.some((x) => x.id === v) ? v : 'measure';
}
