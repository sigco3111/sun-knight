import { Euler, MathUtils, Vector3, Quaternion } from 'three';
import { readFileSync } from 'node:fs';
import { WALK_STRIDE, RUN_STRIDE } from '../src/footwork.js';

const motion = JSON.parse(
  readFileSync(new URL('../art/hero/performance.json', import.meta.url), 'utf8'),
);
const { lerp, smoothstep: ease } = MathUtils;
const V = (...v) => new Vector3(...v);
const Q = () => new Quaternion();
const rot = (x, y = 0, z = 0) => Q().setFromEuler(new Euler(x, y, z, 'YXZ'));
const rel = (a, b) => a.clone().invert().multiply(b);
const pos = (j) => V(...j.origin);
const align = (from, to) => Q().setFromUnitVectors(from.clone().normalize(), to.normalize());

// Imported bone axes belong to an extended T-pose. The knight has inclined
// arms and a staggered stance. Map the recorded segment directions through
// the actual bind offsets, keeping the original finger and twist chains.
export function stridePose(r, t, p, legs, roll, run) {
  const data = motion[run ? 'Run' : 'Advance'][Math.round(t * 96)];
  const [x, y, px, py, pz, tx, ty, tz, hx, hy, hz] = data;
  // Anticipate the next landing instead of dropping the pelvis on the
  // first sample where either leg reaches its extension limit.
  const transfer = Math.cos((t + (run ? -0.113 : 0.054)) * 4 * Math.PI);
  const shift = V(
    x,
    (run ? 0.68 : 0.52) * y - (run ? 0.092 : 0.054) - (run ? 0.012 : 0.014) * transfer,
    run ? 0.004 : 0,
  );
  const pelvis = rot(px * 0.45, py * 0.86, pz * 0.46);
  const body = rot(tx * 0.94 + (run ? 0.206 : 0.045), ty * (run ? 0.58 : 1), tz * 0.58);
  const spine = Q().slerp(rel(pelvis, body), 0.54);
  p.set(r.spine.bone, 'rotation', spine);
  p.set(r.chest.bone, 'rotation', rel(pelvis.clone().multiply(spine), body));
  p.set(r.head.bone, 'rotation', rel(body, rot(hx * 0.45 + 0.027, hy * 0.7, hz * 0.48)));
  const targets = new Map();
  for (const [i, l] of r.limbs.entries()) {
    const right = i === 0,
      s = l.sign,
      k = 11 + i * 10;
    const upper = V().fromArray(data, k),
      fore = V().fromArray(data, k + 3);
    // Leave room for the pauldrons and keep the weighted right arm quieter.
    upper.x = right ? (run ? -0.38 : -0.29) + 0.38 * upper.x : Math.max(0.19, 0.13 + 0.66 * upper.x);
    if (right) {
      upper.z = upper.z * (run ? 0.51 : 0.6) + 0.073;
      fore.x = fore.x * 0.28 - 0.102;
      fore.z = fore.z * 0.28 + (run ? 0.52 : 0.304);
      fore.y = 0.51 * fore.y - (run ? 0.31 : 0.44);
    } else {
      fore.x = fore.x * 0.64 + 0.028;
      fore.z += 0.063;
    }
    const u = align(pos(l.elbow).sub(pos(l.arm)), upper);
    const f = align(l.axis, fore);
    p.set(l.arm.bone, 'rotation', rel(body, u));
    p.set(l.elbow.bone, 'rotation', rel(u, f));
    p.set(
      l.hand.bone,
      'rotation',
      right
        ? Q()
            .setFromAxisAngle(l.axis, 0.4)
            .multiply(rot(0.255 + 0.03 * upper.z, -0.03, -0.065))
        : rot(0.04, 0.086, 0.035),
    );
    const phase = (t + (right ? 0.5 : 0)) % 1;
    const [trackX, lift, trackZ, slope] = data.slice(k + 6, k + 10);
    const pitch = slope * (run ? 0.8 : 0.86);
    const [rise, dz] = roll(l, (pitch * 180) / Math.PI);
    const stride = run ? RUN_STRIDE : WALK_STRIDE;
    const stance = run ? 0.305 : 0.575;
    const load = ease(phase, stance - 0.01, stance + 0.16);
    const landing = ease(phase, 0.86, 1);
    // Heel -> flat sole -> toe. Cancel root travel for the contact interval;
    // only use measured free foot travel after weight leaves this boot.
    const reach = (run ? 0.27 : 0.315) - stride * phase + dz;
    const recovered = lerp(reach, trackZ - 0.032, load);
    const free = lerp(recovered, reach + stride, landing);
    // Bring the ankle underneath the knee before contact. An unmodified
    // toe pivot from the source extends the shorter leg too early.
    const travel = free - (run ? 0.071 : 0.032) * ease(phase, 0.77, 0.92) * (1 - ease(phase, 0.92, 1));
    const goal = V(
      s * (run ? 0.131 : 0.119) + (trackX - s * 0.074) * 0.33 * load * (1 - landing),
      l.foot.origin[1] + rise + lift * (run ? 0.66 : 0.88),
      travel,
    );
    const ankle = rot(pitch, s * 0.068);
    targets.set(l, [goal, ankle, s * 0.13]);
    // Soft reach limit at full extension. The real mesh has a different
    // boot thickness on each side and a shorter femur than the FBX rig.
    const socket = pos(l.thigh).sub(pos(r.hips)).applyQuaternion(pelvis).add(pos(r.hips));
    const length =
      pos(l.thigh).distanceTo(pos(l.knee)) + pos(l.knee).distanceTo(pos(l.foot)) - (run ? 0.009 : 0.008);
    const limit =
      goal.y -
      socket.y +
      Math.sqrt(
        Math.max(
          0.001,
          length ** 2 - (goal.x - socket.x - shift.x) ** 2 - (goal.z - socket.z - shift.z) ** 2,
        ),
      );
    shift.y = Math.min(shift.y, limit) - Math.max(0, 0.046 - Math.abs(shift.y - limit)) ** 2 / 0.184;
  }
  legs(p, r, shift, pelvis, (l) => targets.get(l));
}

// The first two beats come from one continuous take. The final beat
// comes from a separate heavier performance. Spell and ward poses are
// deliberately authored to the effect, not taken from a generic slash.
export function performance(name, t) {
  const values = motion[name];
  if (!values) return null;
  const a = values[Math.round((t / 1.46) * 120)];
  const w = ease(t, 0.01, 0.28) * (1 - ease(t, 0.88, 1.43));
  const torso = rot(a[3] * 0.67 + 0.078, a[4] * 0.83, a[5] * 0.76);
  const hips = rot(a[0] * 0.38, a[1] * 0.71, a[2] * 0.48);
  return {
    w,
    torso,
    hips,
    arm(l, u, f) {
      const from = l.sign < 0 ? 6 : 12;
      const upper = V().fromArray(a, from),
        fore = V().fromArray(a, from + 3);
      const axis = pos(l.elbow).sub(pos(l.arm)).normalize();
      // Retain the longitudinal alignment of the gauntlet. Using the
      // source wrist here would negate the grip calibration of this scan.
      function steer(q, axis, direction, weight) {
        const correction = align(axis.clone().applyQuaternion(q), direction);
        q.premultiply(Q().slerp(correction, w * weight));
      }
      const main = l.sign < 0;
      steer(u, axis, upper, main ? 0.74 : 0.48);
      steer(f, l.axis, fore, main ? 0.57 : 0.38);
      if (main && name === 'Zenith') {
        // Bring the last beat onto the same contact line as the first two.
        // Rotate both segments about the shoulder, preserving elbow flexion.
        const drop = ease(t, 0.27, 0.56) * (1 - ease(t, 0.65, 0.98));
        const center = rot(0.028 * drop, -0.15 * drop);
        u.premultiply(center);
        f.premultiply(center);
      }
    },
  };
}
