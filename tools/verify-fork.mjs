import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const url = process.env.TEST_URL || pathToFileURL('index.html').href;
const out = process.env.CAPTURE_DIR;
const only = process.env.CAPTURE_ONLY;
if (out) await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, channel: process.env.TEST_BROWSER || 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const init = async (viewport, mobile = false) => {
    const page = await browser.newPage({ viewport, hasTouch: mobile, isMobile: mobile });
    page.setDefaultTimeout(12000);
    page.on('pageerror', (e) => { throw e; });
    await page.addInitScript(() => {
      const pending = [];
      let clock = 1000;
      window.requestAnimationFrame = (fn) => pending.push(fn);
      performance.now = () => clock;
      window.tickGame = (ms) => {
        clock += ms;
        pending.splice(0).forEach((cb) => cb(clock));
      };
    });
    await page.goto(url);
    await page.locator('#view[data-ready]').waitFor({ state: 'attached', timeout: 30000 });
    return page;
  };
  const tick = (p, n = 1) => p.evaluate((n) => { for (let i = 0; i < n; i++) window.tickGame(1000 / 15); }, n);
  const fast = (p) => p.evaluate(() => {
    const g = WebGL2RenderingContext.prototype;
    for (const api of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements', 'clear', 'clearBufferfv', 'clearBufferfi']) g[api] = () => {};
  });
  const shot = async (p, name) => { if (out) await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 90, timeout: 45000 }); };
  if (only !== 'phone') {
  console.log('Opening desktop build');
  const desktop = await init({ width: 820, height: 560 });
  await tick(desktop, 3);
  assert(await desktop.locator('.menu [data-do=trial]').isVisible());
  assert(await desktop.locator('.menu [data-do=counterPractice]').isVisible());
  await shot(desktop, 'Eclipse-Trial-Menu');
  await desktop.locator('.menu [data-do=trial]').evaluate((b) => b.click());
  await tick(desktop, 1);
  assert.match(await desktop.locator('.objective').innerText(), /화살의 회랑/);
  await shot(desktop, 'Eclipse-Trial-Round');
  await fast(desktop);
  await desktop.click('button[data-do=pause]:visible');
  await tick(desktop);
  assert.match(await desktop.locator('.modal p').innerText(), /1\/3/);
  await desktop.click('button[data-do=menu]:visible');
  await tick(desktop);
  console.log('Desktop menu, wave HUD, and pause checked.');
  await desktop.close();
  }
  if (only === 'desktop') process.exitCode = 0;
  else {
  console.log('Opening phone build');
  const phone = await init({ width: 390, height: 844 }, true);
  await tick(phone, 3);
  const trial = await phone.locator('[data-do=trial]').boundingBox();
  const foot = await phone.locator('.menu footer').boundingBox();
  assert(trial && foot && trial.y + trial.height < foot.y, 'Trial menu overlaps footer');
  await phone.locator('button[data-do=counterPractice]').tap();
  await tick(phone);
  await shot(phone, 'Counter-Practice-Mobile');
  await fast(phone);
  await tick(phone, 34);
  assert.equal(await phone.locator('.drill-panel strong').innerText(), '연속 반격 0/3');
  const hint = phone.locator('.drill-panel p');
  await tick(phone, 13);
  assert.match(await hint.innerText(), /부채꼴/);
  await phone.locator('[data-do=drillHints]').tap();
  await tick(phone);
  assert.equal(await phone.locator('[data-do=drillHints]').getAttribute('aria-pressed'), 'false');
  assert.equal(await hint.innerText(), '');
  await phone.locator('.choose [data-do=next]').tap();
  await tick(phone, 2);
  assert.match(await phone.locator('.boss b').innerText(), /황혼의 균열/);
  await phone.close();
  console.log('Counter Practice: touch UI, hit feedback, toggle and next pattern.');
  }
} finally {
  await browser.close();
}
