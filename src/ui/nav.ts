export type View = 'measure' | 'machines' | 'log' | 'lens' | 'settings';
export const VIEWS: { id: View; label: string; icon: string }[] = [
  { id: 'measure', label: 'Check', icon: '◉' },
  { id: 'machines', label: 'Machines', icon: '▤' },
  { id: 'log', label: 'Test log', icon: '✎' },
  { id: 'lens', label: 'Lens', icon: '◎' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
];

export function go(v: View) {
  if (location.hash !== `#${v}`) location.hash = v;
  else window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function currentView(): View {
  const v = location.hash.replace('#', '') as View;
  return VIEWS.some((x) => x.id === v) ? v : 'measure';
}
