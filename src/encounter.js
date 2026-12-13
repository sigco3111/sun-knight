import { sampleEnemy } from './rhythm.js';
import { RELEASE, FLIGHT } from './archery.js';
import { formation, roster } from './roster.js';
export const STRIDE = 1.02;
export const SWING_TIME = 1.46;
export const CONTACT = 0.59;
export const RECOIL_TIME = 0.89;
export const COUNT = formation.length;
const { sin, cos, atan2, hypot, min, max, exp, PI } = Math;
const clamp = (x, a, b) => max(a, min(x, b));
const dist = (a, b) => hypot(a.x - b.x, a.z - b.z);
const rotate = (a, b) => atan2(sin(b - a), cos(b - a));
const fixed = 1 / 120;

export class Encounter {
  constructor() {
    this.time = 0;
    this.remainder = 0;
    this.sun = { x: 0, z: 0 };
    this.goal = { x: 0, z: 0 };
    this.wave = { x: 0, z: 0, birth: -99 };
    this.lastHit = -99;
    this.hits = 0;
    this.round = 0;
    this.nextAttack = 0;
    this.events = [];
    this.bolts = [];
    this.agents = Array.from({ length: COUNT }, (_, i) => {
      const role = formation[i],
        spec = roster[role];
      const angle = (i * 2 * PI) / COUNT + 0.19 + 0.085 * sin(i * 11.7);
      const radius = 3.9 + 1.56 * (i % 2) + 0.87 * cos(11 * i + 0.9);
      const x = sin(angle) * radius,
        z = cos(angle) * radius;
      return {
        role,
        i,
        x,
        z,
        angle,
        yaw: angle + PI,
        vx: 0,
        vz: 0,
        scale: spec.scale * (0.96 + 0.072 * (0.5 + 0.5 * sin(i * 18.1))),
        speed: spec.speed * (0.96 + 0.23 * sin(i * 7.15 + 0.75)),
        phase: (0.36 + 0.618 * i) % 1,
        walk: 0,
        delay: 0.21 * (i % 4),
        strike: -1,
        recoil: -1,
        cooldown: 0,
        knockX: 0,
        knockZ: 0,
        hitRound: 0,
      };
    });
  }
  move(x, z) {
    const limit = 3.55 / max(3.55, hypot(x, z));
    this.goal = { x: x * limit, z: z * limit };
  }
  pulse() {
    if (this.time - this.wave.birth < 1.55) return;
    this.wave = { ...this.sun, birth: this.time };
    this.bolts.length = 0;
    this.hits = 0;
    this.round++;
    this.nextAttack = this.time + 1.38;
    this.events.push({ ...this.wave, type: 'nova' });
  }
  advance(dt) {
    this.remainder += dt;
    while (this.remainder >= fixed - 1e-10) {
      this.step(fixed);
      this.remainder -= fixed;
    }
  }
  impact(a) {
    this.hits++;
    this.lastHit = this.time;
    this.events.push({
      type: 'hit',
      role: a.role,
      birth: this.time,
      x: this.sun.x + 0.28 * sin(a.angle),
      z: this.sun.z + 0.28 * cos(a.angle),
    });
  }
  step(dt) {
    this.time += dt;
    const sun = this.sun,
      time = this.time;
    const k = min(1 - exp(-dt * 8), (dt * 2.55) / max(0.001, dist(this.goal, sun)));
    sun.x += (this.goal.x - sun.x) * k;
    sun.z += (this.goal.z - sun.z) * k;
    if (this.hits >= 4 && time - this.lastHit > 0.16) this.pulse();
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bolt = this.bolts[i];
      if (time - bolt.birth >= bolt.duration) {
        if (dist(bolt.target, sun) < 0.72) this.impact(this.agents[bolt.source]);
        this.bolts.splice(i, 1);
      }
    }
    for (const a of this.agents) {
      const { i, angle, scale } = a;
      const ranged = a.role === 'archer';
      const waveAge = time - this.wave.birth;
      if (a.hitRound !== this.round && waveAge * 10 >= dist(a, this.wave)) {
        a.hitRound = this.round;
        const power = max(0, 1 - dist(a, this.wave) / 6);
        if (power > 0.01) {
          a.recoil = 0;
          a.strike = -1;
          a.vx = a.vz = 0;
          const yaw = atan2(a.x - this.wave.x, a.z - this.wave.z);
          const force = power * (17 + 4 * cos(i * 6.9)) * roster[a.role].force;
          a.knockX = sin(yaw) * force;
          a.knockZ = cos(yaw) * force;
          this.events.push({ type: 'recoil', x: a.x, z: a.z, birth: time });
        }
      }
      if (a.recoil >= 0) {
        a.recoil += dt;
        if (a.recoil >= RECOIL_TIME) a.recoil = -1;
      }
      if (a.strike >= 0) {
        const prev = a.strike;
        const contact = ranged ? RELEASE : CONTACT;
        a.playhead += dt;
        a.strike = sampleEnemy(a.role, a.playhead);
        if (
          prev < contact &&
          a.strike >= contact &&
          dist(a, sun) < (ranged ? 5.3 : 1.46 * scale) &&
          Math.abs(rotate(a.yaw, atan2(sun.x - a.x, sun.z - a.z))) < 0.52
        ) {
          if (ranged) this.bolts.push({ source: i, birth: time, duration: FLIGHT, target: { ...sun } });
          else this.impact(a);
        }
        if (a.strike >= SWING_TIME) a.strike = -1;
      }
      // Alternating ranks take turns approaching the relic. Outer slots leave
      // a lane between the attackers for the next rank after the pulse.
      const front = (i + this.round) % 2 === 0;
      const radius = ranged
        ? 4.05 + 0.24 * cos(i + this.round)
        : front
          ? 1.19 * scale
          : 2.76 + 0.26 * cos(2.41 * i + this.round);
      const theta = angle + 0.047 * sin(time * 0.8 + i);
      const dx = sun.x + radius * sin(theta) - a.x,
        dz = sun.z + radius * cos(theta) - a.z;
      const length = hypot(dx, dz);
      const facing = atan2(sun.x - a.x, sun.z - a.z);
      const ready = a.recoil < 0 && a.strike < 0 && time > a.delay;
      if (
        ready &&
        (front || ranged) &&
        time > this.nextAttack &&
        time > a.cooldown &&
        length < 0.228 &&
        Math.abs(rotate(a.yaw, facing)) < 0.23
      ) {
        a.strike = 0;
        a.playhead = 0;
        a.cooldown = time + (ranged ? 5.8 : 2.7);
        this.nextAttack = time + 0.63 + 0.114 * cos(i * 7.21);
      }
      const goalYaw = length > 0.38 && a.strike < 0 ? atan2(dx, dz) : facing;
      const delta = rotate(a.yaw, goalYaw);
      if (a.recoil < 0 && a.strike < (ranged ? RELEASE : 0.25))
        a.yaw += clamp(delta * 9, -4.6, 4.6) * dt;
      const speed =
        ready && a.strike < 0 ? min(a.speed, max(0, (length - 0.055) * 3.6)) * max(0, cos(delta)) : 0;
      const filter = 1 - exp(-dt * 12);
      a.vx += ((dx / max(0.001, length)) * speed - a.vx) * filter;
      a.vz += ((dz / max(0.001, length)) * speed - a.vz) * filter;
      const travel = hypot(a.vx, a.vz) * dt;
      const targetWeight = clamp(travel / dt / 0.58, 0, 1);
      a.walk += (targetWeight - a.walk) * (1 - exp(-dt * 15));
      a.phase = (a.phase + travel / (scale * STRIDE * max(0.48, a.walk))) % 1;
      a.x += (a.vx + a.knockX) * dt;
      a.z += (a.vz + a.knockZ) * dt;
      a.knockX *= exp(-dt * 5.3);
      a.knockZ *= exp(-dt * 5.3);
    }
    // Symmetric spacing avoids order-dependent crowd drift at the shield.
    const units = this.agents;
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < units.length; i++) {
        const a = units[i];
        for (let j = i + 1; j < units.length; j++) {
          const b = units[j];
          const d = dist(a, b),
            gap = max(0.925, 0.488 * (a.scale + b.scale));
          if (d >= gap) continue;
          const f = (0.5 * (gap - d)) / max(0.0001, d);
          const x = (a.x - b.x) * f,
            z = (a.z - b.z) * f;
          a.x += x;
          a.z += z;
          b.x -= x;
          b.z -= z;
        }
        const d = dist(sun, a);
        if (d < 0.95) {
          const yaw = atan2(a.x - sun.x, a.z - sun.z);
          a.x = sun.x + 0.95 * sin(yaw);
          a.z = sun.z + 0.95 * cos(yaw);
        }
        a.x = clamp(a.x, -7.72, 7.72);
        a.z = clamp(a.z, -8.8, 8.8);
      }
    }
  }
}
