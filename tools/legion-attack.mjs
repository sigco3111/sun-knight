import { performance as knightPerformance } from './knight-motion.mjs';
import { eclipseAttacks } from './eclipse-attacks.mjs';
import { Euler, Quaternion, Vector3, MathUtils } from 'three';
import { heroActions } from './hero-attack.mjs';
import { CONTACT as impact, SWING_TIME as end } from '../src/encounter.js';

const V = (...a) => new Vector3(...a),
  Q = () => new Quaternion();
const rad = Math.PI / 180;
const rot = (pitch, yaw = 0, bank = 0) =>
  Q().setFromEuler(new Euler(pitch * rad, yaw * rad, bank * rad, 'YXZ'));
const { smoothstep: ease, clamp, lerp } = MathUtils;
const relative = (parent, world) => parent.clone().invert().multiply(world);
const at = (j) => V(...j.origin);
const start = [0, 0, 0, 0, 0, -6, 6, 0],
  rest = [end, ...start.slice(1)];
// Key timing is in seconds. Body: travel from rest in cm (side, drop, advance),
// pelvis yaw, combined shoulder yaw, flexion, side bend (degrees).
// Arm: upper elevation, yaw relative to the scene, abduction, forearm elevation,
// yaw, roll, wrist hinge. World targets let the hand trail the turning chest.
// Foot: side, travel X/Z in cm, yaw, clearance, toe-off/plant/unweight/return,
// rear heel roll (degrees), first apex and return apex fractions.
const book = {
  vesper: {
    foot: [-1, -5, 76, -7, 14, 0.135, 0.497, 0.924, 1.254, 33, 0.44, 0.52],
    body: [
      start,
      [0.16, 11, 12, -5, -14, -27, 21, -6],
      [0.285, 15, 16, -6, -23, -56, 28, -11],
      [0.404, 7, 11, 8, -3, -39, 19, -6],
      [0.495, -6, 13, 29, 22, -7, 21, 1],
      [impact, -12, 19, 46, 36, 32, 36, 7],
      [0.714, -16, 24, 49, 39, 64, 45, 12],
      [0.843, -12, 18, 39, 28, 55, 31, 7],
      [1.04, 7, 11, 14, 12, 19, 17, -5],
      [1.189, 13, 7, 4, -6, -8, 8, -7],
      [1.328, 3, 5, -2, -6, -14, 11, 1],
      rest,
    ],
    arm: [
      [0, 5, 0, 12, 20, 0, 0, 0],
      [0.18, -17, -35, 43, 53, -39, 8, 2],
      [0.339, 33, -65, 57, 117, -44, 13, 5],
      [0.443, 71, -48, 39, 125, -23, 19, 6],
      [0.524, 89, -9, 20, 105, -3, 17, 4],
      [impact, 88, 16, 9, 85, 19, 15, 4],
      [0.687, 67, 53, 3, 63, 78, 19, 9],
      [0.79, 35, 58, 5, 48, 89, 12, 8],
      [0.993, 14, 33, 17, 32, 73, 7, 18],
      [1.22, -8, -9, 28, 22, -15, 10, 5],
      [end, 0, 0, 12, 23, 0, 0, 0],
    ],
  },
  guard: {
    // A short heavy step. The shield arrives first, the shoulder sinks
    // past the knee, then the arm comes home as the rear heel settles.
    foot: [1, 13, 55, 14, 17, 0.168, 0.492, 0.955, 1.337, 26, 0.41, 0.53],
    body: [
      start,
      [0.119, -6, 9, -6, -10, -17, 13, 4],
      [0.25, -15, 13, -11, -22, -36, 12, 8],
      [0.358, -12, 7, -4, -20, -39, -2, 11],
      [0.459, -6, 8, 13, -8, -31, 0, 7],
      [0.525, 3, 15, 23, 4, -12, 16, 3],
      [impact, 10, 23, 32, 12, 9, 30, -2],
      [0.676, 13, 27, 36, 15, 23, 39, -7],
      [0.775, 12, 26, 34, 13, 28, 37, -6],
      [0.92, 1, 21, 22, 6, 16, 24, 0],
      [1.064, -10, 14, 7, -7, 1, 18, 5],
      [1.197, -14, 9, -1, -13, -11, 9, 7],
      [1.34, -3, 6, -4, -3, -15, 11, 2],
      rest,
    ],
    arm: [
      [0, 0, 0, 13, 25, 0, 0, 0],
      [0.148, -7, -28, 28, 60, -9, 6, 1],
      [0.26, 25, -29, 39, 108, -14, 13, 5],
      [0.37, 74, -19, 35, 149, -20, 19, 7],
      [0.43, 88, -14, 29, 153, -19, 17, 11],
      [0.506, 92, -4, 19, 126, -9, 16, 17],
      [impact, 64, 4, 10, 66, 10, 10, 29],
      [0.682, 34, 7, 11, 40, 14, 6, 30],
      [0.781, 24, 1, 14, 38, 11, 3, 28],
      [0.957, 14, -15, 20, 44, 0, 7, 23],
      [1.133, 2, -25, 28, 65, -26, 1, 14],
      [1.262, 1, -19, 23, 44, -21, 3, 9],
      [end, 0, 0, 14, 24, 0, 0, 0],
    ],
  },
  knight: {
    // A skimming cross-step. The hip leads a long horizontal arc.
    // Widen the exit and roll the shoulders back before the recovery step.
    foot: [-1, 7, 84, 25, 13, 0.11, 0.472, 0.916, 1.275, 36, 0.44, 0.44],
    body: [
      start,
      [0.135, 10, 10, -7, -14, -25, 15, -4],
      [0.247, 16, 18, -5, -31, -62, 23, -11],
      [0.348, 10, 16, 8, -15, -68, 19, -13],
      [0.442, 0, 13, 24, 12, -42, 18, -10],
      [0.519, -5, 15, 36, 34, -7, 20, -6],
      [impact, -10, 19, 44, 48, 28, 21, 0],
      [0.708, -13, 23, 49, 55, 73, 28, 7],
      [0.801, -9, 21, 46, 51, 85, 24, 10],
      [0.938, 3, 15, 32, 35, 64, 14, 6],
      [1.088, 14, 10, 12, 11, 29, 11, -4],
      [1.205, 12, 7, 1, -3, -4, 9, -6],
      [1.331, 2, 5, -4, -6, -15, 12, -1],
      rest,
    ],
    arm: [
      [0, 6, -9, 11, 25, 0, 0, 0],
      [0.145, 9, -27, 39, 39, -37, 26, 6],
      [0.289, 53, -71, 44, 68, -61, 51, 13],
      [0.401, 71, -69, 31, 75, -58, 62, 19],
      [0.496, 82, -35, 19, 79, -28, 63, 23],
      [impact, 83, 10, 11, 81, 26, 63, 30],
      [0.685, 78, 51, 7, 81, 83, 56, 28],
      [0.785, 61, 64, 1, 84, 112, 47, 19],
      [0.94, 43, 49, 8, 68, 101, 34, 11],
      [1.106, 16, 12, 16, 51, 62, 18, 14],
      [1.257, -3, -20, 23, 33, 4, 9, 11],
      [1.363, -4, -12, 18, 24, -9, 2, 3],
      [end, 2, 0, 12, 22, 0, 0, 0],
    ],
  },
  king: {
    // Load low and rise onto the support leg. The head turns first;
    // the raised boot lands before the body drops into the deep follow.
    foot: [-1, -12, 83, -14, 29, 0.132, 0.517, 1.009, 1.36, 31, 0.61, 0.47],
    body: [
      start,
      [0.13, 10, 13, -7, -11, -23, 20, -6],
      [0.217, 15, 16, -10, -24, -43, 22, -11],
      [0.315, 18, 7, -4, -29, -49, 4, -12],
      [0.405, 12, 5, 7, -13, -41, -10, -11],
      [0.481, 2, 9, 22, 9, -19, -2, -4],
      [0.54, -10, 16, 35, 26, 2, 15, 1],
      [impact, -16, 23, 43, 35, 23, 27, 6],
      [0.705, -21, 31, 51, 38, 48, 45, 12],
      [0.823, -19, 30, 48, 35, 50, 42, 10],
      [0.931, -13, 24, 39, 31, 36, 33, 6],
      [1.064, 3, 18, 20, 13, 21, 26, -2],
      [1.198, 15, 13, 6, 0, 3, 13, -8],
      [1.319, 9, 6, -1, -6, -9, 8, -4],
      rest,
    ],
    arm: [
      [0, 0, 0, 17, 24, 0, 0, 0],
      [0.157, -21, -19, 42, 44, -24, 12, 5],
      [0.26, 22, -34, 48, 98, -30, 16, 9],
      [0.355, 84, -32, 38, 149, -37, 20, 8],
      [0.417, 110, -22, 32, 169, -28, 15, 7],
      [0.465, 113, -16, 24, 161, -16, 17, 10],
      [0.523, 98, -5, 15, 121, -3, 22, 17],
      [impact, 60, 8, 10, 62, 21, 29, 29],
      [0.682, 45, 23, 14, 52, 42, 22, 28],
      [0.764, 41, 30, 16, 49, 54, 15, 28],
      [0.898, 34, 32, 13, 46, 62, 7, 24],
      [1.09, 25, 15, 12, 54, 39, 12, 21],
      [1.252, -8, -11, 24, 39, -14, 7, 13],
      [1.34, -5, -14, 19, 27, -20, 3, 6],
      [end, 0, 0, 18, 22, 0, 0, 0],
    ],
  },
};

// Monotone Hermite segments give overlapping arcs without overshooting contacts.
function spline(keys, t) {
  let i = 0;
  while (i + 2 < keys.length && keys[i + 1][0] < t) i++;
  const a = keys[i],
    b = keys[i + 1],
    span = b[0] - a[0],
    f = clamp((t - a[0]) / span, 0, 1);
  return a.map((x, k) => {
    const rate = (u, v) => (v[k] - u[k]) / (v[0] - u[0]);
    const join = (u, v) => (u * v > 0 ? (2 * u * v) / (u + v) : 0);
    const m = rate(a, b);
    const left = i ? join(rate(keys[i - 1], a), m) : 0;
    const right = i + 2 < keys.length ? join(m, rate(b, keys[i + 2])) : 0;
    return lerp(x, b[k], f * f * (3 - 2 * f)) + span * f * (1 - f) * (left * (1 - f) - right * f);
  });
}

// Smooth pose targets before the IK pass. Filtering solved ankle keys would
// create skating on the planted leg and cut through the floor on takeoff.
function curve(keys, t) {
  const a = spline(keys, t);
  const width = Math.min(0.011, t / 5, (end - t) / 5);
  if (width <= 0) return a;
  let total = 1;
  for (let k = 1; k <= 5; k++) {
    const w = Math.exp(-0.5 * (k / 2.05) ** 2);
    const left = spline(keys, t - width * k),
      right = spline(keys, t + width * k);
    for (let i = 1; i < a.length; i++) a[i] += w * (left[i] + right[i]);
    total += 2 * w;
  }
  for (let i = 1; i < a.length; i++) a[i] /= total;
  return a;
}
// Support the actual boot sole instead of a point at the ankle. Integrate
// the sole's support function so the rear foot rolls without toe skating.
export function roll(leg, pitch) {
  const h = leg.foot.origin[1];
  const support = (a) => {
    const c = Math.cos(a),
      s = Math.sin(a);
    let d = -Infinity;
    for (const [y, z] of leg.sole) d = Math.max(d, (h - y) * c + z * s);
    return d;
  };
  const a = pitch * rad;
  let dz = 0;
  for (let i = 0; i < 8; i++) dz += (support((a * (i + 0.5)) / 8) * a) / 8;
  return [support(a) - support(0), dz];
}
function feet(r, t, plan, shift, pelvis, yaw, weight) {
  const [lead, dx, dz, open, air, off, land, lift, back, push, apex, ret] = plan;
  const goals = new Map();
  const flight = (start, stop, peak) => {
    const mid = lerp(start, stop, peak);
    return ease(t, start, mid) * (1 - ease(t, mid, stop));
  };
  const out = ease(t, off, land),
    home = ease(t, lift, back);
  const step = out - home,
    up = flight(off, land, apex),
    down = flight(lift, back, ret);
  const heel = ease(t, land - 0.13, impact + 0.065) * (1 - ease(t, lift - 0.17, lift + 0.055));
  for (const l of r.limbs) {
    const front = l.sign === lead;
    const foot = at(l.foot);
    const toe = front ? up * lerp(20, -15, out) + down * lerp(-6, 21, home) : push * heel;
    const [height, forward] = roll(l, toe);
    const turn = front ? open * step : 0;
    foot.y += height;
    if (front) {
      foot.x += 0.01 * dx * step - 0.045 * up * lead + 0.041 * down * lead;
      foot.y += 0.01 * air * up + 0.115 * down;
      foot.z += 0.01 * dz * step;
    } else foot.z += forward;
    const knee = rad * (l.sign * (8 + 8 * weight) + yaw * 0.29 + turn * 0.55);
    goals.set(l, [foot, rot(toe, turn), knee]);
    const a = at(l.thigh).sub(at(r.hips)).applyQuaternion(pelvis).add(at(r.hips));
    const reach =
      at(l.thigh).distanceTo(at(l.knee)) + at(l.knee).distanceTo(at(l.foot)) - 0.0001 - 0.009 * weight;
    const horizontal = (a.x + shift.x - foot.x) ** 2 + (a.z + shift.z - foot.z) ** 2;
    const limit = foot.y - a.y + Math.sqrt(Math.max(0.002, reach ** 2 - horizontal));
    // Soft minimum eases the weight drop when either leg approaches extension.
    shift.y = Math.min(limit, shift.y) - Math.max(0, 0.022 - Math.abs(limit - shift.y)) ** 2 / 0.088;
  }
  return (limb) => goals.get(limb);
}

const down = V(0, -1, 0);
function arms(r, l, p, torso, keys, t, weight, offhand, move, capture) {
  const right = l.sign < 0,
    shield = !right && r.role === 'guard';
  const [, lift, heading, spread, lower, aim, roll, bend] = curve(keys, t);
  const upperAxis = at(l.elbow).sub(at(l.arm)).normalize();
  const upperBind = Q().setFromUnitVectors(upperAxis, down);
  const lowerBind = Q().setFromUnitVectors(l.axis, down);
  let u, f, w;
  if (right) {
    u = rot(-lift, heading, -spread).multiply(upperBind);
    f = rot(-lower, aim, 0).multiply(lowerBind);
    const prop = V(0, 1, 0).applyQuaternion(r.role === 'hero' ? rot(98, 41, 1) : (r.mount ?? Q()));
    const hinge = l.axis.clone().cross(prop).normalize();
    w = !r.mount
      ? rot(-6 - bend, 2, -roll * 0.54)
      : Q()
          .setFromAxisAngle(l.axis, roll * rad)
          .multiply(Q().setFromAxisAngle(hinge, -bend * rad));
  } else {
    const load = ease(t, 0.01, 0.33) * (1 - ease(t, 0.375, 0.635));
    const sweep = ease(t, 0.345, 0.726) * (1 - ease(t, 0.79, 1.29));
    const balance = ease(t, 0.74, 1.01) * (1 - ease(t, 1.08, 1.35));
    if (r.role === 'hero') {
      const retract = move === 'Return';
      const ready = ease(t, 0.08, 0.325) * (1 - ease(t, 0.387, 0.72));
      const release = ease(t, 0.386, 0.709) * (1 - ease(t, 0.863, 1.294));
      if (offhand === 'ward') {
        const block = ease(t, 0.125, 0.398) * (1 - ease(t, 0.839, 1.215)),
          push = ease(t, 0.52, 0.615) * (1 - ease(t, 0.615, 0.806));
        u = rot(-27 - 36 * block + 10 * push, -14, 18 - 5 * block).multiply(upperBind);
        f = rot(-70 - 38 * block + 15 * push, -19 - 6 * block, 7).multiply(lowerBind);
        w = rot(6 - 21 * block, 9 - 17 * block, -12);
      } else if (offhand === 'sun') {
        u = rot(
          -25 - 21 * ready - 52 * release,
          9 - 26 * ready + 46 * release,
          14 + 15 * release,
        ).multiply(upperBind);
        f = rot(
          -72 - 60 * ready - 42 * release,
          4 - 51 * ready + 58 * release,
          12 + 13 * release,
        ).multiply(lowerBind);
        w = rot(6 - 16 * release, 22 - 52 * release, 9);
      } else {
        const drive = retract ? release : ready,
          counter = retract ? ready : release;
        u = rot(
          -21 - 33 * drive + 53 * counter,
          -6 - 14 * drive + 23 * balance,
          14 + 12 * drive + 24 * counter,
        ).multiply(upperBind);
        f = rot(
          -62 - 42 * drive + 55 * counter,
          -9 - 19 * drive + 39 * counter + 28 * balance,
          12 + 12 * counter,
        ).multiply(lowerBind);
        w = rot(4 - 13 * counter, 12 + 18 * drive, 6 + 8 * counter);
      }
    } else if (r.role === 'boss' && offhand) {
      const raise = ease(t, 0.03, 0.386) * (1 - ease(t, 0.458, 0.694));
      const drive = ease(t, 0.445, 0.673) * (1 - ease(t, 0.882, 1.317));
      const open = offhand === 'halo',
        down = offhand === 'collapse';
      u = rot(
        -16 - (open ? 41 : 98) * raise + (open ? -47 : down ? 4 : -56) * drive,
        9 - 31 * raise + (open ? 42 : -6) * drive,
        21 + 16 * raise + (open ? 31 : 1) * drive,
      ).multiply(upperBind);
      f = rot(
        -45 - (open ? 57 : 108) * raise + (open ? -41 : down ? 29 : -21) * drive,
        11 - 42 * raise + (open ? 45 : -17) * drive,
        11 + 9 * raise,
      ).multiply(lowerBind);
      w = rot(6 - 19 * raise - 12 * drive, 10 - 21 * raise, 4 + 14 * drive);
    } else if (shield) {
      const catchStep = ease(t, 0.29, 0.505) * (1 - ease(t, 0.51, 0.733));
      u = rot(-31 - 16 * load + 16 * sweep - 15 * catchStep, 16 + 12 * load, 20 + 15 * sweep).multiply(
        upperBind,
      );
      f = rot(
        -76 - 26 * load + 13 * sweep - 7 * catchStep,
        8 - 7 * load + 18 * sweep + 5 * catchStep,
        7,
      ).multiply(lowerBind);
      w = rot(5 - 12 * sweep, 7, 6);
    } else {
      const broad = r.role === 'king' || r.role === 'knight';
      u = rot(
        -15 - 37 * load + (broad ? 57 : 42) * sweep - 12 * balance,
        8 - 31 * load + 22 * balance,
        24 + (broad ? 22 : 8) * sweep + 14 * balance,
      ).multiply(upperBind);
      f = rot(
        -51 - 38 * load + 49 * sweep - 9 * balance,
        17 - 51 * load + 36 * sweep + 29 * balance,
        20 + 23 * sweep,
      ).multiply(lowerBind);
      w = rot(6 - 14 * sweep, 9 + 15 * load, 5 + 9 * sweep);
    }
  }
  capture?.arm(l, u, f);
  const giant = r.role === 'boss' && right;
  const a = giant
    ? rot(2, -1, -5)
    : rot(right ? 2 : -11, l.sign * 1.1, -l.sign * (r.role === 'king' ? 1.66 : 8));
  const b = rot(giant ? -9.17 : right ? -20.63 : -36.67, -l.sign * 14.9, -l.sign * 4.01);
  const c = rot(4.76, l.sign * 9.74, l.sign * 3.61);
  p.set(l.arm.bone, 'rotation', a.slerp(relative(torso, u), weight));
  p.set(l.elbow.bone, 'rotation', b.slerp(relative(u, f), weight));
  if (!(r.role === 'boss' && right)) p.set(l.hand.bone, 'rotation', c.slerp(w, weight));
}

export function attack(r, t, p, legs, move = 'Rake') {
  const { body, arm, foot, offhand } =
    r.role === 'hero' ? heroActions[move] : r.role === 'boss' ? eclipseAttacks[move] : book[r.role];
  const [, side, drop, advance, hip, shoulders, lean, bank] = curve(body, t);
  const shift = V(side, -drop, advance).multiplyScalar(0.01);
  const weight = ease(t, 0, 0.177) * (1 - ease(t, 1.244, end));
  const pelvis = rot(0.14 * (lean - 6), hip, bank * 0.3);
  const capture = r.role === 'hero' ? knightPerformance(move, t) : null;
  if (capture) pelvis.slerp(capture.hips, 0.57 * capture.w);
  const goal = feet(r, t, foot, shift, pelvis, hip, weight);
  legs(p, r, shift, pelvis, goal);
  const spine = rot(3.66 + 0.46 * (lean - 6), 0.58 * (shoulders - hip) - 4, 1.49 + 0.32 * bank);
  const chest = rot(2.75 + 0.4 * (lean - 6), 0.42 * (shoulders - hip) + 4, -1.03 + 0.38 * bank);
  const torso = pelvis.clone().multiply(spine).multiply(chest);
  if (capture) {
    torso.slerp(capture.torso, 0.65 * capture.w);
    spine.slerp(Q().slerp(relative(pelvis, torso), 0.56), capture.w);
    chest.copy(relative(pelvis.clone().multiply(spine), torso));
  }
  p.set(r.spine.bone, 'rotation', spine);
  p.set(r.chest.bone, 'rotation', chest);
  const [, , , , , prev] = curve(body, Math.max(0, t - 0.055));
  const head = rot(
    -10.4 - 0.52 * (lean - 6),
    8.6 - 0.73 * (shoulders + 6) + 0.14 * (shoulders - prev),
    1.26 - 0.63 * bank,
  );
  p.set(r.head.bone, 'rotation', head);
  if (r.mantle) {
    const cloth = (delay) => {
      const [, , , z, , y] = curve(body, Math.max(0, t - delay));
      return rot(
        4 + advance * 0.48 + 0.21 * (advance - z),
        0.37 * (y - shoulders) - hip * 0.26,
        0.22 * (y - shoulders) - bank * 0.4,
      );
    };
    p.set(r.mantle.bone, 'rotation', cloth(0.12));
    p.set(r.hem.bone, 'rotation', cloth(0.21));
  }
  for (const limb of r.limbs) arms(r, limb, p, torso, arm, t, weight, offhand, move, capture);
}
