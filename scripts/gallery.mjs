// Devpost gallery: 1500×1000 frames + a 640×360 thumbnail, composed from real screenshots of the
// built app. Every result here comes from the labelled SYNTHETIC demo (or the fake-mic synthetic
// WAV); the captions say so. The before → after ledger is a real A/B on one synthetic recording
// (blade-pass check off = v1, on = v2), not invented numbers.
// Usage: npm run build && npx vite-node scripts/make-wav.ts e2e-out && node scripts/gallery.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = resolve('docs/gallery');
const RAW = resolve('e2e-out/gallery-raw');
mkdirSync(OUT, { recursive: true });
mkdirSync(RAW, { recursive: true });
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', '4320', '--strictPort'], { stdio: 'pipe' });
process.on('exit', () => server.kill());
await new Promise((r) => server.stdout.on('data', (d) => /Local/.test(String(d)) && r()));
const URL = 'http://localhost:4320/';
const wav = resolve('e2e-out/synthetic-fan-healthy.wav');

async function browser(theme, width = 390, height = 844) {
  const profile = resolve('e2e-out', `gallery-${theme}-${width}`);
  rmSync(profile, { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(profile, {
    viewport: { width, height },
    deviceScaleFactor: 2,
    colorScheme: theme,
    permissions: ['microphone'],
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`],
  });
  const page = ctx.pages()[0];
  await page.goto(URL + '#measure');
  // hide toasts in gallery frames
  await page.addStyleTag({ content: '#toast{display:none!important}' });
  page.on('framenavigated', () => page.addStyleTag({ content: '#toast{display:none!important}' }).catch(() => {}));
  return { ctx, page };
}
const demo = async (page, label) => {
  await page.evaluate(() => { const d = document.querySelector('details.demo'); if (d) d.open = true; });
  await page.click(`text=${label}`);
  await page.waitForTimeout(1600);
};
const top = (page) => page.evaluate(() => window.scrollTo(0, 0));
const scrollTo = (page, sel, block = 'start') => page.evaluate(([s, b]) => document.querySelector(s)?.scrollIntoView({ block: b }), [sel, block]);

// --- light, phone ---
{
  const { ctx, page } = await browser('light');
  await page.fill('.new-machine input', 'Synthetic fan');
  await page.click('.new-machine button[type=submit]');
  await page.waitForSelector('.nameplate');
  await page.click('button.big');
  await page.waitForTimeout(4200);
  await page.screenshot({ path: `${RAW}/recording.png` });
  await page.waitForFunction(() => !document.querySelector('button.big')?.classList.contains('recording') && document.querySelector('.verdict h2'), null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  await page.click('text=Save as healthy baseline');
  await page.waitForTimeout(1500);
  await top(page);
  await page.screenshot({ path: `${RAW}/healthy.png` });
  await scrollTo(page, '.tag-slot', 'center');
  await page.screenshot({ path: `${RAW}/healthy-tag.png` });
  // coin moment on the demo fan
  await demo(page, 'Synthetic: healthy table fan');
  await demo(page, 'Synthetic: coin taped to one blade');
  await top(page);
  await page.screenshot({ path: `${RAW}/coin.png` });
  await scrollTo(page, '.tag-slot', 'start');
  await page.screenshot({ path: `${RAW}/coin-tag.png` });
  await scrollTo(page, '.plate', 'center');
  await page.screenshot({ path: `${RAW}/coin-plate.png` });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Share report')]);
  await dl.saveAs(`${RAW}/jobcard.png`);
  // ledger: real A/B on this synthetic recording
  await page.evaluate(() => { const d = document.querySelector('details.numbers'); if (d) d.open = true; });
  await page.click('.switches label:has-text("Blade-pass check") input');
  await page.waitForTimeout(900);
  await page.click('text=Add to test log');
  await page.waitForSelector('text=Log a test run');
  await page.fill('.grid2 label:has-text("Build") input', 'v1');
  await page.fill('.grid2 label:has-text("Condition") input', 'SYNTHETIC A/B: blade-pass check OFF');
  await page.fill('.grid2 label:has-text("Ground truth RPM") input', '1218');
  await page.selectOption('.grid2 select', 'yes');
  await page.fill('textarea', 'Read blade pass as speed. Turn the blade-pass check on.');
  await page.click('text=Save row');
  await page.waitForTimeout(600);
  await page.goto(URL + '#measure');
  await page.waitForTimeout(600);
  await page.evaluate(() => { const d = document.querySelector('details.numbers'); if (d) d.open = true; });
  await page.click('.switches label:has-text("Blade-pass check") input');
  await page.waitForTimeout(900);
  await page.click('text=Add to test log');
  await page.waitForSelector('text=Log a test run');
  await page.fill('.grid2 label:has-text("Build") input', 'v2');
  await page.fill('.grid2 label:has-text("Condition") input', 'SYNTHETIC A/B: blade-pass check ON');
  await page.fill('.grid2 label:has-text("Ground truth RPM") input', '1218');
  await page.selectOption('.grid2 select', 'yes');
  await page.click('text=Save row');
  await page.waitForTimeout(800);
  await top(page);
  await page.screenshot({ path: `${RAW}/ledger.png` });
  await page.goto(URL + '#machines');
  await page.waitForSelector('.machine-card');
  await page.screenshot({ path: `${RAW}/machines.png` });
  await page.click('.machine-card >> nth=1');
  await page.waitForSelector('canvas.history');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${RAW}/logbook.png` });
  // Tamil
  await page.goto(URL + '#settings');
  await page.selectOption('.form select >> nth=0', 'ta');
  await page.goto(URL + '#measure');
  await demo(page, 'Synthetic: coin taped to one blade');
  await scrollTo(page, '.tag-slot', 'start');
  await page.evaluate(() => window.scrollBy(0, -12));
  await page.screenshot({ path: `${RAW}/tamil.png` });
  await page.goto(URL + '#settings');
  await page.selectOption('.form select >> nth=0', 'en');
  await ctx.close();
}
// --- dark, phone + desktop light ---
{
  const { ctx, page } = await browser('dark');
  await page.fill('.new-machine input', 'Workshop fan');
  await page.click('.new-machine button[type=submit]');
  await page.waitForSelector('.nameplate');
  await demo(page, 'Synthetic: healthy table fan');
  await demo(page, 'Synthetic: coin taped to one blade');
  await top(page);
  await page.screenshot({ path: `${RAW}/dark-coin.png` });
  await scrollTo(page, '.tag-slot', 'start');
  await page.screenshot({ path: `${RAW}/dark-tag.png` });
  await ctx.close();
}
{
  const { ctx, page } = await browser('light', 1280, 860);
  await page.fill('.new-machine input', 'Synthetic fan');
  await page.click('.new-machine button[type=submit]');
  await page.waitForSelector('.nameplate');
  await demo(page, 'Synthetic: healthy table fan');
  await demo(page, 'Synthetic: coin taped to one blade');
  await top(page);
  await page.screenshot({ path: `${RAW}/desktop-coin.png` });
  await ctx.close();
}

// --- compose frames ---
const font = (f) => `url(data:font/woff2;base64,${readFileSync(resolve('src/assets/fonts', f)).toString('base64')})`;
const img = (f) => `data:image/png;base64,${readFileSync(`${RAW}/${f}`).toString('base64')}`;
const CSS = `
@font-face{font-family:BS;font-weight:800;src:${font('big-shoulders-display-latin-800-normal.woff2')}}
@font-face{font-family:PM;font-weight:400;src:${font('ibm-plex-mono-latin-400-normal.woff2')}}
@font-face{font-family:PS;font-weight:400;src:${font('ibm-plex-sans-latin-400-normal.woff2')}}
*{box-sizing:border-box}body{margin:0;width:1500px;height:1000px;overflow:hidden;font-family:PS}
.f{width:1500px;height:1000px;display:flex;align-items:center;gap:64px;padding:0 80px;background:#F1EEE6;color:#16181B;position:relative}
.f.dark{background:#121211;color:#EDEAE2}
.cap{flex:0 0 430px}.cap h1{font:800 76px/0.95 BS;text-transform:uppercase;margin:0 0 24px;letter-spacing:.01em}
.cap p{font:400 24px/1.45 PS;margin:0 0 18px;max-width:30ch}.cap .note{font:400 16px/1.5 PM;letter-spacing:.03em;opacity:.75;text-transform:uppercase}
.brand{position:absolute;left:80px;top:56px;font:800 34px BS;letter-spacing:.04em}
.ph{height:880px;border:10px solid #16181B;border-radius:44px;overflow:hidden;background:#000;box-shadow:0 30px 60px -30px rgba(0,0,0,.45)}
.dark .ph{border-color:#3A3833}.ph img{height:100%;display:block}
.sheet{height:900px;box-shadow:0 30px 60px -30px rgba(0,0,0,.45)}.wide{width:1340px;border:8px solid #16181B;border-radius:12px;overflow:hidden}.wide img{width:100%;display:block}
.stack{display:flex;gap:36px}
.f.full{flex-direction:column;justify-content:center;gap:28px;padding-top:40px}.full .cap{flex:none;text-align:left;width:1340px}.full .cap h1{font-size:54px;margin:0}
`;
const frames = {
  '01-listening': { cls: '', html: `<div class="cap"><h1>It listens for 8 seconds</h1><p>Hold the phone near anything that spins. The scale lights up tick by tick as the microphone listens.</p><p class="note">Test browser: the microphone plays a synthetic fan signal</p></div><div class="stack"><div class="ph"><img src="${img('recording.png')}"></div><div class="ph"><img src="${img('healthy.png')}"></div></div>` },
  '02-healthy': { cls: '', html: `<div class="cap"><h1>Speed, then a plain verdict</h1><p>1218 RPM, measured from sound. Save it as the machine's healthy baseline; every later check is compared to it.</p><p class="note">Synthetic fan signal</p></div><div class="stack"><div class="ph"><img src="${img('healthy.png')}"></div><div class="ph"><img src="${img('healthy-tag.png')}"></div></div>` },
  '03-coin-imbalance': { cls: 'full', html: `<div class="cap"><h1>Coin on one blade: the 1× peak rises 12 dB, the tag says imbalance</h1></div><div class="wide"><img src="${img('desktop-coin.png')}"></div><p class="note" style="font:400 16px PM;margin:0;width:1340px;text-transform:uppercase;opacity:.7">Synthetic demo · dashed = healthy baseline · yellow = rise over threshold · ruler = orders of the measured speed</p>` },
  '04-job-card': { cls: '', html: `<div class="cap"><h1>A job card for the customer</h1><p>Nameplate, speed, inspection tag, spectrum vs baseline, and a signature line. Shares as an image or prints on A4.</p><p class="note">Says on its face: phone microphone, not a certified instrument</p></div><img class="sheet" src="${img('jobcard.png')}">` },
  '05-logbook': { cls: '', html: `<div class="cap"><h1>A logbook per machine</h1><p>Every check stamped with its verdict mark: disc healthy, triangle fault. Speed and 1× vibration over time against the baseline datum.</p><p class="note">Synthetic demo checks</p></div><div class="stack"><div class="ph"><img src="${img('machines.png')}"></div><div class="ph"><img src="${img('logbook.png')}"></div></div>` },
  '06-test-ledger': { cls: '', html: `<div class="cap"><h1>Proof, build by build</h1><p>Ground truth vs Wobble for every run, before → after per build. Here: one synthetic recording with the blade-pass check off (v1) and on (v2).</p><p class="note">Real A/B on a synthetic signal · field runs go in docs/TEST_LOG.md</p></div><div class="ph"><img src="${img('ledger.png')}"></div>` },
  '07-night-shift': { cls: 'dark', html: `<div class="cap"><h1>Night shift</h1><p>A dark mode designed for dim workshops, not an inverted light theme. Same marks, same words.</p><p class="note">Synthetic demo</p></div><div class="stack"><div class="ph"><img src="${img('dark-coin.png')}"></div><div class="ph"><img src="${img('dark-tag.png')}"></div></div>` },
  '08-tamil': { cls: '', html: `<div class="cap"><h1>Verdicts in Tamil and Hindi</h1><p>The plain sentence in the reader's language, the English title underneath, the numbers one tap deeper.</p><p class="note">Translations drafted for Wobble · native review pending · synthetic demo</p></div><div class="stack"><div class="ph"><img src="${img('tamil.png')}"></div><div class="ph"><img src="${img('coin-tag.png')}"></div></div>` },
};
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1500, height: 1000 } });
for (const [name, f] of Object.entries(frames)) {
  await page.setContent(`<html><head><style>${CSS}</style></head><body><div class="f ${f.cls}">${f.cls === 'full' ? '' : '<div class="brand">WOBBLE</div>'}${f.html}</div></body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('frame', name);
}
await page.setViewportSize({ width: 640, height: 360 });
await page.setContent(`<html><head><style>${CSS}
body{width:640px;height:360px}.t{width:640px;height:360px;background:#F1EEE6;display:flex;align-items:center;gap:22px;padding:0 30px;overflow:hidden}
.t h1{font:800 64px/0.9 BS;margin:0;text-transform:uppercase}.t p{font:400 15px/1.4 PM;margin:10px 0 0;text-transform:uppercase;letter-spacing:.04em}
.t .ph{height:330px;border-width:6px;border-radius:24px;margin-top:60px}</style></head><body><div class="t"><div><h1>Wobble</h1><p>A stethoscope for machines.<br>Speed + verdict from the phone mic.</p></div><div class="ph"><img src="${img('coin.png')}"></div></div></body></html>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: `${OUT}/thumbnail-640x360.png` });
await b.close();
server.kill();
console.log('gallery written to', OUT);
process.exit(0);
