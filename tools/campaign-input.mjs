// Generate a repeatable sequence of genuine keyboard controls. No game state
// is patched. The offline browser test replays this sequence against the build.
import { shortcuts } from '../src/hotbar.js';
import { Battle, contains } from '../src/battle.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function controls(g, dodge, skills, showcase) {
  const held = new Set();
  if (g.mode !== 'fight') return held;
  const p = g.hero;
  const target = g.enemies.filter((a) => a.hp > 0).sort((a, b) => distance(p, a) - distance(p, b))[0];
  const h = g.hazards.filter((h) => !h.resolved && contains(h, p, 0.13)).sort((a, b) => a.at - b.at)[0];
  const d = distance(p, target);
  let x = 0,
    z = 0;
  // In the gameplay reel, show a recovery and potion after the first
  // straight hit, using only the same keyboard route available to a player.
  const demonstrateHeal = showcase && g.boss?.pattern === 'cross' && g.serial === 2 && g.phase === 1;
  if (p.heal && (p.hp < 68 || (demonstrateHeal && p.hp <= 106 && p.recoil < 0)) && !p.healCD)
    held.add('KeyE');
  else if (
    skills &&
    h &&
    !p.wardCD &&
    !p.dash &&
    h.at - g.time < 0.196 &&
    h.radius <= 5.32 &&
    (!g.boss || g.boss.pattern === 'cleave' || g.boss.pattern === 'stars')
  ) {
    held.add('Digit3');
  } else if (
    !demonstrateHeal &&
    dodge &&
    h &&
    h.at - g.time < 0.167 &&
    !p.cd &&
    !p.guard &&
    !p.invincible
  ) {
    held.add('Space');
    if (h.inner) {
      x = target.x - p.x;
      z = target.z - p.z;
    }
    if (h.kind === 'line') {
      x = -Math.cos(h.yaw);
      z = Math.sin(h.yaw);
    }
  } else if (p.energy >= 60 && (!g.boss || g.boss.rest > 0.6) && p.attack < 0 && d < 4.78 && !p.dash)
    held.add('KeyQ');
  else if (
    skills &&
    !p.emberCD &&
    !p.dash &&
    p.attack < 0 &&
    d < 4.36 &&
    (d > 2.36 || g.boss?.rest > 0.5)
  )
    held.add('Digit2');
  else if (d < 2.53) held.add('KeyJ');
  else {
    x = target.x - p.x;
    z = target.z - p.z;
  }
  if (g.view.yaw) {
    const angle = g.view.yaw;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    [x, z] = [c * x - s * z, c * z + s * x];
  }
  const len = Math.hypot(x, z);
  if (Math.abs(x) > len * 0.39) held.add(x > 0 ? 'KeyD' : 'KeyA');
  if (Math.abs(z) > len * 0.39) held.add(z > 0 ? 'KeyS' : 'KeyW');
  return held;
}
export function record({
  dodge = true,
  rate = 20,
  boss = false,
  skills = dodge,
  showcase = false,
  trial = false,
} = {}) {
  const battle = new Battle();
  if (trial) battle.startTrial();
  else battle.start(boss);
  const frames = [],
    notices = new Set(),
    contacts = [];
  let prev = new Set();
  const commands = shortcuts;
  while (frames.length < rate * 150 && !battle.finished) {
    const keys = controls(battle, dodge, skills, showcase);
    const down = [...keys].filter((k) => !prev.has(k)),
      up = [...prev].filter((k) => !keys.has(k));
    for (const k of down) if (commands[k]) battle.input(commands[k]);
    prev = keys;
    battle.advance(1 / rate, {
      x: Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
      z: Number(keys.has('KeyS')) - Number(keys.has('KeyW')),
      hold: keys.has('KeyJ'),
    });
    for (const e of battle.events) {
      if (e.kind === 'warn') notices.add(battle.boss.pattern);
      if (['hurt', 'evade', 'parry', 'ember', 'sun', 'ward', 'heal'].includes(e.kind))
        contacts.push([e.kind, battle.time]);
    }
    battle.events.length = 0;
    const b = battle.boss;
    frames.push({
      down,
      up,
      state: battle.mode,
      stage: battle.stage + 1,
      hp: battle.hero.hp,
      foes: battle.enemies.map((a) => a.hp).join(','),
      pattern: b?.pattern,
      phase: battle.phase,
      t: battle.elapsed,
      wind: b?.wind,
      bossTime: b?.attack,
      rest: b?.rest,
      hero: battle.hero.strike,
      combo: battle.hero.combo,
      parry: battle.hero.parry,
      dash: battle.hero.dash,
      ward: battle.hero.guard,
      comboTime: battle.hero.attack,
      recoil: battle.hero.recoil,
      heal: battle.hero.healCD,
    });
  }
  return { frames, battle, notices, contacts };
}
