import { record } from './campaign-input.mjs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

export async function verifyCampaign(browser, { save = false, rate = 15 } = {}) {
  const page = await browser.newPage({
    viewport: save ? { width: 1920, height: 1080 } : { width: 990, height: 620 },
  });
  const errors = [];
  page.on('console', (msg) => {
    if (['warning', 'error'].includes(msg.type())) errors.push(msg.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await mkdir('.checks', { recursive: true });
  await page.addInitScript(() => {
    const pending = [];
    let clock = 1000;
    window.musicCues = [];
    window.decodes = 0;
    const decode = AudioContext.prototype.decodeAudioData;
    AudioContext.prototype.decodeAudioData = function (...args) {
      window.decodes++;
      return decode.apply(this, args);
    };
    // Exercise the browser's real MP3 decoder, mixer and loop scheduling.
    // The clock below advances the renderer only.
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.duration > 30) {
        window.musicCues.push([
          Math.round(this.buffer.duration),
          args[1] || 0,
          this.loop,
          this.loopStart,
          this.loopEnd,
        ]);
      }
      return start.apply(this, args);
    };
    window.requestAnimationFrame = (fn) => pending.push(fn);
    performance.now = () => clock;
    window.tickGame = (ms) => {
      clock += ms;
      pending.splice(0).forEach((cb) => cb(clock));
    };
  });
  try {
    await page.goto(pathToFileURL('index.html').href);
    const canvas = page.locator('#view[data-ready]');
    const waitForCue = (start) =>
      page.waitForFunction((s) => window.musicCues.at(-1)?.[3] === s, start, {
        polling: 60,
        timeout: 4000,
      });
    await canvas.waitFor({ state: 'attached', timeout: 24000 });
    await page.waitForTimeout(900);
    const captured = new Set();
    async function photograph(name) {
      if (!save || captured.has(name)) return;
      captured.add(name);
      await sharp(await page.screenshot())
        .jpeg({ quality: 94, chromaSubsampling: '4:4:4' })
        .toFile('.checks/shot-' + name + '.jpg');
    }
    await photograph('Main');
    assert.equal(await page.locator('#game .skills button').count(), 6);
    await page.click('.menu [data-do=mix]');
    await page.evaluate(() => window.tickGame(50));
    const level = page.locator('[data-volume=music]');
    await level.focus();
    await page.keyboard.press('ArrowLeft');
    assert.equal(await level.inputValue(), '74');
    await page.keyboard.press('ArrowRight');
    assert.equal(await level.inputValue(), '75');
    await photograph('Mix');
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.tickGame(50));
    await page.keyboard.press('m');
    assert.equal(await page.locator('[data-do=audio]').getAttribute('aria-label'), '소리 켜기');
    await page.keyboard.press('m');
    await page.waitForFunction(() => window.musicCues.length > 0, null, { polling: 80, timeout: 3000 });
    await page.click('[data-do=help]');
    await page.evaluate(() => window.tickGame(50));
    assert(await page.locator('.book').isVisible());
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.tickGame(50));
    await page.click('[data-do=start]');
    const { frames, battle } = record({ rate, showcase: true });
    assert.equal(battle.mode, 'victory');
    // Pause clears held input. Interrupt right at the cut to gameplay, before
    // the first movement key, regardless of the replay batch size.
    const firstFight = frames.findIndex((f) => f.state === 'fight');
    assert(firstFight > 0);
    for (let i = 0; i < frames.length;) {
      const end = Math.min(
        frames.length,
        i + (save ? 2 : 14),
        i <= firstFight ? firstFight + 1 : Infinity,
      );
      const frameset = frames.slice(i, end);
      const actual = await page.evaluate(
        async ({ frameset, rate }) => {
          const out = [];
          for (const f of frameset) {
            for (const [type, keys] of [
              ['keyup', f.up],
              ['keydown', f.down],
            ])
              for (const code of keys) window.dispatchEvent(new KeyboardEvent(type, { code }));
            window.tickGame(1000 / rate);
            const { state, hp, stage, foes } = document.querySelector('#view').dataset;
            out.push([state, +hp, +stage, foes]);
            if (out.length % 5 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
          }
          return out;
        },
        { frameset, rate },
      );
      for (const [j, f] of frameset.entries())
        assert.deepEqual(
          actual[j],
          [f.state, f.hp, f.stage, f.foes],
          'Campaign frame ' +
            (i + j) +
            ' ' +
            JSON.stringify(actual[j]) +
            ' expected ' +
            JSON.stringify(f),
        );
      const f = frames[end - 1];
      if (f.state === 'intro' && f.t > 1.46) await photograph('Opening');
      if (end === firstFight + 1) {
        await page.keyboard.press('Escape');
        await page.evaluate(() => window.tickGame(50));
        assert(await page.locator('.modal').isVisible());
        const pop = page.locator('.modal [data-do=pause]');
        assert(await pop.isVisible());
        await pop.click();
        await page.evaluate(() => window.tickGame(0));
        assert.equal(await page.locator('.chart i:visible').count(), 3);
      }
      if (f.state === 'fight') {
        if (f.ward > 0.263 && f.ward < 0.349) await photograph('Ward' + f.stage);
        if (f.parry > 0.147 && f.parry < 0.327) await photograph('Parry' + f.stage);
        if (f.dash > 0.092 && f.dash < 0.214) await photograph('Evade' + f.stage);
        if (f.combo === 4 && f.comboTime > 0.53 && f.comboTime < 0.647)
          await photograph('Ember' + f.stage);
        if (f.combo === 3 && f.comboTime > 0.61 && f.comboTime < 0.794)
          await photograph('Corona' + f.stage);
        if (f.recoil > 0.15 && f.recoil < 0.41) await photograph('Hurt');
        if (f.heal > 0.62 && f.heal < 0.96) await photograph('Restore');
      }
      if (f.state === 'fight' && f.stage < 3 && f.hero > 0.55 && f.hero < 0.84)
        await photograph('Wave' + f.stage + 'C' + f.combo);
      if (f.state === 'arrival' && f.t > 2.65) await photograph('Descent');
      if (f.state === 'fight' && f.stage === 3) {
        if (f.bossTime > f.wind - 0.4 && f.bossTime < f.wind - 0.09)
          await photograph('Duel-' + f.phase + '-' + f.pattern);
        if (f.bossTime > f.wind + 0.04 && f.bossTime < f.wind + 0.13 && f.pattern === 'stars')
          await photograph('Fall' + f.phase);
        if (
          f.phase === 2 &&
          f.bossTime > f.wind + 0.1 &&
          f.bossTime < f.wind + 0.72 &&
          ['cleave', 'cross'].includes(f.pattern)
        ) {
          const n = Math.round((f.bossTime - f.wind) * 7);
          await photograph('Turn-' + f.pattern + '-' + n);
        }
        if (f.rest > 0 && f.hero > 0.52 && f.hero < 0.88) await photograph('Counter' + f.combo);
      }
      if (f.state === 'ending' && f.t > 1.52) await photograph('End');
      if (f.state === 'ending' && f.t > 4.04) await photograph('Dawn');
      i = end;
    }
    assert(await page.getByText('새벽의 귀환').isVisible());
    await photograph('Win');
    await page.waitForFunction(() => window.musicCues.length >= 5, null, { polling: 80, timeout: 3000 });
    const soundtrack = await page.evaluate(() => window.musicCues);
    assert.deepEqual(
      soundtrack.map(([, offset, , start]) => [offset, start]),
      [
        [0, 14.6],
        [0, 17.22],
        [0, 13.76],
        [53.18, 58.56],
        [63.85, 14.6],
      ],
    );
    for (const [duration, offset, loop, start, end] of soundtrack)
      assert(loop && offset < end && start < end && end < duration);
    console.log('Passed music levels, five scene transitions and four looping stereo tracks.');
    await page.click('[data-do=menu]');
    await page.evaluate(() => window.tickGame(50));
    await page.click('[data-do=boss]');
    await page.evaluate(() => window.tickGame(50));
    await page.click('[data-do=skip]');
    await page.evaluate(() => window.tickGame(50));
    assert.equal(await canvas.getAttribute('data-stage'), '3');
    const bearing = () => page.locator('.chart').evaluate((map) => map.style.transform);
    const dragCamera = async () => {
      const { width, height } = page.viewportSize();
      await page.mouse.move(width * 0.32, height * 0.35);
      await page.mouse.down();
      await page.mouse.move(width * 0.63, height * 0.52, { steps: 8 });
      await page.evaluate(() => {
        for (let i = 0; i < 7; i++) window.tickGame(50);
      });
      await page.mouse.up();
      await page.evaluate(() => window.tickGame(50));
      assert.equal(await canvas.getAttribute('data-action'), 'Vigil');
    };
    const defaultBearing = await bearing();
    await dragCamera();
    const chosenBearing = await bearing();
    assert.notEqual(chosenBearing, defaultBearing);
    await page.evaluate(() => {
      for (let i = 0; i < 10; i++) window.tickGame(50);
    });
    assert.equal(await bearing(), chosenBearing);
    await page.keyboard.press('r');
    await page.evaluate(() => window.tickGame(50));
    assert.equal(await bearing(), defaultBearing);
    const fallInDuel = async () => {
      let lastTell = '';
      for (let i = 0; i < 34 && (await canvas.getAttribute('data-state')) !== 'defeat'; i++) {
        lastTell = await page.evaluate((last) => {
          const text = document.querySelector('.pattern');
          for (let j = 0; j < 20; j++) {
            window.tickGame(66.66666);
            if (text.textContent.includes('·')) last = text.textContent.split('·')[0].trim();
          }
          return last;
        }, lastTell);
      }
      assert(await page.getByText('꺼져 가는 빛').isVisible());
      assert(await page.locator('[data-do=repeatPattern]').isVisible());
      assert(lastTell);
      return lastTell;
    };
    await fallInDuel();
    await photograph('Lost');
    await page.click('[data-do=retry]');
    await page.evaluate(() => window.tickGame(50));
    assert.equal(await canvas.getAttribute('data-state'), 'arrival');
    assert.equal(await canvas.getAttribute('data-hp'), '140');
    await page.keyboard.press('Enter');
    await page.evaluate(() => window.tickGame(50));
    assert.equal(await canvas.getAttribute('data-state'), 'fight');
    const failedPattern = await fallInDuel();
    await page.click('[data-do=repeatPattern]');
    await page.evaluate(() => window.tickGame(50));
    const exercise = page.locator('.boss b');
    assert(await page.locator('.choose').isVisible());
    assert.equal(await exercise.innerText(), '연습 · ' + failedPattern + ' Ⅰ');
    assert.equal(await canvas.getAttribute('data-hp'), '140');
    await page.keyboard.down('Shift');
    await page.keyboard.down('d');
    await page.evaluate(() => {
      for (let i = 0; i < 8; i++) window.tickGame(50);
    });
    assert.equal(await canvas.getAttribute('data-action'), 'Advance');
    await page.keyboard.up('Shift');
    await page.evaluate(() => {
      for (let i = 0; i < 6; i++) window.tickGame(50);
    });
    assert.equal(await canvas.getAttribute('data-action'), 'Run');
    await page.keyboard.up('d');
    await page.keyboard.press('BracketRight');
    await page.evaluate(() => window.tickGame(50));
    assert(!(await exercise.innerText()).includes(failedPattern));
    await page.keyboard.press('BracketLeft');
    await page.evaluate(() => window.tickGame(50));
    assert.equal(await exercise.innerText(), '연습 · ' + failedPattern + ' Ⅰ');
    console.log(
      'Passed defeat to practice of the last attack, stepping through patterns and returning.',
    );
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.tickGame(50));
    await page.click('[data-do=menu]');
    await page.evaluate(() => window.tickGame(50));
    await page.click('[data-do=gallery]');
    await page.waitForTimeout(80);
    await page.evaluate(() => window.tickGame(50));
    assert.equal(await canvas.getAttribute('data-mode'), 'roster');
    await waitForCue(17.22);
    await page.click('#gallery-sound');
    assert.equal(await page.getAttribute('#gallery-sound', 'aria-label'), '소리 켜기');
    await page.keyboard.press('KeyM');
    assert.equal(await page.getAttribute('#gallery-sound', 'aria-label'), '소리 끄기');
    await page.click('nav [data-role=boss]');
    await waitForCue(13.76);
    await page.click('nav [data-role=hero]');
    await waitForCue(14.6);
    const cuesBeforePortrait = await page.evaluate(() => window.musicCues.length);
    const showFrames = (count) =>
      page.evaluate((n) => {
        for (let i = 0; i < n; i++) window.tickGame(50);
      }, count);
    await showFrames(16);
    assert.equal(await canvas.getAttribute('data-mode'), 'hero');
    assert.equal(await canvas.getAttribute('data-pose'), 'Rake');
    await page.click('#moves [data-action=effects]');
    await page.click('#moves [data-action=loop]');
    await showFrames(36);
    await page.keyboard.press('2');
    await showFrames(6);
    assert.equal(await canvas.getAttribute('data-pose'), 'Ember');
    assert.equal(await page.getAttribute('#moves .ability[aria-current=true]', 'data-action'), 'Digit2');
    await showFrames(13);
    await page.click('#moves [data-action=KeyQ]');
    await showFrames(7);
    assert.equal(await canvas.getAttribute('data-pose'), 'Corona');
    await showFrames(15);
    await page.locator('#gaits [data-action=KeyI]').click();
    await showFrames(12);
    assert.equal(await canvas.getAttribute('data-pose'), 'Advance');
    await page.keyboard.press('l');
    await showFrames(12);
    assert.equal(await canvas.getAttribute('data-pose'), 'Run');
    assert.equal(await page.locator('#gaits [aria-current=true]').innerText(), '달리기');
    await page.locator('#gaits [data-action=KeyL]').click();
    await showFrames(10);
    assert.equal(await canvas.getAttribute('data-pose'), 'Vigil');
    await page.click('nav [data-role=hero]');
    await showFrames(15);
    assert.ok(await page.isHidden('#moves'));
    await page.click('#return');
    await page.waitForTimeout(80);
    await page.evaluate(() => window.tickGame(50));
    assert.equal(await canvas.getAttribute('data-state'), 'title');
    assert.equal(await page.evaluate(() => window.musicCues.length), cuesBeforePortrait);
    assert(await page.isHidden('#gallery-tools'));
    console.log('Passed gallery themes, sound button, keyboard mute and seamless return from portrait.');
    await page.click('.menu [data-do=mix]');
    await showFrames(1);
    const songs = page.locator('.jukebox button');
    assert.equal(await songs.count(), 4);
    await waitForCue(14.6);
    // Repeated taps before decode resolves should share one request per piece.
    const requests = await songs.evaluateAll((buttons) => {
      const before = window.decodes;
      for (const index of [3, 1, 3, 1, 2]) buttons[index].click();
      return window.decodes - before;
    });
    assert.equal(requests, 3);
    await waitForCue(13.76);
    await page.waitForTimeout(260);
    assert.equal(await page.evaluate(() => window.musicCues.at(-1)[3]), 13.76);
    await songs.nth(3).click();
    await waitForCue(58.56);
    assert.equal(await songs.nth(3).getAttribute('aria-pressed'), 'true');
    await photograph('Album');
    await page.click('.silence');
    assert.equal(await page.locator('.silence').textContent(), '소리 켜기　 M');
    await page.click('.silence');
    await page.keyboard.press('Escape');
    await showFrames(1);
    await waitForCue(14.6);
    console.log('Passed quick soundtrack changes and return to title music.');
    await page.evaluate(() => {
      location.hash = 'hero-walk';
    });
    await page.locator('#gaits').waitFor({ state: 'visible' });
    await showFrames(3);
    await page.getByRole('button', { name: '타격 연습', exact: true }).click();
    await page.locator('#view[data-mode=game]').waitFor({ state: 'attached', timeout: 3000 });
    assert.equal(new URL(page.url()).hash, '#impact');
    await showFrames(4);
    assert.equal(await canvas.getAttribute('data-foes'), '71');
    const initial = await bearing();
    await dragCamera();
    assert.notEqual(await bearing(), initial);
    await showFrames(9);
    assert.equal(await canvas.getAttribute('data-foes'), '71');
    await page.keyboard.press('Home');
    await showFrames(1);
    assert.equal(await bearing(), initial);
    // Pause before releasing an undecided click. It must not leak an
    // attack through the overlay when the game resumes.
    await page.mouse.down();
    await page.keyboard.press('Escape');
    await showFrames(1);
    await page.mouse.up();
    await page.keyboard.press('Escape');
    await showFrames(8);
    assert.equal(await canvas.getAttribute('data-action'), 'Vigil');
    await page.keyboard.down('j');
    for (const [count, hp] of [
      [6, 52],
      [10, 29],
      [13, 0],
    ]) {
      await showFrames(count);
      assert.equal(await canvas.getAttribute('data-foes'), String(hp));
    }
    await page.keyboard.up('j');
    await showFrames(26);
    assert.equal(await canvas.getAttribute('data-foes'), '113');
    await page.mouse.click(420, 345);
    await showFrames(18);
    const afterClick = +(await canvas.getAttribute('data-foes'));
    assert.equal(afterClick, 94);
    await page.mouse.down();
    await showFrames(25);
    await page.mouse.up();
    assert.ok(+(await canvas.getAttribute('data-foes')) < afterClick - 19);
    console.log('Passed drag, release, reset, pause cancellation, click and stationary hold.');
    await page.keyboard.press('Escape');
    await showFrames(1);
    await page.click('.modal [data-do=hero]');
    await page.locator('#view[data-mode=hero]').waitFor({ state: 'attached', timeout: 3000 });
    assert.equal(new URL(page.url()).hash, '#hero-motion');
    await showFrames(3);
    assert.equal(await canvas.getAttribute('data-mode'), 'hero');
    console.log('Passed gallery to sparring, three consecutive hits, respawn and return.');
    assert.deepEqual(errors, []);
    console.log(
      'Passed offline campaign, ' +
        frames.length +
        ' frames, ' +
        battle.kills +
        ' enemies, ' +
        battle.evades +
        ' perfect dodges, cutscenes, defeat, boss restart and gallery.',
    );
  } finally {
    await page.close();
    if (errors.length) console.error(errors.slice(0, 3));
  }
}
