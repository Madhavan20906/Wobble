// Screenshot matrix of every screen and key state, for design review.
// Each width × theme runs in a fresh profile; the "microphone" plays synthetic WAVs.
// Usage: npm run build && npx vite-node scripts/make-wav.ts e2e-out && node scripts/shots.mjs [outDir] [widths] [themes]
//   e.g. node scripts/shots.mjs docs/ui-review 390,768,1280 light,dark
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = resolve(process.argv[2] ?? 'docs/ui-review');
const WIDTHS = (process.argv[3] ?? '390,1280').split(',').map(Number);
const THEMES = (process.argv[4] ?? 'light,dark').split(',');
const WAVS = resolve('e2e-out');
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', '4318', '--strictPort'], { stdio: 'pipe' });
process.on('exit', () => server.kill());
await new Promise((r, j) => {
  server.stdout.on('data', (d) => /Local/.test(String(d)) && r());
  server.on('exit', () => j(new Error('vite preview exited (port 4318 busy?)')));
});
const URL = 'http://localhost:4318/';
const errors = [];

async function ctxFor(width, theme, { wav = 'synthetic-fan-healthy.wav', mic = true, init = null } = {}) {
  const profile = resolve(WAVS, `shots-${width}-${theme}-${Math.random().toString(36).slice(2, 7)}`);
  rmSync(profile, { recursive: true, force: true });
  const height = width >= 1000 ? 900 : width >= 700 ? 1024 : 844;
  const ctx = await chromium.launchPersistentContext(profile, {
    viewport: { width, height },
    deviceScaleFactor: 2,
    colorScheme: theme === 'dark' ? 'dark' : 'light',
    permissions: mic ? ['microphone', 'camera'] : [],
    args: mic
      ? ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${resolve(WAVS, wav)}`, '--autoplay-policy=no-user-gesture-required']
      : ['--use-fake-device-for-media-stream', '--deny-permission-prompts'],
  });
  if (init) await ctx.addInitScript(init);
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  page.on('console', (m) => m.type() === 'error' && errors.push(`${width}/${theme}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${width}/${theme}: ${e}`));
  return { ctx, page };
}

async function demo(page, label) {
  await page.evaluate(() => { const d = document.querySelector('details.demo'); if (d) d.open = true; });
  await page.click(`text=${label}`);
}
const settle = (page, ms = 700) => page.waitForTimeout(ms);
async function shot(page, name, width, theme, full = true) {
  await settle(page, 450);
  // full-page shots: let the tab bar and the check control sit in the flow instead of floating mid-page
  const css = full ? await page.addStyleTag({ content: '.tabs{position:static!important}.check-dock{position:static!important}body{padding-bottom:0!important}' }).catch(() => null) : null;
  await page.screenshot({ path: `${OUT}/${name}--${width}-${theme}.png`, fullPage: full });
  if (css) await css.evaluate((n) => n.remove()).catch(() => {});
  console.log('shot', name, width, theme);
}

for (const theme of THEMES) {
  for (const width of WIDTHS) {
    const { ctx, page } = await ctxFor(width, theme);
    await page.goto(URL + '#measure');
    await page.waitForSelector('button.big');
    await shot(page, '01-check-first-run', width, theme);
    await page.fill('.new-machine input', 'Hostel room fan');
    await page.selectOption('.new-machine select', 'fan');
    await page.click('.new-machine button[type=submit]');
    await shot(page, '02-check-ready', width, theme, false);
    await page.click('button.big');
    await page.waitForTimeout(3600);
    await page.screenshot({ path: `${OUT}/03-check-recording--${width}-${theme}.png` });
    await page.waitForFunction(() => !document.querySelector('button.big')?.classList.contains('recording') && document.querySelector('.verdict h2'), null, { timeout: 30000 });
    await settle(page, 900);
    await shot(page, '04-check-no-baseline', width, theme, false);
    await shot(page, '04b-check-no-baseline-full', width, theme);
    // demo: healthy (auto baseline) → coin → loose
    await demo(page, 'Synthetic: healthy table fan');
    await page.waitForSelector('.verdict h2');
    await settle(page, 1200);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, '05-check-healthy', width, theme, false);
    await demo(page, 'Synthetic: coin taped to one blade');
    await page.waitForFunction(() => /imbalance/i.test(document.querySelector('.verdict:not(.leaving) h2')?.textContent ?? ''), null, { timeout: 15000 });
    await settle(page, 1200);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, '06-check-imbalance', width, theme, false);
    await page.click('details.numbers summary');
    await shot(page, '06b-check-imbalance-full', width, theme);
    await demo(page, 'Synthetic: loose guard');
    await page.waitForFunction(() => /loose/i.test(document.querySelector('.verdict:not(.leaving) h2')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
    await settle(page, 1200);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, '07-check-loose', width, theme, false);
    if (width === WIDTHS[0]) {
      const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Share report')]);
      await dl.saveAs(`${OUT}/08-report--${theme}.png`);
      console.log('report', theme);
    }
    // log: empty, then one row
    await page.goto(URL + '#log');
    await settle(page);
    await shot(page, '09-log-empty', width, theme);
    await page.goto(URL + '#measure');
    await page.waitForSelector('text=Add to test log');
    await page.click('text=Add to test log');
    await page.waitForSelector('text=Log a test run');
    await page.fill('.grid2 label:has-text("Condition") input', 'SYNTHETIC: loose guard');
    await page.fill('.grid2 label:has-text("Ground truth RPM") input', '1218');
    await page.selectOption('.grid2 select', 'yes');
    await page.click('text=Save row');
    await page.waitForSelector('table.summary');
    await shot(page, '10-log-rows', width, theme);
    // machines
    await page.goto(URL + '#machines');
    await page.waitForSelector('.machine-card');
    await shot(page, '11-machines', width, theme);
    await page.click('.machine-card >> nth=1');
    await page.waitForSelector('canvas.history');
    await shot(page, '12-machine-logbook', width, theme);
    await page.goto(URL + '#lens');
    await shot(page, '13-lens', width, theme);
    await page.goto(URL + '#settings');
    await shot(page, '14-settings', width, theme);
    // Tamil + Hindi
    for (const lang of ['ta', 'hi']) {
      await page.selectOption('.form select >> nth=0', lang);
      await page.goto(URL + '#measure');
      await demo(page, 'Synthetic: coin taped to one blade');
      await settle(page, 1800);
      await page.evaluate(() => window.scrollTo(0, 0));
      await shot(page, `15-${lang}-imbalance`, width, theme, false);
      await page.goto(URL + '#settings');
    }
    await page.selectOption('.form select >> nth=0', 'en');
    await ctx.close();
  }

  // States that need a special browser: once per theme at phone width.
  const w = WIDTHS[0];
  {
    const { ctx, page } = await ctxFor(w, theme, { wav: 'synthetic-room-quiet.wav' });
    await page.goto(URL + '#measure');
    await page.fill('.new-machine input', 'Workshop motor');
    await page.selectOption('.new-machine select', 'motor');
    await page.click('.new-machine button[type=submit]');
    await page.click('button.big');
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${OUT}/16-recording-quiet--${w}-${theme}.png` });
    await page.waitForFunction(() => document.querySelector('.verdict h2'), null, { timeout: 30000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, '17-no-signal', w, theme, false);
    await page.goto(URL + '#machines');
    await page.waitForSelector('.machine-card');
    await page.click('.machine-card');
    await shot(page, '18-logbook-one-check', w, theme);
    await ctx.setOffline(true);
    await page.goto(URL + '#measure').catch(() => {});
    await shot(page, '19-offline', w, theme, false);
    await ctx.close();
  }
  {
    const { ctx, page } = await ctxFor(w, theme, { init: `navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));` });
    await page.goto(URL + '#measure');
    await page.fill('.new-machine input', 'Hostel room fan');
    await page.click('.new-machine button[type=submit]');
    await page.click('button.big');
    await page.waitForTimeout(1500);
    await shot(page, '20-permission-denied', w, theme, false);
    await page.goto(URL + '#machines');
    await settle(page);
    await ctx.close();
  }
  {
    const { ctx, page } = await ctxFor(w, theme, { init: 'delete window.AudioWorkletNode;' });
    await page.goto(URL + '#measure');
    await settle(page);
    await shot(page, '21-unsupported', w, theme, false);
    await page.goto(URL + '#machines');
    await shot(page, '22-machines-empty', w, theme, false);
    await ctx.close();
  }
  {
    const { ctx, page } = await ctxFor(w, theme, { init: `(() => { const g = MediaStreamTrack.prototype.getSettings; MediaStreamTrack.prototype.getSettings = function () { return { ...g.call(this), echoCancellation: true, noiseSuppression: true }; }; })();` });
    await page.goto(URL + '#measure');
    await page.fill('.new-machine input', 'Hostel room fan');
    await page.click('.new-machine button[type=submit]');
    await page.click('button.big');
    await page.waitForFunction(() => !document.querySelector('button.big')?.classList.contains('recording') && document.querySelector('.verdict h2'), null, { timeout: 30000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, '23-voice-processing-warning', w, theme, false);
    await ctx.close();
  }
}

server.kill();
console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'no console errors');
process.exit(0);
