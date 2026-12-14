import { defineConfig, type Plugin } from 'vite';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

function listPublic(dir: string, prefix = ''): string[] {
  const out: string[] = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...listPublic(p, `${prefix}${f}/`));
    else if (!f.endsWith('.md')) out.push(prefix + f);
  }
  return out;
}

/** Emits sw.js with a precache list of every built file, so the app works offline. */
function serviceWorker(): Plugin {
  return {
    name: 'wobble-sw',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const files = ['./', ...Object.keys(bundle).map((f) => `./${f}`), ...listPublic('public').map((f) => `./${f}`)];
      const version = `${pkg.version}-${Date.now().toString(36)}`;
      const sw = readFileSync('src/sw-template.js', 'utf8')
        .replace('__VERSION__', version)
        .replace('__FILES__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw });
    },
  };
}

/** Preload the two faces above the fold (display numerals + body), by their hashed build names. */
function preloadFonts(): Plugin {
  return {
    name: 'wobble-preload-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const files = Object.keys(ctx.bundle ?? {}).filter((f) => /(big-shoulders-display-latin-800|ibm-plex-sans-latin-400)-normal-.*\.woff2$/.test(f));
        return files.map((f) => ({ tag: 'link', attrs: { rel: 'preload', href: `./${f}`, as: 'font', type: 'font/woff2', crossorigin: '' }, injectTo: 'head' as const }));
      },
    },
  };
}

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [serviceWorker(), preloadFonts()],
  build: { target: 'es2020', sourcemap: true },
  test: { environment: 'node' },
} as never);
