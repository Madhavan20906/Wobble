// Accessibility (axe-core) and privacy (no third-party requests) audit of the built app,
// in both themes, on the main screens and key states. Usage: npm run build && node scripts/audit.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { rmSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const axeSource = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', '4319', '--strictPort'], { stdio: 'pipe' });
process.on('exit', () => server.kill());
await new Promise((r) => server.stdout.on('data', (d) => /Local/.test(String(d)) && r()));
const URL = 'http://localhost:4319/';
let serious = 0;
const thirdParty = new Set();

for (const theme of ['light', 'dark']) {
  const profile = resolve('e2e-out', `audit-${theme}`);
  rmSync(profile, { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 390, height: 844 }, colorScheme: theme });
  const page = ctx.pages()[0];
  page.on('request', (r) => { if (!r.url().startsWith(URL) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) thirdParty.add(r.url()); });
  const run = async (label) => {
    await page.waitForTimeout(600);
    // a transient toast mid-fade blends its colours; scan the settled screen
    await page.waitForFunction(() => !document.querySelector('#toast.show'), null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(400);
    await page.addScriptTag({ content: axeSource });
    const res = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, target: v.nodes[0]?.target?.join(' ') + ' ' + (v.nodes[0]?.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 160) })));
    const bad = res.filter((v) => v.impact === 'critical' || v.impact === 'serious');
    serious += bad.length;
    console.log(`${bad.length ? 'FAIL' : 'PASS'}  axe ${theme} ${label}${res.length ? '  ' + res.map((v) => `${v.impact}:${v.id}(${v.n}) ${v.target}`).join(' | ') : ''}`);
  };
  await page.goto(URL + '#measure');
  await run('check / first run');
  await page.fill('.new-machine input', 'Audit fan');
  await page.click('.new-machine button[type=submit]');
  await page.waitForSelector('.nameplate');
  await page.evaluate(() => { document.querySelector('details.demo').open = true; });
  await page.click('text=Synthetic: healthy table fan');
  await page.waitForSelector('.verdict h2');
  await page.click('text=Synthetic: coin taped to one blade');
  await page.waitForTimeout(1500);
  await page.click('details.numbers summary');
  await run('check / imbalance + numbers');
  for (const v of ['machines', 'log', 'lens', 'settings']) {
    await page.goto(URL + '#' + v);
    await run(v);
  }
  await page.goto(URL + '#machines');
  await page.click('.machine-card >> nth=1');
  await page.waitForSelector('canvas.history');
  await run('machine logbook');
  await ctx.close();
}
console.log(thirdParty.size ? `FAIL  third-party requests: ${[...thirdParty].join(', ')}` : 'PASS  no third-party requests');
server.kill();
process.exit(serious || thirdParty.size ? 1 : 0);
