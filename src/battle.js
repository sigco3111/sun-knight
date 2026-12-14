import { combinations, specials, rhythms, clipTime, sampleEnemy, bossClock } from './rhythm.js';
import { RUN_STRIDE, WALK_STRIDE, runWeight } from './footwork.js';
import { roster } from './roster.js';
import { RELEASE, FLIGHT, ramp } from './archery.js';
import { STRIDE, SWING_TIME, RECOIL_TIME, CONTACT } from './encounter.js';
import { contact } from './impact.js';
import { combatView } from './combat-camera.js';
const { min, max, hypot, sin, cos, atan2, PI, abs, exp } = Math;
const clamp = (x, a, b) => max(a, min(b, x));
const distance = (a, b) => hypot(a.x - b.x, a.z - b.z);
const angle = (a, b) => atan2(b.x - a.x, b.z - a.z);
const diff = (a, b) => atan2(sin(b - a), cos(b - a));
const turn = (a, target, step) => (a.yaw += clamp(diff(a.yaw, target), -step, step));
// A hit ending the encounter must finish on the same curve as a normal hit.
function heroClipTime(p) {
  const m = combinations[p.combo];
  return clipTime(p.attack, m.contact, m.end, [0.92, 0.98, 1.04, 1, 1, 0.83][p.combo]);
}
export const stages = ['잿빛 전당', '왕의 근위대', '일식의 기사'];
const forces = [
  [
    ['vesper', 0, -0.9],
    ['vesper', -3.7, -3.2],
    ['archer', 3.86, -5.24],
  ],
  [
    ['guard', -2.6, -1.3],
    ['knight', 2.8, -2.2],
    ['king', 0, -5.6],
    ['archer', -4.6, -4.5],
  ],
  [['boss', 0, -1.46]],
];
export const trialRounds = ['화살의 회랑', '엇갈린 방진', '일식의 기사'];
const trialForces = [
  [['archer', -3.45, -3.7], ['vesper', 0, -0.72], ['archer', 3.45, -3.7]],
  [['guard', 0, -1.15], ['knight', -3.2, -2.15], ['vesper', 3.15, -2.1], ['king', 0, -5.1]],
  forces[2],
];
export const trialTimeGoal = 90;
const trialKey = 'sun-knight.eclipse-trial.v1';
export function readTrialRecord(storage) {
  try {
    const data = JSON.parse(storage.getItem(trialKey));
    const time = (t) => Number.isInteger(t) && t > 0 ? t : null;
    return { best: time(data?.best), flawless: time(data?.flawless) };
  } catch { return { best: null, flawless: null }; }
}
export function saveTrialRecord(storage, seconds, hits) {
  const result = readTrialRecord(storage);
  const ms = Math.max(1, Math.round(seconds * 1000));
  const best = result.best === null || ms < result.best;
  if (best) result.best = ms;
  if (!hits && (result.flawless === null || ms < result.flawless)) result.flawless = ms;
  try { storage.setItem(trialKey, JSON.stringify(result)); }
  catch { return { ...result, best, saved: false }; }
  return { best, saved: true };
}
export function drillAdvice(pattern, hazard) {
  if (hazard.star) return '낙성 원 안에 남았어요. 원이 찍힌 뒤 밖으로 이동하세요.';
  if (hazard.wake && pattern === 'cross') return '옆쪽 후속 균열에 맞았어요. 보라색 점선 밖에 머무세요.';
  if (hazard.wake && pattern === 'cleave') return '뒤쪽 반월에 맞았어요. 첫 타 뒤에도 자리를 옮기세요.';
  return {
    cleave: '반월 부채꼴 안에 있었어요. 붉은 범위 옆으로 빠지세요.',
    cross: '정면 균열 안에 있었어요. 직선 범위를 옆으로 벗어나세요.',
    halo: '검은 태양의 바깥 고리에 있었어요. 안쪽 빛으로 들어오세요.',
    burst: '개기일식 원 안에 있었어요. 표시된 원 밖까지 물러나세요.',
  }[pattern] ?? '공격 범위에 남았어요. 표시가 붉게 차기 전에 벗어나세요.';
}
export const patterns = {
  cleave: { name: '반월', cue: '붉은 부채꼴 밖으로', wind: 1.26, rest: 1.35, damage: 32 },
  stars: { name: '낙성', cue: '발밑의 불길을 벗어나라', wind: 1.04, rest: 1.56, damage: 22 },
  halo: { name: '검은 태양', cue: '안쪽의 빛으로', wind: 1.82, rest: 1.67, damage: 38 },
  cross: { name: '황혼의 균열', cue: '양옆으로 회피', wind: 1.12, rest: 1.34, damage: 36 },
  burst: { name: '개기일식', cue: '바깥으로 물러나라', wind: 1.74, rest: 1.54, damage: 40 },
};
const rotation = [
  ['cleave', 'cross', 'stars', 'halo'],
  ['burst', 'stars', 'cross', 'halo', 'cleave', 'stars', 'halo'],
];
// Keep the ordering of the duel, but present each distinct pattern once per phase.
export const drills = rotation.flatMap((moves, i) =>
  [...new Set(moves)].map((name) => ({ name, phase: i + 1 })),
);
const stats = {
  // Health, strike centre, reach, damage, time between swings
  vesper: [71, 1.23, 1.76, 12, 1.12],
  guard: [132, 1.76, 2.38, 15, 1.43],
  knight: [113, 1.85, 2.74, 16, 0.86],
  king: [222, 2.2, 3.24, 22, 1.52],
  archer: [68, 5.2, 1.06, 12, 1.68],
  boss: [2180, 3.38, 4.6, 26, 0.52],
  hero: [140],
};
const step = 1 / 120;
function character(role, x, z, i) {
  const hero = role === 'hero',
    scale = hero ? 1.075 : roster[role].scale;
  return {
    role,
    x,
    z,
    i,
    scale,
    yaw: hero ? PI : 0,
    walk: 0,
    phase: (1 + 0.5 * i) % 1,
    sidestep: 0,
    emberCD: 0,
    wardCD: 0,
    guard: 0,
    parry: 0,
    stepIn: 0,
    moveNumber: 0,
    strike: -1,
    recoil: -1,
    dead: -1,
    pace: 0,
    hp: stats[role][0],
    max: stats[role][0],
    r: role === 'boss' ? 0.94 : 0.403 * scale,
    delay: 0.48 + i * 0.41,
    flash: 0,
    combo: 0,
    dash: 0,
    attack: -1,
    stun: 0,
    spawn: 0,
  };
}
function confine(a) {
  const limit = a.role === 'boss' ? 5.08 : 6.78;
  const r = hypot(a.x, a.z);
  if (r > limit) {
    a.x *= limit / r;
    a.z *= limit / r;
  }
}
function move(a, dx, dz, dt) {
  const beforeX = a.x,
    beforeZ = a.z;
  a.x += dx * dt;
  a.z += dz * dt;
  confine(a);
  const travel = hypot(a.x - beforeX, a.z - beforeZ);
  const lateral =
    ((a.x - beforeX) * cos(a.yaw) - (a.z - beforeZ) * sin(a.yaw)) / Math.max(0.001, travel);
  a.sidestep += (lateral - a.sidestep) * (1 - exp(-18 * dt));
  const amount = min(1, (travel / dt) * 1.64);
  a.walk += (amount - a.walk) * (1 - exp(-15 * dt));
  // Decelerate out of the current support pose. Dropping from Run to
  // Advance while a boot is raised would switch the bent knee mid-air.
  if (a.role !== 'hero' || travel > 0) a.pace += (travel / dt - a.pace) * (1 - exp(-dt * 19));
  else if (a.walk < 0.015) a.pace = 0;
  const stride =
    a.role === 'hero' ? WALK_STRIDE + (RUN_STRIDE - WALK_STRIDE) * runWeight(a.pace) : STRIDE;
  if (a.role === 'hero') {
    // Attacks and evasion have their own footwork, not a very fast run cycle.
    if (a.dash > 0 || a.attack >= 0) {
      a.pace = 0;
      a.walk = 0;
      return;
    }
    a.phase = (a.phase + travel / (stride * a.scale * max(0.85, a.walk))) % 1;
  } else a.phase = (a.phase + travel / (stride * a.scale * max(0.51, a.walk))) % 1;
}
export function contains(h, p, extra = 0) {
  const r = distance(h, p);
  if (h.kind === 'line') {
    const across = cos(h.yaw) * (p.x - h.x) - sin(h.yaw) * (p.z - h.z);
    const along = sin(h.yaw) * (p.x - h.x) + cos(h.yaw) * (p.z - h.z);
    return along >= -extra && along < h.length + extra && abs(across) <= h.width + extra;
  }
  return (
    r < h.radius + extra &&
    r >= h.inner - extra &&
    (h.arc >= PI || abs(diff(h.yaw, angle(h, p))) <= h.arc + extra / max(1, r))
  );
}
export class Battle {
  constructor() {
    this.title();
  }
  reset() {
    this.hero = character('hero', 0, 3, -1);
    Object.assign(this.hero, {
      energy: 31,
      heal: 2,
      invincible: 0,
      cd: 0,
      boost: 0,
      healCD: 0,
      chain: 0,
    });
    this.enemies = [];
    this.hazards = [];
    this.bolts = [];
    this.events = [];
    this.effects = [];
    this.time = 0;
    this.elapsed = 0;
    this.rem = 0;
    this.freeze = 0;
    this.fxTime = 0;
    this.contact = null;
    this.contactCount = 0;
    this.training = false;
    this.view = combatView();
    this.stage = 0;
    this.attackSlot = 0;
    this.kills = 0;
    this.evades = 0;
    this.damage = 0;
    this.statsTime = 0;
    this.phase = 1;
    this.serial = 0;
    this.buffer = 0;
    this.action = '';
    this.shake = 0;
    this.red = 0;
    this.sun = null;
    this.cleared = 0;
    this.drill = null;
    this.trial = null;
  }
  enter(mode) {
    this.mode = mode;
    this.elapsed = 0;
    this.action = '';
  }
  title() {
    this.reset();
    this.enter('title');
    Object.assign(this.hero, { x: 0, z: 0, yaw: -0.49 });
  }
  start(atBoss = false) {
    this.reset();
    if (atBoss) this.arrival();
    else {
      this.enter('intro');
      this.hero.z = 6.12;
      this.deploy(0);
      this.emit('bell', this.hero);
    }
  }
  startTrial() {
    this.reset();
    this.trial = { hits: 0 };
    this.hero.z = 2.53;
    this.deploy(0);
    this.enter('fight');
    this.emit('bell', this.hero);
  }
  practice(index = 0) {
    const previous = this.drill && this.view;
    this.start(true);
    if (previous) {
      const { yaw, pitch, zoom } = previous;
      this.view = { yaw, pitch, zoom };
    }
    this.skip();
    index = ((index % drills.length) + drills.length) % drills.length;
    const { name, phase } = drills[index];
    this.drill = { index, name, attempts: 0, clean: 0, hits: 0,
      streak: 0, goal: false, punished: false, pending: false, advice: '', last: '' };
    this.events.length = 0;
    this.phase = phase;
    this.hero.z = 1.8;
    this.hero.energy = 100;
    this.boss.delay = 1.12;
  }
  spar() {
    this.reset();
    this.view = combatView('spar');
    this.training = true;
    this.enter('fight');
    Object.assign(this.hero, { x: -0.87, z: 0.43, yaw: 2.03, energy: 100 });
    this.partner();
  }
  partner() {
    const p = this.hero;
    const role = ['vesper', 'knight', 'guard'][this.kills % 3];
    const bearing = hypot(p.x, p.z) > 5.6 ? atan2(-p.x, -p.z) : p.yaw;
    const a = character(role, p.x + 1.95 * sin(bearing), p.z + 1.95 * cos(bearing), 0);
    a.yaw = angle(a, p);
    if (this.kills) {
      a.spawn = 0.34;
      this.emit('spawn', a);
      p.energy = 100;
      p.emberCD = p.wardCD = 0;
    }
    this.enemies = [a];
  }
  deploy(index) {
    this.stage = index;
    this.hazards = [];
    this.bolts = [];
    this.attackSlot = 0;
    this.enemies = (this.trial ? trialForces : forces)[index].map(([role, x, z], i) => {
      const a = character(role, x, z, i);
      a.yaw = angle(a, this.hero);
      return a;
    });
  }
  arrival() {
    const a = this.hero, hp = a.hp, heal = a.heal;
    Object.assign(a, character('hero', 0, 4.44, -1), {
      heal: 2,
      healCD: 0,
      cd: 0,
      chain: 0,
      boost: 0,
      invincible: 0,
      energy: 65,
    });
    if (this.trial) {
      a.hp = min(a.max, hp + 32);
      a.heal = min(2, heal + 1);
    }
    this.deploy(2);
    this.view = combatView('boss');
    this.phase = 1;
    this.serial = 0;
    this.sun = null;
    this.contact = null;
    this.effects = [];
    this.enter('arrival');
    this.boss.cinema = 0;
    this.emit('bell', this.boss);
  }
  get boss() {
    return this.stage === 2 ? this.enemies[0] : null;
  }
  get scene() {
    return ['intro', 'arrival', 'ending'].includes(this.mode);
  }
  get finished() {
    return ['defeat', 'victory'].includes(this.mode);
  }
  skip() {
    if (!this.scene) return;
    if (this.mode === 'ending') {
      this.boss.dead = 4;
      this.enter('victory');
      return;
    }
    this.hero.walk = 0;
    this.hero.z = this.stage === 2 ? 4.44 : 2.53;
    if (this.boss) {
      this.boss.cinema = null;
      this.boss.delay = 1.04;
    }
    this.enter('fight');
  }
  input(key) {
    if (this.mode === 'fight') {
      this.action = key;
      this.buffer = key === 'sun' || key === 'ember' ? 0.68 : key === 'strike' ? 0.31 : 0.205;
    }
  }
  emit(kind, a, value = 0, variant = '') {
    const e = {
      kind,
      x: a.x,
      z: a.z,
      y: a.scale || 1,
      time: this.time,
      value,
      variant,
      role: a.role,
      combo: this.hero.combo,
      yaw: a.yaw || 0,
    };
    this.events.push(e);
    if (!['bell', 'change', 'step'].includes(kind)) this.effects.push(e);
    return e;
  }
  advance(dt, input = {}) {
    if (this.finished) return;
    this.rem += min(dt, 0.1);
    while (this.rem + 1e-9 >= step && !this.finished) {
      this.rem -= step;
      this.fxTime += step;
      if (this.freeze > 1e-9) {
        this.freeze = this.freeze > step + 1e-9 ? this.freeze - step : 0;
        continue;
      }
      this.tick(step, input);
    }
  }
  tick(dt, input) {
    this.time += dt;
    this.elapsed += dt;
    this.shake *= exp(-12 * dt);
    this.red = max(0, this.red - dt * 2.2);
    this.effects = this.effects.filter((e) => this.time - e.time < 1.16);
    this.hazards = this.hazards.filter((h) => this.time < h.at + 0.38);
    this.bolts = this.bolts.filter((b) => this.time < b.birth + FLIGHT);
    const p = this.hero,
      t = this.elapsed;
    if (this.mode === 'title') return;
    if (this.mode === 'intro') {
      this.stride(0, -1.13 * ramp(t, 0, 0.58) * (1 - ramp(t, 3.05, 3.9)), dt);
      if (t >= 6.85) this.skip();
      return;
    }
    if (this.mode === 'arrival') {
      const b = this.boss;
      b.cinema = t;
      if (t - dt < 2.58 && t >= 2.58) {
        this.emit('quake', b);
        this.shake = 0.38;
      }
      if (t >= 5.93) this.skip();
      return;
    }
    if (this.mode === 'fallen') {
      p.dead += dt;
      if (t >= 1.45) this.enter('defeat');
      return;
    }
    for (const a of this.enemies) {
      if (a.dead >= 0) {
        a.dead += dt;
        const f = a.impact?.flight;
        if (f && !a.landed && this.fxTime - a.impact.start >= f.hang + 0.021) {
          a.landed = true;
          this.emit('ash', { x: a.x + f.x * 0.85, z: a.z + f.z * 0.85, scale: a.scale, role: a.role });
        }
      }
      a.flash = max(0, a.flash - dt * 4.9);
    }
    if (this.mode === 'ending' || this.mode === 'next') {
      p.walk *= exp(-8 * dt);
      if (p.attack >= 0) {
        const m = combinations[p.combo];
        p.attack += dt;
        p.strike = heroClipTime(p);
        if (p.attack >= m.end) p.attack = p.strike = -1;
      }
      p.guard = p.parry = 0;
      p.recoil = -1;
    }
    if (this.mode === 'ending') {
      this.boss.cinema = 4.96 - 2.02 * ramp(t, 0.07, 1.91);
      if (t > 2.16 && t - dt <= 2.16) {
        this.emit('dawn', this.boss);
        this.shake = 0.16;
      }
      if (t >= 6.7) this.skip();
      return;
    }
    if (this.mode === 'next') {
      p.flash = 0;
      if (t > 1.9) {
        if (this.stage === 1) {
          this.arrival();
          if (this.trial) this.skip();
        }
        else {
          if (this.trial) Object.assign(p, { x: 0, z: 2.53, yaw: PI });
          this.deploy(1);
          for (const a of this.enemies) {
            if (distance(p, a) < 3) {
              a.x = -a.x;
              a.z = 4.8;
              confine(a);
            }
            a.spawn = 0.56;
            this.emit('spawn', a);
          }
          p.hp = min(p.max, p.hp + 32);
          this.enter('fight');
          this.emit('bell', p);
        }
      }
      return;
    }
    this.statsTime += dt;
    if (this.training) {
      const a = this.enemies[0];
      if (a.dead > 0.93) this.partner();
      // Reuse the real attack, stagger, death and collision code. The
      // training partner closes the distance but never initiates a strike.
      this.enemies[0].delay = 2;
      this.player(dt, input, this.enemies[0]);
      if (this.enemies[0].hp) this.enemy(this.enemies[0], dt);
      this.separate(dt);
      return;
    }
    this.player(dt, input);
    if (this.finishStage()) return;
    for (const a of this.enemies) if (a.hp > 0) this.enemy(a, dt);
    this.separate(dt);
    for (const h of this.hazards) {
      if (h.resolved || h.at > this.time || p.hp <= 0) continue;
      h.resolved = true;
      if (h.kind !== 'shot') this.emit(h.owner.role === 'boss' ? 'quake' : 'cut', h);
      if (contains(h, p)) {
        this.hurt(h);
        // A last-enemy counter resolves after player(), before hit stop.
        if (this.finishStage()) return;
      } else if (p.dash > 0 && contains(h, p, 1.12)) this.perfect();
    }
  }
  finishStage() {
    if (this.mode !== 'fight' || this.enemies.some((a) => a.hp > 0)) return false;
    const p = this.hero;
    this.bolts = [];
    this.hazards = [];
    this.cleared++;
    p.recoil = -1;
    p.dash = 0;
    this.enter(this.boss ? (this.trial ? 'victory' : 'ending') : 'next');
    if (this.boss) {
      if (this.trial) this.boss.dead = 4;
      else this.boss.cinema = 4.96;
      this.emit('bell', this.boss);
    }
    return true;
  }
  separate(dt) {
    const all = [this.hero, ...this.enemies];
    for (let i = 0; i < all.length; i++) {
      const a = all[i];
      if (!a.hp || a.dash > 0) continue;
      for (let j = i + 1; j < all.length; j++) {
        const b = all[j];
        if (!b.hp) continue;
        const d = distance(a, b),
          gap = a.r + b.r - d;
        if (gap <= 0) continue;
        const q = angle(b, a),
          push = gap * (1 - exp(-dt * 24));
        const m = b.role === 'boss' ? 0.97 : a === this.hero ? 0.36 : 0.5;
        a.x += m * push * sin(q);
        a.z += m * push * cos(q);
        b.x -= (1 - m) * push * sin(q);
        b.z -= (1 - m) * push * cos(q);
        confine(a);
        confine(b);
      }
    }
  }
  player(dt, { x = 0, z = 0, hold = false, walk = false }, focus = null) {
    const p = this.hero;
    // Controls follow the screen, even when the boss crosses behind us.
    // A dodge stores its world direction once, at the start of the move.
    if (this.view.yaw && (x || z)) {
      const c = cos(this.view.yaw),
        s = sin(this.view.yaw);
      [x, z] = [c * x + s * z, c * z - s * x];
    }
    for (const k of [
      'cd',
      'invincible',
      'boost',
      'healCD',
      'chain',
      'stun',
      'emberCD',
      'wardCD',
      'guard',
      'parry',
    ])
      p[k] = max(0, p[k] - dt);
    p.flash = max(0, p.flash - dt * 4);
    if (p.recoil >= 0 && (p.recoil += dt * 2.56) > RECOIL_TIME) p.recoil = -1;
    if ((this.buffer -= dt) < 0) this.action = '';
    const magnitude = min(1, hypot(x, z)),
      dir = atan2(x, z);
    const potential = this.enemies.filter((a) => a.hp > 0);
    const rank = (a) => distance(a, p) - a.r + 0.94 * magnitude * (1 - cos(angle(p, a) - dir));
    const target = focus ?? potential.sort((a, b) => rank(a) - rank(b))[0];
    if (!target) return;
    if (this.action === 'heal' && p.heal && p.hp < p.max && !p.healCD) {
      this.action = '';
      p.heal--;
      p.healCD = 1.1;
      const recovered = min(56, p.max - p.hp);
      p.hp += recovered;
      this.emit('heal', p, recovered);
    }
    if (this.action === 'dash' && !p.cd && p.stun < 0.12) {
      this.action = '';
      p.dash = 0.365;
      p.cd = 0.81;
      p.invincible = 0.347;
      p.perfect = false;
      p.direction = magnitude ? dir : angle(target, p);
      p.guard = p.chain = 0;
      p.attack = p.recoil = p.strike = -1;
      p.stun = 0;
      this.emit('dash', p);
    }
    if (p.dash > 0) {
      const k = 1 - p.dash / 0.365;
      // Dash sideways or backward without spinning away from the target.
      turn(p, angle(p, target), dt * 4.25);
      const speed = (3.08 / 0.365) * (1 - 0.71 * cos(2 * PI * k));
      move(p, sin(p.direction) * speed, cos(p.direction) * speed, dt);
      p.dash = max(0, p.dash - dt);
      return;
    }
    if (p.stun > 0) {
      move(p, 0, 0, dt);
      return;
    }
    const spell = specials[this.action];
    const special =
      spell !== undefined && !p[this.action + 'CD'] && (spell !== 3 || p.energy >= combinations[3].cost);
    const advance =
      magnitude > 0.2 && (distance(p, target) > 2.26 + target.r || cos(angle(p, target) - dir) < -0.32);
    const request =
      (!this.training || (target.hp > 0 && !(target.spawn > 0.2))) &&
      (special || this.action === 'strike' || (!this.action && hold && !advance));
    const linking = p.attack >= 0 && p.attack >= combinations[p.combo].link;
    if (request && (p.attack < 0 || linking || (special && spell === 5 && !p.guard))) {
      const previous = p.combo;
      p.linked = linking && !special && previous < 2;
      p.combo = special ? spell : (linking || p.chain) && previous < 2 ? previous + 1 : 0;
      const m = combinations[p.combo];
      if (special) {
        if (m.cost) p.energy -= m.cost;
        if (m.cd) p[this.action + 'CD'] = m.cd;
        if (spell === 5) {
          p.guard = 0.423;
          this.emit('ward', p);
        }
      }
      this.action = '';
      p.recoil = -1;
      p.attack = 0;
      p.moveNumber++;
      p.dealt = false;
      p.target = target;
      p.stepIn = 0;
      p.advance = clamp(distance(p, target) - target.r - 1.06, 0, m.advance);
      p.chain = 0;
    }
    if (p.attack >= 0) {
      const i = p.combo,
        m = combinations[i];
      const v = (p.attack += dt);
      p.strike = heroClipTime(p);
      const enemy = p.target;
      if (v < m.contact * 0.91) turn(p, angle(p, enemy), dt * (i === 3 ? 6 : 17));
      const want = p.advance * ramp(v, m.contact * (i < 3 ? 0.36 : 0.17), m.contact * 1.06);
      const lunge = Math.min(Math.max(0, distance(p, enemy) - enemy.r - 0.87), want - p.stepIn) / dt;
      const x0 = p.x,
        z0 = p.z;
      move(p, lunge * sin(p.yaw), lunge * cos(p.yaw), dt);
      p.stepIn += hypot(p.x - x0, p.z - z0);
      p.walk = 0;
      if (i !== 5 && v - dt < m.contact - 0.085 && v >= m.contact - 0.085) this.emit('swing', p, i);
      if (v >= m.contact && !p.dealt) {
        p.dealt = true;
        if (i !== 5) {
          if (i === 3) {
            this.sun = { time: this.time, x: p.x, z: p.z };
            this.shake = 0.18;
            this.emit('sun', p);
          } else if (i === 4) {
            this.emit('ember', p);
            this.shake = 0.122;
          }
          for (const a of potential) {
            if (
              distance(a, p) <= m.range + a.r &&
              (m.arc >= PI || abs(diff(p.yaw, angle(p, a))) <= m.arc)
            )
              this.hit(
                a,
                i === 3 ? m.damage * (1 - 0.38 * ramp(distance(a, p), 1.55, m.range)) : m.damage,
                i,
              );
          }
          // Hold the actual contact pose, not the first overshooting
          // substep. A miss flows straight through to the recovery.
          if (this.contact?.impact.start === this.fxTime) p.strike = CONTACT;
        }
      }
      if (v >= m.end) {
        p.strike = p.attack = -1;
        p.chain = i < 2 ? 0.47 : 0;
      }
      return;
    }
    if (magnitude) turn(p, dir, dt * 15);
    const run = (walk ? 1.39 : 4.18) * magnitude;
    this.stride(run * sin(p.yaw), run * cos(p.yaw), dt);
  }
  stride(x, z, dt) {
    const p = this.hero,
      old = p.phase;
    move(p, x, z, dt);
    if (p.walk > 0.63 && (p.phase < old || (old < 0.5 && p.phase >= 0.5)))
      this.emit('step', p, p.pace, p.phase < 0.5 ? 'left' : 'right');
  }
  hit(a, amount, combo) {
    const p = this.hero,
      boss = a === this.boss;
    const opening = boss && a.rest > 0,
      braced = a.role === 'guard' && a.attack < 0 && abs(diff(a.yaw, angle(a, p))) < 1.18;
    const multiplier = boss ? (opening ? 1.65 : 0.41) : braced && combo < 2 ? 0.55 : 1;
    const damage = Math.round(amount * multiplier * (p.boost > 0 ? 1.24 : 1));
    this.damage += min(a.hp, damage);
    a.hp = max(this.drill ? 1 : 0, a.hp - damage);
    a.flash = 1;
    if (combo !== 3 && combo !== 5) p.energy = min(100, p.energy + (opening ? 11 : 8));
    if (opening && this.drill?.pending) {
      const d = this.drill;
      d.punished = true;
      this.finishDrillOpening();
    }
    const block = braced && combo < 2;
    const e = this.emit('hit', a, damage, opening ? 'weak' : block ? 'guard' : '');
    e.combo = combo;
    contact(this, a, e, combo, block, opening);
    if (!a.hp) {
      this.kills++;
      a.dead = 0;
      a.walk = 0;
      this.cancel(a);
      a.recoil = 0;
      return;
    }
    if (boss) return;
    if (combo >= 2 || a.role === 'vesper' || a.role === 'archer') {
      this.cancel(a);
      a.recoil = 0;
      a.stun = combo === 3 ? 0.67 : 0.38;
      a.delay = 0.16;
    }
  }
  cancel(a) {
    a.strike = a.attack = -1;
    this.hazards = this.hazards.filter((h) => h.owner !== a || h.resolved || h.fired);
  }
  perfect() {
    const p = this.hero;
    if (p.perfect) return;
    p.perfect = true;
    p.energy = min(100, p.energy + 24);
    p.boost = 1.94;
    this.evades++;
    this.emit('evade', p);
    this.freeze = 0.052;
  }
  hurt(h) {
    const p = this.hero;
    if (p.invincible > 0) {
      if (p.dash > 0) this.perfect();
      return;
    }
    if (p.guard > 0) {
      p.guard = 0;
      p.parry = 0.46;
      p.invincible = 0.39;
      p.boost = 1.48;
      p.energy = min(100, p.energy + 18);
      this.freeze = 0.071;
      this.shake = 0.12;
      this.emit('parry', p);
      const m = combinations[5];
      for (const a of this.enemies)
        if (a.hp > 0 && distance(a, p) < m.range + a.r) this.hit(a, m.damage, 5);
      return;
    }
    if (this.drill) {
      this.drill.hits++;
      this.drill.advice = drillAdvice(h.owner?.pattern, h);
      this.drill.streak = 0;
    }
    if (this.trial) this.trial.hits++;
    p.hp = max(this.drill ? 1 : 0, p.hp - h.damage);
    p.flash = 1;
    p.invincible = 0.69;
    p.stun = 0.168;
    p.recoil = 0;
    p.chain = 0;
    p.attack = p.strike = -1;
    this.red = 1;
    this.shake = 0.188;
    this.freeze = 0.061;
    this.emit('hurt', p, h.damage);
    if (p.hp <= 0) {
      p.dead = 0;
      this.hazards = [];
      this.bolts = [];
      this.enter('fallen');
    }
  }
  mark(owner, delay, shape) {
    const h = {
      owner,
      x: owner.x,
      z: owner.z,
      yaw: owner.yaw,
      kind: 'disc',
      born: this.time,
      at: this.time + delay,
      radius: 2,
      inner: 0,
      arc: PI,
      damage: 12,
      ...shape,
    };
    this.hazards.push(h);
    return h;
  }
  enemy(a, dt) {
    const p = this.hero,
      boss = a === this.boss;
    if (a.spawn > 0) {
      a.spawn -= dt;
      return;
    }
    if (a.recoil >= 0 && (a.recoil += dt * 1.42) >= RECOIL_TIME) a.recoil = -1;
    if (a.stun > 0) {
      a.stun -= dt;
      move(a, 0, 0, dt);
      return;
    }
    if (a.attack >= 0) {
      a.walk *= exp(-dt * 20);
      a.attack += dt;
      if (boss) {
        this.patternTick(a);
        return;
      }
      a.strike = sampleEnemy(a.role, a.attack);
      if (a.role === 'archer' && a.attack >= RELEASE && !a.mark.fired) {
        a.mark.fired = true;
        this.bolts.push({ source: a.i, birth: a.mark.at - FLIGHT, target: a.mark });
        this.emit('bow', a);
      }
      if (a.attack >= (rhythms[a.role]?.[1] ?? SWING_TIME)) {
        a.attack = a.strike = -1;
        a.delay = stats[a.role][4];
      }
      return;
    }
    a.delay -= dt;
    if (a.rest > 0) {
      a.rest = max(0, a.rest - dt);
      if (boss && a.rest === 0) this.finishDrillOpening();
      a.walk = 0;
      return;
    }
    const d = distance(a, p),
      focus = angle(a, p),
      archer = a.role === 'archer';
    turn(a, focus, dt * (boss ? 2.68 : 4.51));
    const [, reach, range, damage] = stats[a.role];
    if (this.training && d < 1.91) {
      move(a, 0, 0, dt);
      return;
    }
    const next =
      boss &&
      (this.drill?.name ?? rotation[this.phase - 1][this.serial % rotation[this.phase - 1].length]);
    const threshold = boss && next !== 'cleave' ? 10.4 : archer ? 7.65 : reach + 0.22;
    if (
      a.delay <= 0 &&
      this.time >= this.attackSlot &&
      d < threshold &&
      abs(diff(a.yaw, focus)) < 0.18
    ) {
      a.attack = 0;
      a.moveNumber++;
      a.recoil = -1;
      a.yaw = focus;
      if (boss) {
        this.pattern(a, next);
        return;
      }
      this.attackSlot = this.time + (archer ? 0.36 : 0.43);
      a.mark = archer
        ? this.mark(a, RELEASE + FLIGHT, { kind: 'shot', radius: range, x: p.x, z: p.z, damage })
        : this.mark(a, rhythms[a.role][0], {
            kind: 'arc',
            arc: a.role === 'knight' ? 1.49 : 1.09,
            radius: range,
            damage,
          });
      return;
    }
    let rate = boss ? 2.5 : roster[a.role].speed * 1.58;
    let dir = focus;
    if (d <= reach) {
      if (boss || archer) rate = 0;
      else {
        dir += (a.i % 2 ? 1 : -1) * PI * 0.53;
        rate *= 0.31;
      }
    }
    if (boss && a.delay < -0.85 && d >= threshold) rate = 3.14;
    move(a, rate * sin(dir), rate * cos(dir), dt);
  }
  pattern(b, name) {
    if (this.drill) {
      // One whole pattern, including its echoes, is a single attempt.
      // Preserve position and timing, refill between attempts only.
      const p = this.hero;
      p.hp = p.max;
      p.energy = 100;
      p.heal = 2;
      p.wardCD = p.emberCD = p.healCD = 0;
      b.hp = b.max;
      this.drill.hits = 0;
      this.drill.punished = false;
      this.drill.advice = '';
    } else if (this.phase === 1 && b.hp <= b.max * 0.53 && this.serial >= 4) {
      this.phase = 2;
      this.serial = 0;
      name = 'burst';
      this.emit('change', b);
    }
    this.serial++;
    b.pattern = name;
    b.launchYaw = b.yaw;
    b.pivot = 0;
    b.attack = 0;
    b.rest = 0;
    b.echo = 0;
    b.secondCue = false;
    const spec = patterns[name],
      wind = spec.wind * (this.phase === 2 ? 0.9 : 1);
    b.wind = wind;
    b.last = wind;
    const mark = (shape) => this.mark(b, wind, { damage: spec.damage, ...shape });
    if (name === 'cleave') {
      mark({ kind: 'arc', radius: 5.23, arc: 1.46 });
      if (this.phase === 2) {
        b.last += 0.72;
        this.mark(b, b.last, {
          kind: 'arc',
          radius: 5.23,
          arc: 1.56,
          yaw: b.yaw + PI,
          damage: 23,
          wake: this.time + wind,
        });
      }
    }
    if (name === 'cross') {
      mark({ kind: 'line', width: 1.43, length: 14.1 });
      if (this.phase === 2) {
        b.last += 0.74;
        for (const s of [-1, 1])
          this.mark(b, b.last, {
            kind: 'line',
            width: 1.22,
            wake: this.time + wind,
            length: 12,
            yaw: b.yaw + (s * PI) / 2,
            damage: 22,
          });
      }
    }
    if (name === 'stars') {
      b.last += this.phase === 1 ? 0.855 : 1.71;
      b.echo = this.phase === 1 ? 2 : 3;
      this.star(b);
    }
    if (name === 'burst') mark({ radius: 4.91 });
    if (name === 'halo') mark({ radius: 13.7, inner: 3.35 });
    this.emit('warn', b);
  }
  star(b) {
    const p = this.hero;
    this.mark(b, b.wind, { x: p.x, z: p.z, radius: 1.67, damage: patterns.stars.damage, star: true });
    b.echo--;
    b.again = b.attack + 0.855;
  }
  finishDrillOpening() {
    const d = this.drill;
    if (!d?.pending) return;
    d.pending = false;
    if (d.hits) {
      d.last = d.advice;
      d.streak = 0;
    } else if (!d.punished) {
      d.last = '무피격 성공. 다음에는 금빛이 사라지기 전에 공격하세요.';
      d.streak = 0;
    } else {
      d.streak++;
      d.last = '무피격 반격 성공';
      if (d.streak >= 3) d.goal = true;
    }
  }
  patternTick(b) {
    const t = b.attack;
    if (b.echo && t >= b.again) this.star(b);
    b.strike = bossClock(b);
    if (b.pattern === 'cleave' && b.last > b.wind) {
      b.pivot = clamp((t - b.wind) / (b.last - b.wind), 0, 1);
      b.yaw = b.launchYaw + PI * ramp(b.pivot, 0.045, 0.974);
    }
    if (b.last > b.wind && t >= b.wind && !b.secondCue) {
      b.secondCue = true;
      this.emit('echo', b);
    }
    if (t >= b.last + 0.59) {
      if (this.drill) {
        this.drill.attempts++;
        if (!this.drill.hits) this.drill.clean++;
        this.drill.pending = true;
      }
      b.strike = b.attack = -1;
      b.recovery = b.rest = patterns[b.pattern].rest;
      b.delay = b.rest + 0.39;
      b.recoil = 0;
      this.emit('open', b);
    }
  }
}
