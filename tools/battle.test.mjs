import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Battle, contains, patterns, drills } from '../src/battle.js';
import { clipTime, combinations, rhythms, bossClock } from '../src/rhythm.js';
import { CONTACT, SWING_TIME } from '../src/encounter.js';
import { cueFor, stitch } from '../src/music.js';
import { record } from './campaign-input.mjs';
import { RUN_STRIDE, WALK_STRIDE } from '../src/footwork.js';

function play(boss = false) {
  const g = new Battle();
  g.start(boss);
  g.skip();
  return g;
}
function frames(g, n, keys = {}) {
  for (let i = 0; i < n; i++) g.advance(1 / 60, keys);
}

test('Only a confirmed contact holds the strike. Effects still advance and damage fires once', () => {
  const g = new Battle();
  g.spar();
  const a = g.enemies[0];
  g.input('strike');
  for (let i = 0; i < 60 && !g.contact; i++) g.advance(1 / 120);
  assert.equal(a.hp, 52);
  assert.equal(g.contact.impact, a.impact);
  assert.equal(g.freeze, 5 / 120);
  const { time, fxTime } = g;
  for (let i = 0; i < 5; i++) {
    g.advance(1 / 120);
    assert.equal(g.time, time);
    assert.equal(g.hero.strike, CONTACT);
  }
  assert.equal(g.freeze, 0);
  assert.ok(Math.abs(g.fxTime - fxTime - 5 / 120) < 1e-8);
  g.advance(1 / 120);
  assert.ok(g.time > time);
  frames(g, 30);
  assert.equal(g.contactCount, 1);
  g.spar();
  g.enemies[0].x = 6;
  g.input('strike');
  frames(g, 32);
  assert.ok(g.events.some((e) => e.kind === 'swing'));
  assert.equal(g.contact, null);
  assert.equal(g.fxTime, g.time);
});

test('A sweep uses one lead impact and one hold. Blocks, finishers and boss openings feel distinct', () => {
  const g = play();
  const [one, two, three] = g.enemies;
  g.hit(one, 19, 0);
  g.hit(two, 500, 0);
  g.hit(three, 19, 0);
  assert.equal(g.freeze, 7 / 120);
  assert.deepEqual(
    g.events.filter((e) => e.primary),
    [g.contact],
  );
  assert.equal(g.contact.impact, two.impact);
  assert.ok(two.impact.flight);
  assert.ok(!g.events.some((e) => e.kind === 'ash'));
  frames(g, 46);
  const ash = g.events.filter((e) => e.kind === 'ash');
  assert.equal(ash.length, 1);
  assert.ok(Math.hypot(ash[0].x - two.x, ash[0].z - two.z) > 0.25);
  g.spar();
  g.kills = 2;
  g.partner();
  g.hit(g.enemies[0], 19, 0);
  assert.equal(g.contact.variant, 'guard');
  assert.equal(g.freeze, 3 / 120);
  g.practice();
  g.boss.rest = 0.4;
  g.hit(g.boss, 19, 2);
  assert.equal(g.contact.variant, 'weak');
  assert.equal(g.freeze, 12 / 120);
  assert.equal(g.boss.recoil, -1);
});

test('Training cycles through three passive opponents and clears on campaign entry', () => {
  const g = new Battle();
  for (const fps of [15, 60, 144]) {
    g.spar();
    const spawns = [g.enemies[0].role];
    for (let i = 0; i < fps * 16 && spawns.length < 4; i++) {
      g.advance(1 / fps, { hold: true });
      if (spawns.at(-1) !== g.enemies[0].role) spawns.push(g.enemies[0].role);
    }
    assert.deepEqual(spawns, ['vesper', 'knight', 'guard', 'vesper']);
    assert.equal(g.hero.hp, 140);
    assert.equal(g.events.filter((e) => e.kind === 'ash').length, 3);
  }
  g.start();
  assert.equal(g.training, false);
  assert.equal(g.contact, null);
});

test('hero speed controls stride length and alternating boot sounds across the walk/run transition', () => {
  const g = play(),
    p = g.hero;
  Object.assign(p, { x: 0, z: -4, yaw: 0 });
  const end = { x: 0, z: 7, r: 0.4 };
  const advance = (frames, walk, z = 1) => {
    for (let i = 0; i < frames; i++) g.player(1 / 120, { z, walk }, end);
  };
  for (const [walk, speed, stride] of [
    [true, 1.39, WALK_STRIDE],
    [false, 4.18, RUN_STRIDE],
  ]) {
    advance(60, walk);
    g.events = [];
    const { phase, z } = p;
    advance(120, walk);
    const cycles = speed / (stride * p.scale);
    assert.ok(Math.abs(p.z - z - speed) < 1e-6);
    assert.ok(Math.abs(p.phase - ((phase + cycles) % 1)) < 0.0001);
    const steps = g.events.filter((e) => e.kind === 'step');
    assert.equal(steps.length, Math.floor(2 * (phase + cycles)) - Math.floor(2 * phase));
    for (let i = 1; i < steps.length; i++) assert.notEqual(steps[i].variant, steps[i - 1].variant);
  }
  g.events = [];
  const stop = p.phase;
  advance(65, false, 0);
  assert.equal(p.pace, 0);
  assert.equal(p.phase, stop);
  assert.ok(!g.events.some((e) => e.kind === 'step'));
});
test('Practice repeats all nine phase variants at duel speed, scoring after the last echo', () => {
  assert.equal(new Set(drills.map((m) => m.phase + m.name)).size, 9);
  const g = new Battle();
  for (const [index, { name, phase }] of drills.entries()) {
    g.practice(index);
    assert.equal(g.stage, 2);
    assert.equal(g.phase, phase);
    frames(g, 82);
    const b = g.boss;
    assert.equal(b.pattern, name);
    assert.ok(Math.abs(b.wind - patterns[name].wind * (phase === 2 ? 0.9 : 1)) < 0.0001);
    assert.equal(g.drill.attempts, 0);
    const delayed = phase === 2 && (name === 'cleave' || name === 'cross');
    if (delayed || name === 'stars') assert.ok(b.last > b.wind);
    frames(g, Math.floor(60 * b.last));
    assert.equal(g.drill.attempts, 0);
    for (let i = 0; i < 6 && g.drill.attempts < 4; i++) frames(g, 310);
    assert.ok(g.drill.attempts >= 4, name);
    assert.equal(g.boss.pattern, name);
    assert.equal(g.mode, 'fight');
    assert.equal(g.phase, phase);
    assert.equal(g.kills, 0);
    assert.equal(g.cleared, 0);
  }
  g.practice(-1);
  assert.equal(g.drill.index, 8);
  g.practice(9);
  assert.equal(g.drill.index, 0);
  frames(g, 129);
  g.input('ward');
  frames(g, 75);
  assert.equal(g.drill.attempts, 1);
  assert.equal(g.drill.clean, 1);
  frames(g, 360);
  assert.equal(g.drill.attempts, 2);
  assert.equal(g.drill.clean, 1);
  g.start(true);
  assert.equal(g.drill, null);
  assert.equal(g.hero.hp, 140);
  assert.equal(g.hero.energy, 65);
  assert.equal(g.phase, 1);
  assert.equal(g.mode, 'arrival');
});
test('Sun Knight – the two waves, both boss phases and all five tells are playable at varied frame rates', () => {
  for (const rate of [15, 30, 60]) {
    const { battle: g, notices, frames: history } = record({ rate });
    assert.equal(g.mode, 'victory');
    assert.equal(g.cleared, 3);
    assert.equal(g.kills, 8);
    assert.equal(g.phase, 2);
    assert(g.evades > 0);
    assert.deepEqual(notices, new Set(Object.keys(patterns)));
    for (const mode of ['intro', 'next', 'arrival', 'ending', 'victory'])
      assert(history.some((f) => f.state === mode));
    for (const f of history)
      assert(f.hp > 0 && f.hp <= 140 && f.foes.split(',').every((v) => Number.isFinite(+v) && +v >= 0));
  }
});
test('The same aggressive route with heals but no dodges can lose. Retry resets the duel.', () => {
  const { battle: g } = record({ dodge: false });
  assert.equal(g.mode, 'defeat');
  assert.equal(g.hero.hp, 0);
  assert.equal(g.stage, 2);
  g.start(true);
  assert.equal(g.mode, 'arrival');
  g.skip();
  assert.equal(g.hero.heal, 2);
  assert.equal(g.hero.hp, g.hero.max);
  assert.equal(g.boss.hp, g.boss.max);
  assert.equal(g.phase, 1);
  assert.equal(g.hazards.length, 0);
});
test('Contact geometry matches the forward sweep, straight lane, outer ring and fixed impacts', () => {
  const g = play(true),
    a = g.boss;
  a.yaw = Math.PI / 2;
  a.x = 1;
  a.z = -1;
  const h = g.mark(a, 1, { kind: 'arc', radius: 4, arc: 1.24 });
  assert(contains(h, { x: 4, z: -1 }));
  assert(!contains(h, { x: -1, z: -1 }));
  const line = g.mark(a, 1, { kind: 'line', length: 12, width: 1.43 });
  assert(contains(line, { x: 6, z: 0.42 }));
  assert(!contains(line, { x: 6, z: 0.45 }));
  assert(!contains(line, { x: 0, z: -1 }));
  const outer = g.mark(a, 1, { inner: 3.35, radius: 13.7 });
  assert(!contains(outer, a));
  assert(contains(outer, { x: 1, z: 2.36 }));
  const p = g.hero;
  g.pattern(a, 'stars');
  const star = g.hazards.at(-1);
  assert(contains(star, p));
  p.x = 3;
  assert(!contains(star, p));
});
test('Second phase adds delayed warnings. A strike cannot hurt twice, and recovery rewards a counter.', () => {
  const g = play(true),
    a = g.boss;
  g.phase = 2;
  g.pattern(a, 'cross');
  assert.equal(g.hazards.length, 3);
  assert(g.hazards[1].at - g.hazards[0].at > 0.7);
  const p = g.hero;
  g.hurt(g.hazards[0]);
  const hp = p.hp;
  g.hurt(g.hazards[0]);
  assert.equal(p.hp, hp);
  g.hit(a, 20, 0);
  const closed = a.max - a.hp,
    hpBefore = a.hp;
  a.rest = 1;
  g.hit(a, 20, 0);
  assert(hpBefore - a.hp >= 3 * closed);
});
test('Dodge grants a single reward. A potion is only consumed when injured. Sun wave spends 60.', () => {
  const g = play(true),
    p = g.hero;
  g.input('heal');
  frames(g, 1);
  assert.equal(p.heal, 2);
  g.input('dash');
  frames(g, 5);
  const h = g.mark(g.boss, 0.1, { damage: 20 });
  g.hurt(h);
  g.hurt(h);
  assert.equal(g.evades, 1);
  assert.equal(p.hp, p.max);
  frames(g, 28);
  g.hurt(h);
  assert.equal(p.hp, p.max - 20);
  g.input('heal');
  frames(g, 6);
  assert.equal(p.heal, 1);
  assert.equal(p.hp, p.max);
  frames(g, 14);
  const energy = p.energy;
  g.input('sun');
  frames(g, 1);
  assert.equal(energy - p.energy, 60);
});
test('Time stepping is independent of the display and keeps the player in the nave', () => {
  const histories = [];
  for (const fps of [15, 30, 60, 120]) {
    const g = play();
    for (let i = 0; i < fps * 8; i++) g.advance(1 / fps, { x: -1, z: 1 });
    const p = g.hero;
    assert(Math.hypot(p.x, p.z) <= 6.78001);
    histories.push([p.x, p.z, p.hp, g.enemies.map((a) => [a.x, a.z, a.strike])]);
  }
  histories.forEach((v) => assert.deepEqual(v, histories[0]));
});

test('Authored clocks have a continuous fast contact and ease into and out of every strike', () => {
  for (const [contact, end] of [
    ...Object.values(rhythms),
    ...combinations.map((m) => [m.contact, m.end]),
  ]) {
    const at = (t) => clipTime(t, contact, end);
    assert.equal(at(0), 0);
    assert(Math.abs(at(contact) - CONTACT) < 1e-10);
    assert(Math.abs(at(end) - SWING_TIME) < 1e-10);
    const n = 1200,
      delta = end / n;
    const speed = Array.from({ length: n }, (_, i) => (at((i + 1) * delta) - at(i * delta)) / delta);
    assert(Math.min(...speed) > 0);
    assert(Math.abs(speed.indexOf(Math.max(...speed)) * delta - contact) < 0.002);
    assert(speed.at(-1) < 0.03 && speed[0] < 0.03);
    const derivative = (t) => (at(t + 1e-5) - at(t)) / 1e-5;
    assert(Math.abs(derivative(contact) - derivative(contact - 1e-5)) < 0.01);
  }
});
test('Ember damage follows the advancing actor and does not hit again during cooldown', () => {
  const g = play(),
    p = g.hero;
  const [a, b, c] = g.enemies;
  for (const e of [a, b, c]) e.stun = 10;
  Object.assign(a, { x: 0, z: -0.85 });
  Object.assign(b, { x: 1, z: -0.53 });
  Object.assign(c, { x: 0, z: 6.32 });
  const z = p.z;
  g.input('ember');
  frames(g, 20);
  assert.equal(a.hp, a.max);
  frames(g, 3);
  assert(p.z < z - 1.1);
  assert.equal(a.max - a.hp, 49);
  assert.equal(b.max - b.hp, 49);
  assert.equal(c.hp, c.max);
  assert(p.emberCD > 4);
  frames(g, 39);
  g.input('ember');
  frames(g, 47);
  assert.equal(g.events.filter((e) => e.kind === 'ember').length, 1);
});
test('Ward blocks one contact, rewards it once and expires outside the timing window', () => {
  const g = play(true),
    p = g.hero;
  g.boss.z = p.z - 2.2;
  const h = g.mark(g.boss, 9, { damage: 31 });
  const energy = p.energy;
  g.input('ward');
  frames(g, 10);
  assert(p.guard > 0);
  g.hurt(h);
  g.hurt(h);
  assert.equal(p.guard, 0);
  assert.equal(p.hp, p.max);
  assert.equal(p.energy, energy + 18);
  assert.equal(g.events.filter((e) => e.kind === 'parry').length, 1);
  assert(g.boss.hp < g.boss.max);
  frames(g, 38);
  g.input('ward');
  frames(g, 2);
  g.hurt(h);
  assert.equal(p.hp, p.max - 31);
  const late = play(true);
  late.input('ward');
  frames(late, 27);
  late.hurt({ damage: 31 });
  assert.equal(late.hero.hp, late.hero.max - 31);
});
test('A counter can finish the last enemy on the same tick, before hit stop', () => {
  const g = play(),
    p = g.hero,
    a = g.enemies[0];
  g.enemies = [a];
  Object.assign(a, { x: p.x, z: p.z - 1.1, hp: 4, stun: 10 });
  g.input('ward');
  g.mark(a, 0.1, { radius: 2, damage: 20 });
  frames(g, 7);
  assert.equal(g.mode, 'next');
  assert.equal(g.cleared, 1);
  assert.equal(g.kills, 1);
  assert.equal(g.hazards.length, 0);
  assert.equal(p.hp, p.max);
});
test('A backward dodge keeps the character facing the opponent and finishes with a short recovery', () => {
  const g = play(true),
    p = g.hero;
  p.z = 0;
  const yaw = p.yaw;
  g.input('dash');
  frames(g, 8);
  assert(p.z > 0.24 && p.z < 1.31);
  assert(Math.abs(yaw - p.yaw) < 0.01);
  frames(g, 16);
  assert(p.z > 3 && p.z < 3.2);
  assert.equal(p.dash, 0);
  assert(p.cd > 0);
  assert.equal(p.invincible, 0);
});
test('Second-phase warnings and the physical pivot meet the delayed contact on the same clock', () => {
  const g = play(true),
    b = g.boss;
  g.phase = 2;
  g.pattern(b, 'cleave');
  const [first, second] = g.hazards;
  assert.equal(second.wake, first.at);
  let last = b.yaw;
  for (let i = 0; i <= 180; i++) {
    b.attack = (b.last * i) / 180;
    g.patternTick(b);
    assert(b.yaw >= last && b.yaw - last < 0.102);
    last = b.yaw;
  }
  assert(Math.abs(b.yaw - second.yaw) < 1e-6);
  assert(Math.abs(bossClock(b) - CONTACT) < 1e-5);
  assert.equal(g.events.filter((e) => e.kind === 'echo').length, 1);
});
test('Adaptive music carries across cuts and looping meets the next PCM sample on both channels', () => {
  for (const [mode, boss, phase, id] of [
    ['title', null, 1, 'vigil'],
    ['intro', null, 1, 'vigil'],
    ['fight', null, 1, 'legion'],
    ['next', null, 1, 'legion'],
    ['arrival', {}, 1, 'descent'],
    ['fight', {}, 1, 'descent'],
    ['fight', {}, 2, 'eclipse'],
    ['ending', {}, 2, 'dawn'],
    ['victory', {}, 2, 'dawn'],
    ['fallen', {}, 2, 'fallen'],
    ['defeat', null, 1, 'fallen'],
  ])
    assert.equal(cueFor({ mode, boss, phase }), id);
  for (const id of ['vigil', 'procession', 'eclipse', 'cinders']) {
    const tracks = [1, 2].map((k) =>
      Float32Array.from({ length: 10800 }, (_, i) => Math.sin(k * i * 0.01)),
    );
    const { start, end } = stitch(
      { sampleRate: 100, length: 10800, numberOfChannels: 2, getChannelData: (c) => tracks[c] },
      id,
    );
    for (const data of tracks)
      assert(Math.abs(data[Math.round(start * 100)] - data[Math.round(end * 100) - 1]) < 0.0201);
  }
});

test('WASD follows the screen in waves, drills and sparring regardless of boss bearing', () => {
  for (const mode of ['start', 'practice', 'spar']) {
    const g = new Battle();
    g[mode]();
    g.skip();
    const p = g.hero;
    for (const yaw of [0, 1.1, -2.8, Math.PI]) {
      g.view.yaw = yaw;
      for (const [x, z] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        p.x = p.z = 0;
        p.yaw = yaw + Math.atan2(x, z);
        for (let i = 0; i < 24; i++) g.player(1 / 120, { x, z });
        const right = p.x * Math.cos(yaw) - p.z * Math.sin(yaw);
        const down = p.z * Math.cos(yaw) + p.x * Math.sin(yaw);
        assert.ok(Math.abs(right - 0.836 * x) < 0.001);
        assert.ok(Math.abs(down - 0.836 * z) < 0.001);
      }
    }
  }
});

test('Changing the camera during a roll does not bend the path', () => {
  const g = play(true);
  g.view.yaw = Math.PI / 2;
  g.input('dash');
  g.player(1 / 120, { z: -1 });
  g.view.yaw = -Math.PI / 2;
  for (let i = 0; i < 42; i++) g.player(1 / 120, { z: -1 });
  assert.ok(g.hero.x < -2.9);
  assert.ok(Math.abs(g.hero.z - 4.44) < 0.001);
});

test('eclipse trial uses new formations and clears all three rounds via normal inputs', async () => {
  const { trialRounds, trialTimeGoal } = await import('../src/battle.js');
  const demo = new Battle();
  demo.startTrial();
  assert.deepEqual(demo.enemies.map((a) => a.role), ['archer', 'vesper', 'archer']);
  demo.hurt({ damage: 1 });
  assert.equal(demo.trial.hits, 1);
  demo.enemies.forEach((a) => { a.hp = 0; });
  demo.finishStage();
  for (let i = 0; i < 240; ++i) demo.tick(1 / 120, {});
  assert.deepEqual(demo.enemies.map((a) => a.role), ['guard', 'knight', 'vesper', 'king']);
  const { frames, battle } = record({ trial: true, rate: 30 });
  assert.deepEqual([...new Set(frames.map((f) => f.stage))], [1, 2, 3]);
  assert.equal(battle.cleared, trialRounds.length);
  assert.equal(battle.mode, 'victory');
  assert(battle.statsTime <= trialTimeGoal);
  assert.equal(battle.trial.hits, 0);
  battle.title();
  assert.equal(battle.trial, null);
});

test('trial records retain an independent best flawless time and fail safely without storage', async () => {
  const { readTrialRecord, saveTrialRecord } = await import('../src/battle.js');
  const map = new Map();
  const storage = { getItem: (key) => map.get(key), setItem: (key, value) => map.set(key, value) };
  assert.equal(saveTrialRecord(storage, 80, 0).best, true);
  assert.equal(saveTrialRecord(storage, 82, 0).best, false);
  assert.equal(saveTrialRecord(storage, 70, 1).best, true);
  assert.deepEqual(readTrialRecord(storage), { best: 70000, flawless: 80000 });
  assert.equal(saveTrialRecord({}, 90, 0).saved, false);
});

test('counter drill requires a clean punish in each window, resets streak, and explains hits', () => {
  const b = new Battle();
  b.practice(0);
  const attempt = ({ hit = false, punish = true } = {}) => {
    b.pattern(b.boss, b.drill.name);
    b.hero.invincible = b.hero.guard = 0;
    if (hit) b.hurt({ damage: 10, owner: b.boss });
    b.boss.attack = b.boss.last + 1;
    b.patternTick(b.boss);
    if (punish) {
      b.hit(b.boss, 12, 0);
      b.hit(b.boss, 12, 0);
    }
    b.enemy(b.boss, 2);
  };
  attempt();
  assert.equal(b.drill.streak, 1);
  attempt({ punish: false });
  assert.equal(b.drill.streak, 0);
  assert.match(b.drill.last, /금빛/);
  attempt();
  attempt({ hit: true });
  assert.equal(b.drill.streak, 0);
  assert.match(b.drill.advice, /부채꼴/);
  attempt(); attempt(); attempt();
  assert.equal(b.drill.streak, 3);
  assert.equal(b.drill.goal, true);
  assert.equal(b.drill.clean, 6);
  assert.equal(b.drill.attempts, 7);
  b.practice(1);
  assert.equal(b.drill.goal, false);
});
