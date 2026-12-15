// End-to-end check of the built app in headless Chromium.
// The fake microphone plays synthetic fan WAVs (from scripts/make-wav.ts), so
// this exercises the real capture → FFT → RPM → verdict path in a browser.
// Usage: npm run build && npx vite-node scripts/make-wav.ts e2e-out && node scripts/e2e.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = resolve('e2e-out');
const SHOTS = resolve('docs/screenshots');
mkdirSync(SHOTS, { recursive: true });
const profile = resolve(OUT, 'profile');
rmSync(profile, { recursive: true, force: true });

// Run Vite through node directly so this works on Windows too (no npx shim).
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', '4317', '--strictPort'], { stdio: 'pipe' });
server.stderr.on('data', (d) => process.stderr.write(d));
process.on('exit', () => server.kill());
await new Promise((r, j) => {
  server.stdout.on('data', (d) => /Local/.test(String(d)) && r());
  server.on('exit', () => j(new Error('vite preview exited (port 4317 busy?)')));
});
const URL = 'http://localhost:4317/';
const errors = [];
let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`);
  if (!ok) failed++;
};

async function open(wav) {
  const ctx = await chromium.launchPersistentContext(profile, {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    permissions: ['microphone', 'camera'],
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`, '--autoplay-policy=no-user-gesture-required'],
  });
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL + '#measure');
  // full-page screenshots: keep the tab bar at the end instead of floating over content
  await page.addStyleTag({ content: '.tabs{position:static} body{padding-bottom:0}' });
  page.on('framenavigated', () => page.addStyleTag({ content: '.tabs{position:static} body{padding-bottom:0}' }).catch(() => {}));
  return { ctx, page };
}

async function runCheck(page) {
  await page.click('button.big');
  await page.waitForFunction(() => !document.querySelector('button.big')?.classList.contains('recording') && document.querySelector('.rpm-value'), null, { timeout: 30000 });
  return {
    rpm: parseFloat(await page.textContent('.rpm-value')),
    verdict: await page.textContent('.verdict h2'),
  };
}

try {
// 1. healthy fan via fake mic → baseline
{
  const { ctx, page } = await open(resolve(OUT, 'synthetic-fan-healthy.wav'));
  await page.fill('.new-machine input', 'E2E table fan (synthetic)');
  await page.selectOption('.new-machine select', 'fan');
  await page.click('.new-machine button[type=submit]');
  const r = await runCheck(page);
  check('live mic: healthy synthetic fan reads ~1218 RPM', Math.abs(r.rpm - 1218) / 1218 < 0.01, `${r.rpm} RPM`);
  check('live mic: no baseline yet', /baseline/i.test(r.verdict), r.verdict);
  const warn = await page.$('.warn');
  check('voice processing reported off', !warn, warn ? await warn.textContent() : 'no warning');
  await page.screenshot({ path: `${SHOTS}/01-first-check.png`, fullPage: true });
  await page.click('text=Save as healthy baseline');
  await page.waitForSelector('button:has-text("Baseline saved")');
  await ctx.close();
}

// 2. coin on blade via fake mic → imbalance
{
  const { ctx, page } = await open(resolve(OUT, 'synthetic-fan-coin.wav'));
  const r = await runCheck(page);
  check('live mic: coin-loaded fan still ~1218 RPM', Math.abs(r.rpm - 1218) / 1218 < 0.01, `${r.rpm} RPM`);
  check('live mic: verdict is imbalance', /imbalance/i.test(r.verdict), r.verdict);
  await page.click('details.numbers summary');
  await page.screenshot({ path: `${SHOTS}/02-coin-imbalance.png`, fullPage: true });

  // A/B: blade-pass check off → 3x speed
  await page.click('.switches label:has-text("Blade-pass check") input');
  await page.waitForTimeout(800);
  const off = parseFloat(await page.textContent('.rpm-value'));
  check('A/B: blade check off reads blade pass (~3654 RPM)', Math.abs(off - 3654) / 3654 < 0.01, `${off} RPM`);
  await page.click('.switches label:has-text("Blade-pass check") input');
  await page.waitForTimeout(800);

  // share report
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Share report')]);
  await dl.saveAs(`${SHOTS}/03-report.png`);
  check('report image downloaded', true, dl.suggestedFilename());

  // test log prefill
  await page.click('text=Add to test log');
  await page.waitForSelector('text=Log a test run');
  const prefilled = await page.inputValue('.grid2 label:has-text("Wobble RPM") input');
  check('test log prefilled with Wobble RPM', Math.abs(parseFloat(prefilled) - 1218) < 15, prefilled);
  await page.fill('.grid2 label:has-text("Condition") input', 'SYNTHETIC e2e: coin on blade');
  await page.fill('.grid2 label:has-text("Ground truth RPM") input', '1218');
  await page.selectOption('.grid2 select', 'yes');
  await page.click('text=Save row');
  await page.waitForSelector('table.summary');
  await page.screenshot({ path: `${SHOTS}/04-test-log.png`, fullPage: true });

  // machines + history
  await page.goto(URL + '#machines');
  await page.click('.machine-card');
  await page.waitForSelector('canvas.history');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/05-machine-history.png`, fullPage: true });

  // synthetic demo mode
  await page.goto(URL + '#measure');
  await page.click('details.demo summary');
  await page.click('text=Synthetic: healthy table fan');
  // The first healthy demo saves a baseline and re-checks against it; demo
  // buttons are ignored until it is done, so wait for the final verdict.
  await page.waitForFunction(() => /healthy/i.test(document.querySelector('.verdict:not(.leaving) h2')?.textContent ?? ''), null, { timeout: 15000 });
  await page.click('text=Synthetic: loose guard');
  await page.waitForFunction(() => /loose/i.test(document.querySelector('.verdict h2')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
  const lv = await page.textContent('.verdict h2');
  check('demo: loose guard → looseness', /loose/i.test(lv), lv);
  await page.click('text=Synthetic: coin taped to one blade');
  await page.waitForFunction(() => /imbalance/i.test(document.querySelector('.verdict:not(.leaving) h2')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
  const cv = await page.textContent('.verdict:not(.leaving) h2');
  check('demo: coin → imbalance', /imbalance/i.test(cv), cv);

  // Tamil
  await page.goto(URL + '#settings');
  await page.selectOption('.form select >> nth=0', 'ta');
  await page.goto(URL + '#measure');
  await page.click('details.demo summary');
  await page.click('text=Synthetic: coin taped to one blade');
  await page.waitForTimeout(1500);
  const tv = await page.textContent('.verdict h2');
  check('Tamil verdict text', /[஀-௿]/.test(tv), tv);
  await page.screenshot({ path: `${SHOTS}/06-tamil.png`, fullPage: true });
  await page.goto(URL + '#settings');
  await page.selectOption('.form select >> nth=0', 'en');

  // Motion Lens with Chrome's fake camera
  await page.goto(URL + '#lens');
  await page.click('button:has-text("Record 6 s")');
  await page.waitForFunction(() => /Processed in/.test(document.querySelector('.view-lens .status')?.textContent ?? ''), null, { timeout: 40000 }).catch(() => {});
  const ls = await page.textContent('.view-lens .status');
  check('Motion Lens records and processes', /Processed in/.test(ls), ls.slice(0, 120));
  await page.screenshot({ path: `${SHOTS}/07-motion-lens.png`, fullPage: true });

  // offline: service worker
  const sw = await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()));
  check('service worker registered', sw);
  await page.waitForTimeout(1500);
  // Real offline test: stop the web server entirely, then reload.
  server.kill();
  await new Promise((r) => setTimeout(r, 800));
  await page.goto(URL + '#measure').catch(() => {});
  const offlineOk = await page.waitForSelector('button.big', { timeout: 5000 }).then(() => true).catch(() => false);
  check('app loads offline', offlineOk);
  await ctx.close();
}

} catch (e) {
  console.error(e.message.split('\n')[0]);
  failed++;
}

check('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
server.kill();
console.log(failed ? `\n${failed} check(s) failed` : '\nall e2e checks passed');
process.exit(failed ? 1 : 0);
