import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
export async function verifyTouch(browser) {
  const page = await browser.newPage({
    viewport: { width: 412, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(pathToFileURL('index.html').href);
    const view = page.locator('#view[data-ready]');
    await view.waitFor({ state: 'attached', timeout: 22000 });
    const tap = async (cmd) => page.locator('[data-do=' + cmd + ']:visible').tap({ timeout: 6000 });
    await tap('boss');
    await tap('skip');
    await page.waitForSelector('#view[data-state="fight"]');
    const bounds = await page.locator('.pad').boundingBox();
    assert(bounds?.width >= 89);
    const x = bounds.x + bounds.width * 0.5,
      y = bounds.y + 12;
    const touch = await page.context().newCDPSession(page);
    const point = { id: 1, x, y };
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await page.waitForSelector('#view[data-motion=run]', { timeout: 3000 });
    const action = await page.locator('[data-do=dash]').boundingBox();
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [point, { id: 2, x: action.x + 12, y: action.y + 12 }],
    });
    await page.waitForSelector('#view[data-motion=dodge]', { timeout: 2500 });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForSelector('#view[data-motion=idle]', { timeout: 2500 });
    await tap('sun');
    await page.waitForSelector('#view[data-action=Corona]', { timeout: 2000 });
    await tap('ward');
    await page.waitForSelector('#view[data-action=Aegis]', { timeout: 2400 });
    await tap('ember');
    await page.waitForSelector('#view[data-action=Ember]', { timeout: 2400 });
    assert(await page.locator('[data-do=ember].off').count());
    await tap('pause');
    await page.locator('.modal').waitFor({ state: 'visible' });
    await tap('help');
    await page.locator('.book').waitFor({ state: 'visible' });
    await tap('close');
    await tap('mix');
    await page.locator('.mixer').waitFor({ state: 'visible' });
    assert(await page.locator('.jukebox').isHidden());
    const level = page.locator('input[data-volume=effects]');
    const boundsLevel = await level.boundingBox();
    await page.touchscreen.tap(
      boundsLevel.x + boundsLevel.width * 0.3,
      boundsLevel.y + boundsLevel.height * 0.5,
    );
    assert(Number(await level.inputValue()) < 45);
    await tap('close');
    await tap('menu');
    await page.waitForSelector('#view[data-state=title]');
    await tap('help');
    await page.locator('.guide').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.guide dt i').count(), 6);
    const lesson = await page.locator('[data-do=practice]').boundingBox();
    assert(lesson && lesson.y + lesson.height <= 844);
    await tap('practice');
    await page.locator('.choose').waitFor({ state: 'visible' });
    await tap('previous');
    await page.waitForSelector('.boss b:has-text("Ⅱ")');
    await tap('next');
    await page.waitForSelector('.boss b:has-text("Ⅰ")');
    await tap('pause');
    await tap('realDuel');
    await page.waitForSelector('#view[data-state=arrival]');
    await tap('skip');
    await page.waitForSelector('#view[data-state=fight]');
    assert(await page.locator('.choose').isHidden());
    assert.deepEqual(errors, []);
    console.log(
      'Passed portrait touch controls, simultaneous direction and dodge, three skills, pause, guide, mixer, practice and return to duel.',
    );
  } finally {
    await page.close();
  }
}
