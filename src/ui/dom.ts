type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, unknown>;

/** Minimal hyperscript helper. on* attributes become listeners. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k in el && typeof v !== 'string') (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

export function clear(el: HTMLElement): HTMLElement {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

let toastTimer = 0;
export function toast(msg: string, ms = 2600): void {
  let el = document.getElementById('toast');
  if (!el) {
    el = h('div', { id: 'toast', 'aria-hidden': 'true' });
    document.body.append(el);
  }
  el.textContent = msg;
  announce(msg); // screen readers hear it via the persistent live region
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el!.classList.remove('show'), ms);
}

export function fmtDb(v: number | null | undefined, signed = true): string {
  if (v == null || !Number.isFinite(v)) return '—';
  return `${signed && v >= 0 ? '+' : ''}${v.toFixed(1)} dB`;
}

export function fmtDate(t: number): string {
  return new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function csvEscape(v: unknown): string {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** append() that skips null / false children. */
export function appendAll(el: HTMLElement, ...children: Child[]): void {
  for (const c of children) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
}

/** Polite live region: announces the RPM and verdict to screen readers. */
export function announce(msg: string): void {
  let el = document.getElementById('announce');
  if (!el) {
    el = h('div', { id: 'announce', class: 'sr-only', 'aria-live': 'polite', role: 'status' });
    document.body.append(el);
  }
  el.textContent = '';
  window.setTimeout(() => (el!.textContent = msg), 60);
}

/** Bottom sheet (native <dialog>) for confirmations and short text input. */
export function sheet(opts: { title: string; body?: string; confirm: string; danger?: boolean; input?: { label: string; value: string } }): Promise<string | null> {
  return new Promise((resolve) => {
    const input = opts.input ? (h('input', { value: opts.input.value, autocomplete: 'off' }) as HTMLInputElement) : null;
    const dlg = h('dialog', { class: 'sheet', 'aria-labelledby': 'sheet-title' }) as HTMLDialogElement;
    const form = h('form', { method: 'dialog' },
      h('h2', { id: 'sheet-title' }, opts.title),
      opts.body ? h('p', {}, opts.body) : null,
      input ? h('label', {}, opts.input!.label, input) : null,
      h('div', { class: 'row' },
        h('button', { type: 'button', onclick: () => dlg.close('') }, 'Cancel'),
        h('button', { type: 'submit', value: 'ok', class: opts.danger ? 'danger' : 'primary' }, opts.confirm),
      ),
    );
    dlg.append(form);
    dlg.addEventListener('close', () => {
      const ok = dlg.returnValue === 'ok';
      dlg.remove();
      resolve(ok ? (input ? input.value.trim() : 'ok') : null);
    });
    document.body.append(dlg);
    dlg.showModal();
    (input ?? form.querySelector<HTMLButtonElement>('button[type=submit]'))?.focus();
  });
}

/** One short vibration when a result lands, where supported and allowed. */
export function buzz(enabled: boolean): void {
  if (enabled && 'vibrate' in navigator) {
    try {
      navigator.vibrate(15);
    } catch {
      /* not allowed without a gesture on some browsers */
    }
  }
}

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Simple rAF tween 0→1 with the settle easing; instant under reduced motion. */
export function tween(ms: number, step: (p: number) => void): Promise<void> {
  return new Promise((resolve) => {
    if (reducedMotion() || ms <= 0) {
      step(1);
      resolve();
      return;
    }
    const t0 = performance.now();
    const ease = (x: number) => 1 - Math.pow(1 - x, 3);
    const frame = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      step(ease(p));
      if (p < 1) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
}
