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
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  await snap('loader');
  await ready();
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
