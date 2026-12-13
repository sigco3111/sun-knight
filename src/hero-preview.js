import { Battle } from './battle.js';
import { shortcuts } from './hotbar.js';
import { combinations } from './rhythm.js';

// In-place gallery playback uses the same 120 Hz inputs, timing, pose
// selection and effects as combat. There is no hidden opponent or hit box.
const order = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyQ', 'KeyK', 'KeyE'];
const aim = { x: 0, z: 1.46, r: 0.403 };
const step = 1 / 120;
export function previewHero() {
  const g = new Battle();
  g.enter('fight');
  const p = g.hero;
  Object.assign(p, { x: 0, z: 0, yaw: 0, scale: 1, i: 0, energy: 100 });
  let wait = 0,
    index = 0,
    repeat = false,
    chain = false,
    march = null,
    remain = 0;
  function perform(key) {
    if (key === 'KeyL' || key === 'KeyI') {
      chain = false;
      march = march === key ? null : key;
      return;
    }
    march = null;
    chain = false;
    if (key === 'KeyK') {
      p.hp = p.max;
      p.guard = p.invincible = p.dash = 0;
      g.action = '';
      g.hurt({ damage: 24 });
      return;
    }
    const cmd = shortcuts[key];
    if (!cmd) return;
    p.emberCD = p.wardCD = p.healCD = p.cd = 0;
    p.energy = 100;
    p.heal = 2;
    if (cmd === 'heal') p.hp = p.max - 56;
    if (cmd === 'strike') chain = true;
    g.input(cmd);
  }
  function advance(dt) {
    remain += Math.min(dt, 0.1);
    while (remain + 1e-10 >= step) {
      remain -= step;
      if (repeat && (wait -= step) <= 0) {
        perform(order[index]);
        wait = index === 0 ? 2.13 : 1.36;
        index = (index + 1) % order.length;
      }
      g.time += step;
      if (chain && p.combo === 2 && p.attack >= 0) chain = false;
      g.player(
        step,
        {
          x: p.dash > 0 || g.action === 'dash' ? 1 : 0,
          z: march ? 1 : 0,
          walk: march === 'KeyI',
          hold: chain,
        },
        aim,
      );
      p.x = p.z = p.yaw = 0;
      if (p.guard > 0 && p.guard <= 0.16) g.hurt({ damage: 20 });
      g.events.length = 0;
      g.effects = g.effects.filter((e) => g.time - e.time < 1.16);
    }
    return p.dash > 0
      ? 'Evade'
      : p.recoil >= 0
        ? 'Recoil'
        : p.strike >= 0
          ? combinations[p.combo].clip
          : p.healCD > 0.46
            ? 'Heal'
            : march
              ? march === 'KeyI'
                ? 'Advance'
                : 'Run'
              : 'Vigil';
  }
  return {
    game: g,
    advance,
    perform,
    loop(enabled) {
      repeat = enabled;
      if (enabled) march = null;
      index = 0;
      wait = 0.54;
    },
  };
}
