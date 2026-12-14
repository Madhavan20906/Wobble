// Tamil and Devanagari faces load only when that language is chosen (they are precached by the
// service worker with everything else, so they still work offline).
import ta400 from './assets/fonts/noto-sans-tamil-tamil-400-normal.woff2?url';
import ta600 from './assets/fonts/noto-sans-tamil-tamil-600-normal.woff2?url';
import hi400 from './assets/fonts/noto-sans-devanagari-devanagari-400-normal.woff2?url';
import hi600 from './assets/fonts/noto-sans-devanagari-devanagari-600-normal.woff2?url';
import type { Lang } from './i18n';

const loaded = new Set<Lang>();

export function loadScriptFont(lang: Lang): void {
  if (lang === 'en' || loaded.has(lang)) return;
  loaded.add(lang);
  const [w4, w6, range] =
    lang === 'ta'
      ? [ta400, ta600, 'U+0B82-0BFA, U+200C-200D, U+25CC']
      : [hi400, hi600, 'U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20A8, U+20B9, U+25CC, U+A830-A839, U+A8E0-A8FF'];
  const css = [400, 600]
    .map((w, i) => `@font-face{font-family:'Wobble Script';font-weight:${w};font-display:swap;src:url('${i ? w6 : w4}') format('woff2');unicode-range:${range};}`)
    .join('');
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
}
