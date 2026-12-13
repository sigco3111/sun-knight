// Smoke test a complete publication, including the subdirectory used by Pages.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const base = new URL(process.argv[2] || 'https://freeboxwork.github.io/sun-knight/');
const browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'chrome', headless: true });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  page.on('console', (e) => {
    if (e.type() === 'error') {
      errors.push(e.text().slice(0, 240));
      console.error(errors.at(-1));
    }
  });
  page.on('response', (r) => {
    if (!r.ok() && r.status() >= 400) {
      errors.push(r.status() + ' ' + r.url());
      console.log(errors.at(-1));
    }
  });
  const folder = '.checks/pages/' + base.hostname;
  await mkdir(folder, { recursive: true });
  async function snap(name) {
    await page.screenshot({ path: folder + '/' + name + '.jpg', quality: 89 });
  }
  const ready = async () => {
    await page.waitForSelector('#view[data-ready="true"]');
    assert.equal(await page.locator('#fallback').count(), 0);
    await page.waitForSelector('#entrance', { state: 'detached' });
    console.log('WebGL ready', page.url());
  };
  // Hold the engine after the last data file to reproduce the old 100% stall.
  const engine = Promise.withResolvers();
  await page.route('**/game/*.js', (route) => engine.promise.then(() => route.continue()), { times: 1 });
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('script[src^="game/"]', { state: 'attached' });
  const splash = page.locator('#entrance');
  assert.equal(await splash.locator('a').count(), 0);
  assert(await splash.locator('#veil').isVisible());
  const spin = () => splash.locator('#veil').evaluate((v) => getComputedStyle(v, '::before').transform);
  const angle = await spin();
  await page.waitForTimeout(150);
  assert.notEqual(await spin(), angle, 'Spinner stopped before the engine loaded');
  const progress = await splash.locator('progress').evaluate((bar) => bar.position);
  assert(progress > 0 && progress < 1, 'Download completion must leave room for WebGL setup');
  await snap('loader');
  await splash.locator('progress').evaluate((bar) => {
    const view = document.getElementById('view');
    const observer = new MutationObserver(() => {
      if (bar.position < 1) return;
      observer.disconnect();
      window.readyAtCompletion = view.dataset.ready === 'true';
    });
    observer.observe(bar, { attributes: true, attributeFilter: ['value'] });
  });
  engine.resolve();
  await ready();
  assert(await page.evaluate(() => window.readyAtCompletion), 'Progress must finish with the first frame');
  await page.waitForTimeout(1350);
  await snap('title');
  await page.click('[data-do="film"]');
  await page.waitForURL(new URL('trailer/', base).href);
  for (const [button, duration, width] of [
    ['wide', 50, 1920],
    ['tall', 15, 1080],
  ]) {
    await page.locator('video').evaluate((v) => (v.muted = true));
    await page.click('#' + button);
    await page.waitForFunction(
      ([duration, w]) => {
        const v = document.querySelector('video');
        return v.currentTime > 0.3 && v.videoWidth === w && Math.abs(v.duration - duration) < 0.1;
      },
      [duration, width],
    );
    await snap(button);
    console.log(
      'Playing',
      await page.locator('video').evaluate((v) => [v.currentSrc, v.currentTime, v.duration]),
    );
  }
  await page.click('header a');
  await ready();
  await page.click('[data-do=start]');
  await page.waitForSelector('#game[data-scene=intro]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#game[data-scene=fight]');
  await page.keyboard.down('w');
  await page.waitForTimeout(460);
  await page.keyboard.up('w');
  await page.keyboard.press('2');
  await page.waitForTimeout(390);
  await snap('campaign');
  for (const [id, stage] of [
    ['duel', 'arrival'],
    ['practice', 'fight'],
    ['impact', 'fight'],
  ]) {
    await page.goto(base.href + '#' + id);
    await page.waitForSelector('#game[data-scene=' + stage + ']');
    if (stage === 'arrival') await page.keyboard.press('Enter');
    await page.waitForSelector('#game[data-scene=fight]');
    await page.waitForTimeout(710);
    await snap(id);
    console.log(id, await page.locator('#view').evaluate((el) => ({ ...el.dataset })));
  }
  await page.goto(new URL('preview/Archer-Compare.html', base).href);
  await page.waitForSelector('canvas');
  await snap('archer');
  assert.deepEqual(errors, []);
  console.log('PASS', base.href);
} finally {
  await browser.close();
}
