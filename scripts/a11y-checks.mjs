// Phase-5 checks the axe audit cannot do: keyboard walkthrough, reduced motion, forced colours,
// colour-blindness emulation, Tamil/Hindi at 360 px. Writes evidence to docs/ui-review/checks/.
// Usage: npm run build && node scripts/a11y-checks.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = resolve('docs/ui-review/checks');
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'preview', '--port', '4321', '--strictPort'], { stdio: 'pipe' });
process.on('exit', () => server.kill());
await new Promise((r) => server.stdout.on('data', (d) => /Local/.test(String(d)) && r()));
const URL = 'http://localhost:4321/';
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };

async function fresh(name, opts = {}) {
  const profile = resolve('e2e-out', `checks-${name}`);
  rmSync(profile, { recursive: true, force: true });
  const ctx = await chromium.launchPersistentContext(profile, { viewport: { width: 390, height: 844 }, ...opts });
  const page = ctx.pages()[0];
  await page.goto(URL + '#measure');
  await page.fill('.new-machine input', 'Check fan');
  await page.click('.new-machine button[type=submit]');
  await page.waitForSelector('.nameplate');
  return { ctx, page };
}
const demo = async (page, label) => {
  await page.evaluate(() => { const d = document.querySelector('details.demo'); if (d) d.open = true; });
  await page.click(`text=${label}`);
  await page.waitForFunction(() => document.querySelector('.verdict:not(.leaving) h2'), null, { timeout: 20000 });
  await page.waitForTimeout(900);
};

// 1. keyboard: every Tab stop is visible, has a visible focus ring, and the walk reaches the Check key and tabs
{
  const { ctx, page } = await fresh('kbd');
  await page.reload();
  await page.waitForSelector('.nameplate');
  await page.keyboard.press('Tab'); // skip link
  const skip = await page.evaluate(() => document.activeElement?.textContent?.trim());
  check('keyboard: first Tab is the skip link', /skip/i.test(skip ?? ''), skip);
  await demo(page, 'Synthetic: healthy table fan');
  await page.evaluate(() => window.scrollTo(0, 0));
  const stops = [];
  let noRing = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const s = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2) || cs.boxShadow !== 'none';
      const label = (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 32);
      return { label, ring, cls: el.className?.baseVal ?? el.className };
    });
    if (!s) continue;
    stops.push(s.label);
    if (!s.ring) noRing.push(s.label);
    if (i === 8) await page.screenshot({ path: `${OUT}/keyboard-focus.png` });
  }
  check('keyboard: every focus stop shows a ring', noRing.length === 0, noRing.slice(0, 5).join(' | '));
  check('keyboard: reaches the Check key', stops.some((s) => /check \(/i.test(s)), `${stops.length} stops`);
  check('keyboard: reaches the tab bar', stops.some((s) => /^machines$/i.test(s)));
  await ctx.close();
}

// 2. reduced motion: no animation or transition longer than 10 ms on the result screen
{
  const { ctx, page } = await fresh('rm', { reducedMotion: 'reduce' });
  await demo(page, 'Synthetic: healthy table fan');
  await demo(page, 'Synthetic: coin taped to one blade');
  const long = await page.evaluate(() => {
    const bad = [];
    for (const el of document.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      const dur = (v) => Math.max(...v.split(',').map((x) => parseFloat(x) * (x.trim().endsWith('ms') ? 1 : 1000)));
      if (cs.animationName !== 'none' && dur(cs.animationDuration) > 10) bad.push(`${el.className} anim ${cs.animationDuration}`);
      if (dur(cs.transitionDuration) > 10) bad.push(`${el.className} trans ${cs.transitionDuration}`);
    }
    return bad;
  });
  check('reduced motion: no animation/transition > 10 ms', long.length === 0, long.slice(0, 4).join(' | '));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${OUT}/reduced-motion-coin.png` });
  await ctx.close();
}

// 3. forced colours + colour-blindness: marks keep their shapes (screenshots for a human look)
{
  const { ctx, page } = await fresh('fc', { forcedColors: 'active' });
  await demo(page, 'Synthetic: healthy table fan');
  await demo(page, 'Synthetic: coin taped to one blade');
  await page.evaluate(() => document.querySelector('.tag-slot')?.scrollIntoView({ block: 'start' }));
  await page.screenshot({ path: `${OUT}/forced-colors-tag.png` });
  await page.goto(URL + '#machines');
  await page.click('.machine-card >> nth=1');
  await page.waitForSelector('canvas.history');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/forced-colors-logbook.png` });
  await ctx.close();
}
{
  const { ctx, page } = await fresh('cvd');
  await demo(page, 'Synthetic: healthy table fan');
  await demo(page, 'Synthetic: coin taped to one blade');
  await page.goto(URL + '#machines');
  await page.click('.machine-card >> nth=1');
  await page.waitForSelector('canvas.history');
  await page.waitForTimeout(500);
  const cdp = await ctx.newCDPSession(page);
  for (const type of ['deuteranopia', 'protanopia', 'tritanopia', 'achromatopsia']) {
    await cdp.send('Emulation.setEmulatedVisionDeficiency', { type });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${OUT}/cvd-${type}-logbook.png` });
  }
  check('colour-blindness: logbook captured under 4 simulations', true, 'see docs/ui-review/checks/cvd-*.png');
  await ctx.close();
}

// 4. Tamil and Hindi at 360 px: no horizontal overflow on any screen
for (const lang of ['ta', 'hi']) {
  const { ctx, page } = await fresh(`lang-${lang}`, { viewport: { width: 360, height: 780 } });
  await page.goto(URL + '#settings');
  await page.selectOption('.form select >> nth=0', lang);
  await page.goto(URL + '#measure');
  await demo(page, 'Synthetic: healthy table fan');
  await demo(page, 'Synthetic: coin taped to one blade');
  const over = [];
  for (const v of ['measure', 'machines', 'log', 'lens', 'settings']) {
    if (v !== 'measure') await page.goto(URL + '#' + v);
    await page.waitForTimeout(400);
    const w = await page.evaluate(() => document.documentElement.scrollWidth);
    if (w > 361) over.push(`${v} ${w}px`);
  }
  await page.goto(URL + '#measure');
  await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelector('.tag-slot')?.scrollIntoView({ block: 'start' }));
  await page.screenshot({ path: `${OUT}/${lang}-360-tag.png` });
  check(`${lang} at 360 px: no horizontal overflow`, over.length === 0, over.join(', '));
  await ctx.close();
}

server.kill();
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
