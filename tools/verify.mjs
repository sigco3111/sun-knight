import { verifyTouch } from './verify-touch.mjs';
import { verifyCampaign } from './verify-campaign.mjs';
import { chromium } from 'playwright-core';
import { verifyPaving } from './verify-paving.mjs';
import { mkdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import sharp from 'sharp';

const address = process.env.TEST_URL || pathToFileURL('index.html').href;
const browser = await chromium.launch({ headless: true, channel: process.env.TEST_BROWSER || 'chrome' });
const save = process.argv.includes('--capture');
await mkdir('.checks', { recursive: true });

async function pixels(page, name) {
  const buffer = await page.screenshot({ type: 'png' });
  if (name && save)
    await sharp(buffer)
      .jpeg({ quality: 94, chromaSubsampling: '4:4:4' })
      .toFile('preview/' + name + '.jpg');
  const frame = await sharp(buffer).resize(160, 90, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const mean = frame.reduce((a, b) => a + b, 0) / frame.length;
  const variation = Math.sqrt(frame.reduce((a, b) => a + (b - mean) ** 2, 0) / frame.length);
  assert(mean > 18 && mean < 178 && variation > 15, 'Unexpectedly dark, bright or blank scene');
  return frame;
}
const difference = (a, b) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
async function testScene() {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [],
    requests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.text().includes('INVALID_')) errors.push(msg.text());
    if (msg.type() === 'info') console.log(msg.text());
  });
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && request.url() !== address) requests.push(request.url());
  });
  await page.goto(address.split('#')[0] + '#horde');
  await page.waitForSelector('#view[data-ready]', { timeout: 30000 });
  await page.waitForTimeout(820);
  const diagnostics = await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2');
    return [gl.getParameter(gl.VERSION), gl.getError(), document.querySelector('#fallback') === null];
  });
  assert(diagnostics[0].includes('WebGL 2') && diagnostics[1] === 0 && diagnostics[2]);
  const home = await pixels(page);
  const stage = page.locator('#view');
  const faces = () => stage.getAttribute('data-triangles');
  // Confirm the actual baked LOD. Protected hand vertices affect the last few collapses.
  const bakedFaces = {};
  for (const name of ['vesper', 'vesper-game']) {
    const data = await readFile('art/vesper/' + name + '.glb');
    const json = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
    const mesh = json.nodes.find((node) => node.name === 'Vesper').mesh;
    bakedFaces[name] = String(json.accessors[json.meshes[mesh].primitives[0].indices].count / 3);
  }

  assert.equal(await stage.getAttribute('data-count'), '12');
  assert.equal(await faces(), bakedFaces['vesper-game']);
  await page.waitForTimeout(650);
  const animation = difference(home, await pixels(page));
  assert(animation > 0.035, 'No active motion');
  await page.keyboard.press('Space');
  await page.waitForTimeout(160);
  const paused = await pixels(page);
  await page.waitForTimeout(320);
  assert(difference(paused, await pixels(page)) < 0.02, 'Pause failed');
  await page.keyboard.down('d');
  await page.waitForTimeout(540);
  await page.keyboard.up('d');
  await page.waitForTimeout(420);
  const moved = await pixels(page);
  assert(difference(paused, moved) > 6, 'Held key did not pan');
  await page.waitForTimeout(200);
  assert(difference(moved, await pixels(page)) < 0.02, 'Movement continued after key release');
  await page.keyboard.press('r');
  await page.waitForTimeout(1050);
  await page.mouse.move(952, 157);
  await page.mouse.down();
  await page.mouse.move(447, 1035, { steps: 9 });
  await page.mouse.up();
  await page.waitForTimeout(1380);
  const orbit = await pixels(page);
  assert(difference(paused, orbit) > 12, 'Orbit failed');
  await page.mouse.wheel(0, -135);
  await page.waitForTimeout(1260);
  assert(difference(orbit, await pixels(page)) > 2, 'Dolly failed');
  await page.mouse.dblclick(970, 441);
  await page.waitForTimeout(1610);
  assert(difference(paused, await pixels(page)) < 0.74, 'Reset failed');
  await page.keyboard.press('Space');
  await page.mouse.click(1220, 608);
  await page.waitForTimeout(420);
  assert.notEqual(await stage.getAttribute('data-goal'), '0.00,0.00');
  await page.keyboard.press('x');
  await page.waitForTimeout(280);
  assert.equal(await stage.getAttribute('data-round'), '1');
  await page.keyboard.press('b');
  for (const [key, name] of [
    ['2', 'Altar'],
    ['3', 'Windows'],
    ['4', 'Sun'],
    ['5', 'Portal'],
  ]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(1430);
    assert(difference(home, await pixels(page, name)) > 8, 'Missing camera ' + key);
  }
  await page.keyboard.press('6');
  await page.waitForTimeout(1370);
  assert.equal(await faces(), bakedFaces.vesper);
  assert.equal(await stage.getAttribute('data-count'), '1');
  await page.keyboard.press('Space');
  await page.waitForTimeout(180);
  const soldier = await pixels(page, 'Vesper');
  await page.keyboard.press('b');
  await page.waitForTimeout(200);
  assert.equal(await stage.getAttribute('data-soldier'), 'hidden');
  assert(difference(soldier, await pixels(page)) > 3, 'Soldier not visible in close-up');
  await page.keyboard.press('7');
  await page.waitForTimeout(1360);
  assert.equal(await stage.getAttribute('data-soldier'), 'visible');
  const portrait = await pixels(page, 'Vesper-Portrait');
  assert(difference(soldier, portrait) > 10, 'Portrait shortcut failed');
  await page.keyboard.press('Space');
  for (const [key, pose] of [
    ['l', 'Advance'],
    ['j', 'Rake'],
    ['k', 'Recoil'],
  ]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(280);
    assert.equal(await stage.getAttribute('data-pose'), pose);
  }
  await page.keyboard.press('9');
  await page.waitForTimeout(1240);
  assert.equal(await stage.getAttribute('data-count'), '5');
  const gallery = await pixels(page, 'Legion-Test');
  for (const role of ['guard', 'archer', 'knight', 'king']) {
    await page.locator('nav button[data-role=' + role + ']').click();
    await page.waitForTimeout(role === 'guard' ? 1250 : 210);
    assert.equal(await stage.getAttribute('data-mode'), role);
    assert.equal(await stage.getAttribute('data-count'), '1');
    assert.ok(difference(gallery, await pixels(page)) > 5);
    if (role === 'archer') {
      await page.waitForTimeout(1050);
      const idle = await pixels(page);
      await stage.click();
      await page.waitForFunction(() => document.querySelector('#view').dataset.pose === 'Rake');
      await page.waitForTimeout(680);
      assert(difference(idle, await pixels(page, 'Archer-Test')) > 1, 'No archer draw');
      await page.keyboard.press('Space');
      await page.waitForTimeout(100);
      const held = await pixels(page);
      await page.waitForTimeout(175);
      assert(difference(held, await pixels(page)) < 0.1, 'Arrow moved during pause');
      await page.keyboard.press('Space');
      await page.waitForFunction(() => document.querySelector('#view').dataset.pose === 'Vigil');
      await page.keyboard.press('j');
      await page.waitForTimeout(370);
      assert.equal(await stage.getAttribute('data-pose'), 'Rake');
      await page.keyboard.press('k');
      await page.waitForTimeout(120);
      assert.equal(await stage.getAttribute('data-pose'), 'Recoil');
    }
  }
  await page.keyboard.press(']');
  assert.equal(await stage.getAttribute('data-mode'), 'vesper');
  await page.keyboard.press('0');
  await page.waitForTimeout(1260);
  assert.equal(await stage.getAttribute('data-mode'), 'boss');
  assert.equal(await stage.getAttribute('data-pose'), 'Eclipse');
  assert.equal(await stage.getAttribute('data-count'), '5');
  assert.equal(await faces(), '68000');
  const entrance = await pixels(page, 'Eclipse-Test');
  await page.keyboard.press('j');
  await page.waitForTimeout(1460);
  assert(difference(entrance, await pixels(page)) > 0.68, 'No change on impact');
  for (const [key, mode] of [
    ['g', 'boss-grip'],
    ['v', 'boss-left'],
    ['7', 'boss-face'],
    ['6', 'boss-body'],
  ]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(1360);
    assert.equal(await stage.getAttribute('data-mode'), mode);
    assert.equal(await stage.getAttribute('data-count'), '1');
    assert(difference(entrance, await pixels(page)) > 6);
  }
  await page.keyboard.press('8');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1380);
  await pixels(page);
  await page.setViewportSize({ width: 3840, height: 2160 });
  await page.keyboard.press('h');
  await page.waitForTimeout(920);
  assert.equal(await faces(), bakedFaces['vesper-game']);
  assert.equal(await stage.getAttribute('data-count'), '12');
  const bench = await page.evaluate(async () => {
    const canvas = document.querySelector('canvas');
    const now = performance.now();
    for (let i = 0; i < 360; i++) await new Promise(requestAnimationFrame);
    return [canvas.width, canvas.height, (360000 / (performance.now() - now)).toFixed(1)];
  });
  assert(bench[0] === 3840 && bench[1] === 2160);
  await page.waitForFunction(() => Number(document.querySelector('#view').dataset.round) >= 1, null, {
    timeout: 7000,
  });
  await pixels(page, 'Horde-4K');
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  console.log(
    'Passed motion, pause, drag, zoom, reset, camera views, archer draw and interruption, five troops and Eclipse boss, 12 soldiers, pursuit and impact, solo clips and LOD, portrait, 4K, local assets. 360-frame rate',
    bench,
  );
  await page.close();
}

async function testMocap() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(address.split('#')[0] + '#vesper-motion');
  await page.waitForSelector('#view[data-ready]');
  const pose = (value) =>
    page.waitForFunction((value) => document.querySelector('#view').dataset.pose === value, value, {
      timeout: 6000,
    });
  const loop = page.locator('#moves [data-action=loop]');
  for (const role of ['vesper', 'guard', 'knight', 'king']) {
    if (role !== 'vesper') await page.click('nav button[data-role=' + role + ']');
    assert.equal(await loop.getAttribute('aria-pressed'), 'true');
    await pose('Rake');
    assert.equal(await page.locator('#view').getAttribute('data-mode'), role);
    await pose('Recoil');
  }
  await pose('Vigil');
  const slow = page.locator('#moves [data-action=half]');
  await slow.click();
  assert.equal(await slow.getAttribute('aria-pressed'), 'true');
  await page.click('#moves [data-action=KeyJ]');
  await pose('Rake');
  assert.equal(await loop.getAttribute('aria-pressed'), 'false');
  await page.waitForTimeout(1050);
  await page.click('#moves [data-action=KeyK]');
  await pose('Recoil');
  await page.waitForTimeout(380);
  await pixels(page);
  await slow.click();
  await page.setViewportSize({ width: 390, height: 844 });
  await pose('Vigil');
  await loop.click();
  await pose('Rake');
  await page.waitForTimeout(320);
  await pixels(page);
  await page.click('nav button[data-role=archer]');
  assert.equal(await loop.isVisible(), false);
  assert.deepEqual(errors, []);
  await page.close();
  console.log(
    'Passed four full-body attack previews, shared reaction, controls, interruption and portrait.',
  );
}

async function testComparison() {
  const page = await browser.newPage({ viewport: { width: 1600, height: 990 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await page.goto(pathToFileURL('preview/Archer-Compare.html').href);
  await page.waitForSelector('#loading', { state: 'detached' });
  await page.waitForFunction(() => document.querySelector('output').textContent.length > 0);
  assert(parseFloat(await page.locator('output').innerText()) >= 0);
  await page.click('#release');
  await page.waitForFunction(() => document.querySelector('output').textContent.startsWith('0.876'));
  const held = await pixels(page);
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('output').textContent.startsWith('0.888'));
  await page.click('[data-camera="1"]');
  await page.waitForTimeout(200);
  assert(difference(held, await pixels(page)) > 4, 'Close-up unavailable');
  await page.click('#film');
  await page.waitForFunction(() => {
    const v = document.querySelector('video');
    return v.videoWidth === 1280 && v.duration === 8 && v.currentTime > 0;
  });
  const drew = await page.locator('#native').evaluate((c) => {
    const ctx = c.getContext('2d');
    return ctx.getImageData(0, 0, c.width, c.height).data.some((n, i) => i % 4 === 0 && n > 190);
  });
  assert(drew, 'Missing Native77 playback');
  await page.click('#close');
  await page.setViewportSize({ width: 420, height: 850 });
  await page.click('[data-camera="0"]');
  await page.click('#release');
  await page.waitForTimeout(180);
  await pixels(page);
  assert(
    await page.evaluate(() => document.querySelector('canvas').getContext('webgl2').getError() === 0),
  );
  assert.deepEqual(errors, []);
  await page.close();
  console.log(
    'Passed offline archer comparison, frame stepping, close-up, portrait and Native77 video playback.',
  );
}

async function testFallback() {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type === 'webgl2' ? null : getContext.call(this, type, ...rest);
    };
  });
  await page.goto(address);
  await page.waitForSelector('#fallback', { timeout: 12000 });
  await page.waitForTimeout(400);
  await pixels(page);
  console.log('Passed no-WebGL fallback.');
  await page.close();
}

try {
  await testScene();
  await testMocap();
  await verifyPaving(browser);
  await testFallback();
  await testComparison();
  await verifyCampaign(browser);
  await verifyTouch(browser);
} finally {
  await browser.close();
}
