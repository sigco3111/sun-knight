import { readFileSync } from 'node:fs';
import { Vector3, Euler, Quaternion, MathUtils } from 'three';
import { RECOIL_TIME } from '../src/encounter.js';
const V = (...p) => new Vector3(...p);
const Q = () => new Quaternion();
const rot = (x = 0, y = 0, z = 0) => Q().setFromEuler(new Euler(x, y, z, 'YXZ'));
const { smoothstep: smooth, clamp, lerp } = MathUtils;
const relative = (parent, world) => parent.clone().invert().multiply(world);
const down = V(0, -1, 0);
const norm = (v) => v.clone().normalize();
const direction = (a, b) => norm(b.clone().sub(a));

// Landmark timing for each take. Values after the frame are prop-clearance
// guides in radians, not additional joint rotations from the performer.
// time, frame in trimmed video, arm elevation, heading, forearm roll, wrist flexion
const motion = {
  recoil: [
    [0, 0, 0.36, 0, 0, 0],
    [0.085, 22, 0.83, -0.79, 0.11, 0.03],
    [0.185, 49, 1.16, -1.19, 0.24, 0.14],
    [0.32, 67, 0.73, -0.89, 0.13, 0.15],
    [0.51, 103, 0.46, -0.49, 0.08, 0.1],
    [0.68, 125, 0.51, 0.08, 0.1, 0.08],
    [RECOIL_TIME, 149, 0.32, 0, 0, 0],
  ],
};
const strength = {
  hero: 0.71,
  vesper: 1,
  guard: 0.63,
  knight: 0.84,
  king: 0.54,
  boss: 0.42,
  archer: 0.85,
};
const cache = new Map();
function take(name) {
  if (!cache.has(name)) {
    const clip = JSON.parse(
      readFileSync(new URL('../art/mocap/' + name + '/native77.json', import.meta.url)),
    );
    if (clip.fps !== 30 || clip.tracks.Hips.length !== motion[name].at(-1)[1] + 1)
      throw Error('Mismatched capture ' + name);
    cache.set(name, clip.tracks);
  }
  return cache.get(name);
}

// Shape-preserving cubic interpolation keeps the clock monotone through holds.
function markers(name, t) {
  const m = motion[name];
  let i = 0;
  while (i < m.length - 2 && m[i + 1][0] < t) i++;
  const lo = m[i],
    hi = m[i + 1],
    span = hi[0] - lo[0],
    u = clamp((t - lo[0]) / span, 0, 1);
  return lo.map((v, k) => {
    const diff = (a, b) => (b[k] - a[k]) / (b[0] - a[0]);
    const slope = (a, b) => (a * b > 0 ? (2 * a * b) / (a + b) : 0);
    const sec = diff(lo, hi);
    const a = i === 0 ? 0 : slope(diff(m[i - 1], lo), sec);
    const b = i === m.length - 2 ? 0 : slope(sec, diff(hi, m[i + 2]));
    return lerp(v, hi[k], u * u * (3 - 2 * u)) + span * u * (1 - u) * (a * (1 - u) - b * u);
  });
}
function capture(name, frame) {
  const src = take(name);
  return (joint) => {
    // The source faces the camera. In our game right is -X, forward is +Z.
    const track = src[joint],
      p = V();
    let sum = 0;
    for (let j = Math.floor(frame) - 7; j <= Math.floor(frame) + 8; j++) {
      const w = Math.exp(-0.5 * ((j - frame) / 2.4) ** 2);
      const [x, y, z] = track[clamp(j, 0, track.length - 1)];
      p.addScaledVector(V(-x, y, -z), w);
      sum += w;
    }
    return p.divideScalar(sum);
  };
}
function swing(axis, guide, goal, influence, limit) {
  const start = axis.clone().applyQuaternion(guide);
  const change = Q().setFromUnitVectors(start, goal);
  return Q().slerp(Q().rotateTowards(change, limit), influence).multiply(guide);
}
const worldAxis = (joint, parent) => direction(V(...parent.origin), V(...joint.origin));
function armPose(r, l, p, torso, live, marker, weight, drive) {
  const right = l.sign < 0;
  const side = right ? 'Right' : 'Left';
  const shield = !right && (r.role === 'guard' || r.role === 'archer');
  const carrying = right && r.role === 'boss';
  const [, , elev, heading, roll, bend] = marker;
  const measuredUpper = direction(live(side + 'Arm'), live(side + 'ForeArm'));
  const measuredLower = direction(live(side + 'ForeArm'), live(side + 'Hand'));
  const upperAxis = worldAxis(l.elbow, l.arm),
    lowerAxis = l.axis;
  const readyUpper = rot(
    right ? 0.035 : -0.193,
    l.sign * 0.019,
    carrying ? -0.09 : -l.sign * (r.role === 'king' ? 0.029 : 0.14),
  );
  const readyLower = rot(carrying ? -0.16 : right ? -0.36 : -0.64, -l.sign * 0.26, -l.sign * 0.07);
  const readyPalm = rot(0.083, l.sign * 0.17, l.sign * 0.063);
  let upper, lower, wrist;
  if (right) {
    const aimUpper = rot(-elev * 0.73, heading - 0.25, -0.23).multiply(
      Q().setFromUnitVectors(upperAxis, down),
    );
    const aimLower = rot(-elev, heading).multiply(Q().setFromUnitVectors(lowerAxis, down));
    upper = swing(upperAxis, aimUpper, measuredUpper, 0.64, 1.04);
    lower = swing(lowerAxis, aimLower, measuredLower, 0.58, 1.08);
    // Keep the grip fixed and let only the bracer supply axial roll.
    const propAxis = V(0, 1, 0).applyQuaternion(
      r.role === 'hero' || !r.mount ? rot(1.73, -0.1, 0.025) : r.mount,
    );
    const hinge = lowerAxis.clone().cross(propAxis).normalize();
    wrist = Q().setFromAxisAngle(lowerAxis, roll).multiply(Q().setFromAxisAngle(hinge, -bend));
  } else {
    // Keep a supported pose on the shield arm.
    const open = shield ? 0.17 : 0.45;
    const guide = rot(shield ? -0.45 - 0.18 * drive : -0.28 + 0.22 * drive, shield ? 0.26 : 0.13, open);
    const brace = rot(shield ? -1.24 - 0.19 * drive : -0.75, shield ? 0.19 : 0.35, shield ? 0.12 : 0.36);
    upper = swing(upperAxis, guide, measuredUpper, shield ? 0.12 : 0.66, 1.14);
    lower = swing(lowerAxis, brace, measuredLower, shield ? 0.12 : 0.68, 1.17);
    wrist = rot(0.08 - 0.19 * drive, 0.11, 0.08);
  }
  const influence = weight * strength[r.role] * (right ? 0.72 : 0.85);
  p.set(l.arm.bone, 'rotation', readyUpper.slerp(relative(torso, upper), influence));
  p.set(l.elbow.bone, 'rotation', readyLower.slerp(relative(upper, lower), influence));
  if (!carrying) p.set(l.hand.bone, 'rotation', readyPalm.slerp(wrist, influence));
}
export function react(r, t, p, legs) {
  const role = r.role,
    name = 'recoil';
  const marker = markers(name, t),
    live = capture(name, marker[1]);
  const weight = smooth(t, 0, 0.117) * (1 - smooth(t, 0.65, RECOIL_TIME));
  const k = weight * strength[role];
  const drive = Math.exp(-(((t - 0.18) / 0.16) ** 2));
  const lean = direction(live('Hips'), live('Neck1'));
  const shoulders = direction(live('RightArm'), live('LeftArm'));
  const headUp = direction(live('Head'), live('HeadEnd'));
  const yaw = clamp(Math.atan2(-shoulders.z, shoulders.x), -1.18, 1.28);
  const pitch = clamp(Math.atan2(lean.z, lean.y), -0.42, 0.78);
  const roll = clamp(-Math.atan2(lean.x, lean.y), -0.64, 0.64);
  const turn = lerp(-0.095, yaw, k);
  const crouch = clamp((take(name).Hips[0][1] - live('Hips').y) * 0.44, 0, 0.145);
  const shift = V(
    clamp(lean.x * 0.115, -0.091, 0.091) * k,
    -k * (0.034 + crouch + 0.038 * drive),
    -0.115 * drive * k,
  );
  const pelvis = rot(0, turn * 0.21, roll * 0.1 * k);
  legs(p, r, shift, pelvis, ({ foot }) => [V(...foot.origin), Q()]);
  const spine = rot(0.064 + pitch * 0.44 * k, 0.55 * turn - 0.044, 0.026 + roll * 0.45 * k);
  const chest = rot(
    0.048 + pitch * 0.39 * k + 0.083 * drive * k,
    0.24 * turn + 0.044,
    -0.018 + k * (roll * 0.21 + clamp(shoulders.y, -0.41, 0.41) * 0.38),
  );
  const torso = pelvis.clone().multiply(spine).multiply(chest);
  p.set(r.spine.bone, 'rotation', spine);
  p.set(r.chest.bone, 'rotation', chest);
  p.rot(
    r.head,
    -0.183 + k * (0.39 * clamp(headUp.z, -0.45, 0.45) - 0.32 * pitch),
    0.15 - 0.56 * turn * k,
    0.022 - 0.24 * headUp.x * k,
  );
  if (r.mantle) {
    const lag = markers(name, Math.max(0, t - 0.09));
    const past = capture(name, lag[1]);
    const line = direction(past('RightArm'), past('LeftArm'));
    p.rot(r.mantle, 0.053 + 0.31 * drive, -0.32 * line.z * k, 0.17 * roll * k);
    p.rot(r.hem, 0.065 + 0.28 * drive, -0.21 * line.z * k, 0.18 * line.y * k);
  }
  for (const limb of r.limbs) armPose(r, limb, p, torso, live, marker, weight, drive);
}

// After retiming, several video frames may share a single game tick.
// Filter in game time too. Leave the solved pelvis and foot chains intact.
export function settleReaction(tracks) {
  const sigma = 2.6;
  for (const { bone, data, path } of tracks.values()) {
    if (path !== 'rotation' || /Hips|Leg|Foot/.test(bone.getName())) continue;
    const q = Array.from({ length: data.length / 4 }, (_, i) =>
      Q()
        .fromArray(data, i * 4)
        .normalize(),
    );
    for (let i = 1; i < q.length; i++) {
      if (q[i].dot(q[i - 1]) < 0) q[i].set(...q[i].toArray().map((n) => -n));
    }
    for (let i = 0; i < q.length; i++) {
      const sum = [0, 0, 0, 0];
      const radius = Math.min(i, 8, q.length - 1 - i);
      for (let k = -radius; k <= radius; k++) {
        const w = Math.exp(-0.5 * (k / sigma) ** 2);
        q[i + k].toArray().forEach((v, j) => (sum[j] += v * w));
      }
      Q()
        .fromArray(sum)
        .normalize()
        .toArray(data, 4 * i);
    }
  }
}
