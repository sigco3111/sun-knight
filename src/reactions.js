import { Vector3, Quaternion, Euler, MathUtils } from 'three';
import { flight } from './impact.js';

const { sin, cos, min, max, hypot } = Math;
const { smoothstep: ease, clamp } = MathUtils;
const rot = (x, y, z) => new Quaternion().setFromEuler(new Euler(x, y, z, 'YXZ'));

// Add the tangential part of the hit to the impulse away from the hero.
// Hit direction stays fixed in the world as a live adversary turns.
function direction(h) {
  const side = h.side * (h.kill ? 0.77 : 1.34);
  const length = hypot(1, side);
  return [(h.dx + h.dz * side) / length, (h.dz - h.dx * side) / length];
}

// Evaluate a contact in root space before Three updates the world matrices.
// Walk through the actual parents, including each rig's forearm twist joint.
function contactHeight(joint, hips) {
  const point = new Vector3();
  for (let b = joint; b; b = b.parent) {
    point.applyQuaternion(b.quaternion).add(b.position);
    if (b === hips) break;
  }
  return point.y;
}

// Called after rebuilding the avatar transform from the simulation each
// frame. Only a defeated enemy leaves its collision position.
export function displace(avatar, a, fxTime) {
  const h = a.impact;
  if (!h?.kill || a.role === 'boss') return;
  const { x, z, hang } = h.flight ?? flight(a);
  const u = clamp((fxTime - h.start - 0.021) / hang, 0, 1);
  const slide = clamp((fxTime - h.start - 0.021 - hang) / 0.15, 0, 1);
  const distance = u * (1 - 0.21 * u) + 0.14 * slide * (2 - slide);
  avatar.position.x += distance * x;
  avatar.position.z += distance * z;
}

function tumble(a, age, x, z, { hips, spine, chest, head, left, right, legs, articulated }) {
  const h = a.impact;
  const { hang, scatter } = h.flight ?? flight(a);
  const u = clamp((age - 0.021) / hang, 0, 1);
  const open = ease(u, 0, 0.72);
  const settle = ease(age, hang, hang + 0.18);
  const tuck = sin(Math.PI * u) ** 2;
  const roll = 0.96 * open + (0.62 + 0.095 * scatter) * settle;
  const twist = -0.45 * h.side + 0.24 * scatter;
  // Pivot around the centre of mass. The boots trail the pelvis, one
  // knee folding first, then each shoulder yields on landing.
  hips.quaternion.premultiply(rot(z * roll, 0, -x * roll).multiply(rot(0, twist * open, 0)));
  for (const { sign, thigh, knee } of legs) {
    const lead = sign === (twist > 0 ? 1 : -1);
    thigh.rotateX(-(lead ? 0.5 : 0.19) * tuck);
    knee.rotateX((lead ? 0.63 : 0.31) * tuck);
  }
  left.rotateZ(0.48 * open - 0.36 * settle);
  right.rotateZ(-0.55 * open + 0.42 * settle);
  spine.rotateX(-0.12 * open + 0.22 * settle);
  chest.rotateY(-twist * open * 0.48);
  head.rotateX(-0.11 * open + 0.23 * settle);

  // Ballistic separation between the lowest limb and the stone floor.
  // Measure after the tilt, before the game's existing dissolve sinks
  // the model. A bent knee can land before either heel or toe.
  let floor = hips.position.y - 0.17;
  for (const leg of legs) {
    floor = min(floor, contactHeight(leg.knee, hips) - 0.088);
    const [foot, q] = articulated(leg);
    for (const dz of [-0.077, 0.197]) {
      const sole = new Vector3(0, -0.145, dz).applyQuaternion(q);
      floor = min(floor, foot.y + sole.y);
    }
  }
  floor = min(
    floor,
    contactHeight(left.getObjectByName('LeftHand'), hips) - 0.071,
    contactHeight(right.getObjectByName('RightHand'), hips) - 0.071,
  );
  const rise = 0.5 * 9.81 * hang * hang * u * (1 - u);
  hips.position.y += rise / a.scale - floor * ease(u, 0, 0.44);
}

export function reactToImpact(a, fxTime, rig) {
  const h = a.impact,
    age = fxTime - h.start;
  const boss = a.role === 'boss';
  if (age < 0 || (boss && h.kill) || (!h.kill && age >= 0.39)) return;
  const { hips, spine, chest, head, left, legs, articulated, solve } = rig;
  const [dx, dz] = direction(h);
  const x = dx * cos(a.yaw) - dz * sin(a.yaw);
  const z = dz * cos(a.yaw) + dx * sin(a.yaw);
  // The contact compresses the chest first. The head lags, then carries
  // through the rebound as the slower captured recoil takes over.
  const weight = boss ? (h.weak ? 0.215 : 0.1) : h.block ? 0.36 : a.strike >= 0 ? 0.28 : 1;
  const force = (h.power * weight) / (boss ? 1 : a.scale);
  const impulse = (0.31 + 0.69 * ease(age, 0, 0.056)) * (1 - ease(age, 0.068, 0.275));
  const follow = ease(age, 0.029, 0.109) * (1 - ease(age, 0.109, 0.34));
  const rebound = ease(age, 0.142, 0.237) * (1 - ease(age, 0.237, 0.39));
  const bend = force * (impulse - 0.15 * rebound);
  const pitch = z * 0.3 - h.lift * 0.17;
  const yaw = -0.33 * h.side;
  const bank = -x * 0.41;
  spine.quaternion.premultiply(rot(0.58 * pitch * bend, 0.37 * yaw * bend, 0.56 * bank * bend));
  chest.quaternion.premultiply(rot(0.42 * pitch * bend, 0.63 * yaw * bend, 0.44 * bank * bend));
  const whip = force * (follow - 0.43 * impulse - 0.15 * rebound);
  head.quaternion.premultiply(rot(0.84 * pitch * whip, 0.68 * yaw * whip, 0.66 * bank * whip));
  if (h.block) left.rotateX(0.136 * h.power * (impulse - 0.48 * follow));
  if (h.kill) tumble(a, age, x, z, rig);
  else if (!boss && a.recoil >= 0 && a.strike < 0 && follow > 0) {
    // Load the knee without changing the planted foot or the current
    // catch step. A heavy enemy in an uninterrupted attack keeps its aim.
    const targets = legs.map(articulated);
    const load = force * follow;
    hips.position.x += x * load * 0.087;
    hips.position.z += z * load * 0.055;
    hips.position.y -= load * (0.045 - 0.031 * h.lift);
    solve(targets, ease(follow, 0, 0.09));
  }
}
