import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { branches, chain, key, splitWrist, separateRoll } from './hands.mjs';
import { RELEASE, REST, DRAWN, drawWeight, ramp } from '../src/archery.js';

const v = (...a) => new Vector3(...a);
const rot = (x = 0, y = 0, z = 0) => new Quaternion().setFromEuler(new Euler(x, y, z, 'YXZ'));
const difference = (a, b) => v(...a.origin).sub(v(...b.origin));
const turn = (axis, r) => new Quaternion().setFromAxisAngle(axis, r);
const local = (parent, world) => parent.clone().invert().multiply(world);
const at = (p, q, offset) => offset.clone().applyQuaternion(q).add(p);
const yAxis = v(0, 1, 0);
export const GRIP = v(-0.017, -0.07, -0.003);
const pinch = v(0.0001, -0.1013, 0.0188);
const end = 0.648;
export const stringPoints = [[0, -end, REST[2]], REST, [0, end, REST[2]]];

// Sampled on the original archer, in thousandths of source height.
// The two neighbouring fingers share a web slightly below the first joint.
const stations = {
  Thumb: [
    [188, 497, 28],
    [186, 484, 32],
    [183, 472, 36],
    [183, 460, 38],
  ],
  Index: [
    [219, 468, 26],
    [216, 451, 26],
    [211, 435, 25],
    [203, 423, 24],
  ],
  Middle: [
    [223, 467, 11],
    [221, 450, 10],
    [213, 434, 10],
    [203, 422, 8],
  ],
  Ring: [
    [220, 469, -6],
    [218, 451, -6],
    [212, 438, -6],
    [203, 425, -6],
  ],
  Little: [
    [213, 471, -20],
    [210, 459, -21],
    [207, 449, -22],
    [200, 440, -23],
  ],
};
export const archerHand = (w, y) => w > 0.163 && y > 0.414 && y < 0.518;
export function rigArcher(mesh, limbs, pivot) {
  const digit = branches(
    mesh,
    stations,
    (w, y, z) => archerHand(w, y) && (y < 0.45 || (w < 0.197 && z > 0.023 && y < 0.49)),
  );
  for (const l of limbs) {
    l.axis = difference(l.hand, l.elbow).normalize();
    l.digits = Object.keys(stations).map((name) => chain(name, l, pivot, stations));
    splitWrist(l, pivot);
  }
  return (inf, i, l, x, y, z, amount) => {
    const add = (b, f) => {
      if (f > 0) inf.push([b.id, f * amount]);
    };
    const point = v(x, y, z).multiplyScalar(1000);
    const rank = digit(i);
    if (rank === undefined && y > 0.479) {
      const d = point
        .clone()
        .sub(v(...l.hand.origin).multiplyScalar(1000 / 1.96))
        .dot(l.axis);
      const hand = ramp(d, -14, 12);
      const roll = 3 * ramp(d, -109, -12);
      add(l.hand, hand);
      [l.elbow, ...l.twist].forEach((bone, n) => add(bone, (1 - hand) * (1 - Math.abs(roll - n))));
      return;
    }
    const k = rank ?? (z > 0.018 ? 1 : z > 0.001 ? 2 : z > -0.014 ? 3 : 4);
    const { joints, cuts } = l.digits[k];
    const f = ramp(cuts[0](point), -6, 8);
    const b = ramp(cuts[1](point), -5, 5);
    const c = ramp(cuts[2](point), -4, 4);
    add(l.hand, 1 - f);
    add(joints[0], f * (1 - b));
    add(joints[1], f * (b - c));
    add(joints[2], f * c);
  };
}

function frame(forward, up) {
  const z = forward.clone().normalize(),
    x = up.clone().cross(z).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, z.clone().cross(x), z));
}

// Solve for the elbow on a circle around the shoulder-to-contact line.
// A pole is specified per arm, so both elbows follow continuous arcs.
function solve(a, b, target, pole) {
  const dir = target.clone().normalize(),
    d = Math.min(a + b - 0.0002, Math.max(Math.abs(a - b) + 0.0002, target.length()));
  const along = (a * a - b * b + d * d) / (2 * d);
  return pole
    .projectOnPlane(dir)
    .normalize()
    .multiplyScalar(Math.sqrt(Math.max(0, a * a - along * along)))
    .addScaledVector(dir, along);
}

function reach(l, torso, shoulder, goal, pole, handQ, blend, p) {
  const { sign: s, arm, elbow, hand, axis } = l;
  const upper = difference(elbow, arm),
    lower = difference(hand, elbow);
  const to = goal.clone().sub(shoulder);
  if (handQ) to.sub(GRIP.clone().applyQuaternion(handQ));
  const mid = solve(upper.length(), lower.length() + (handQ ? 0 : pinch.length()), to, pole);
  const dir = to.clone().sub(mid).normalize();
  const u = new Quaternion().setFromUnitVectors(upper.normalize(), mid.normalize());
  const f = new Quaternion().setFromUnitVectors(axis, dir);
  if (!handQ) handQ = frame(dir, yAxis).multiply(frame(pinch, v(-0.19, 0, 1)).invert());
  const a0 = rot(s > 0 ? -0.193 : 0.035, s * 0.019, s > 0 ? 0.117 : 0.14);
  const e0 = rot(s > 0 ? -0.64 : -0.36, -s * 0.26, -s * 0.07);
  const h0 = rot(0.083, s * 0.17, s * 0.063);
  p.set(arm.bone, 'rotation', a0.slerp(local(torso, u), blend));
  p.set(elbow.bone, 'rotation', e0.slerp(local(u, f), blend));
  p.set(hand.bone, 'rotation', h0.slerp(local(f, handQ), blend));
}

const lift = (t) => ramp(t, 0.015, 0.349) * (1 - ramp(t, 1.084, 1.44));
const aim = (t) => ramp(t, 0.34, 0.737) * (1 - ramp(t, 1.02, 1.39));
const recoil = (t) => ramp(t, RELEASE, 0.983) * (1 - ramp(t, 0.99, 1.33));
function bowPose(t) {
  const a = aim(t),
    k = recoil(t);
  return rot(0.075 + 0.065 * a - 0.045 * k, 0.34 * (1 - a), -0.365 + 0.145 * a - 0.054 * k);
}
export function shoot(r, t, p, legs) {
  const a = aim(t),
    ready = lift(t),
    k = recoil(t);
  const crouch = ramp(t, 0, 0.36) * (1 - ramp(t, 1.05, 1.46));
  const shift = v(-0.035 * ready, -0.049 * crouch + 0.019 * a, 0.031 * ready - 0.022 * k);
  const pelvis = rot(0, -0.185 * a, 0.024 * ready);
  legs(p, r, shift, pelvis, ({ foot }) => [v(...foot.origin), rot()]);
  const spine = rot(
    0.064 + 0.061 * ready - 0.086 * a,
    -0.13 - 0.136 * ready - 0.2 * a - 0.043 * k,
    0.026 - 0.04 * a,
  );
  const chest = rot(
    0.048 - 0.044 * ready + 0.018 * k,
    0.032 - 0.146 * ready - 0.245 * a - 0.086 * k,
    -0.018 + 0.03 * ready,
  );
  const back = pelvis.clone().multiply(spine),
    torso = back.clone().multiply(chest);
  p.set(r.spine.bone, 'rotation', spine);
  p.set(r.chest.bone, 'rotation', chest);
  p.set(
    r.head.bone,
    'rotation',
    rot(-0.183, 0.15, 0.022).slerp(local(torso, rot(0.046 + 0.054 * a, -0.025, -0.064 * a)), ready),
  );
  const chestPos = v(...r.hips.origin)
    .add(shift)
    .add(difference(r.spine, r.hips).applyQuaternion(pelvis))
    .add(difference(r.chest, r.spine).applyQuaternion(back));
  const bow = bowPose(t);
  const pivot = v(0.112, 1.292, 0.573)
    .lerp(v(-0.113, 1.434, 0.771), a)
    .add(v(0.016 * k, 0.025 * k, -0.028 * k));
  const draw = v(...REST).lerp(v(...DRAWN), drawWeight(Math.min(t, RELEASE)));
  const anchor = at(pivot, bow, draw);
  // Follow through independently of the returning string, then relax.
  anchor.add(v(-0.089 * k, -0.015 * k, -0.109 * k));
  anchor.lerp(v(-0.39, 1.26, 0.315), ramp(t, 0.997, 1.24));
  for (const l of r.limbs) {
    const shoulder = at(chestPos, torso, difference(l.arm, r.chest));
    if (l.sign > 0)
      reach(
        l,
        torso,
        shoulder,
        pivot,
        v(0.85, -1.13 + 0.73 * a, 0.18),
        bow
          .clone()
          .multiply(rot(0, -1.16 + 0.53 * a))
          .multiply(handle.clone().invert()),
        ready,
        p,
      );
    else reach(l, torso, shoulder, anchor, v(-1, -0.38 + 0.346 * a, -0.24 - 0.55 * a), null, ready, p);
  }
}
const handle = rot(Math.PI / 2, 0.24);

const hold = [
  [-0.022, -0.059, 0.022],
  [0.182, 0.514, 0.678],
  [0.154, 0.468, 0.626],
  [0.174, 0.488, 0.596],
  [0.112, 0.274, 0.408],
];
const hook = [
  [0.21, 0.12, 0.1],
  [0.31, 0.75, 0.16],
  [0.33, 0.74, 0.22],
  [0.48, 0.79, 0.32],
  [0.62, 0.92, 0.34],
];
function fingers(l, k, j, t) {
  const f = ramp(t, 0.195, 0.363) * (1 - ramp(t, RELEASE, RELEASE + 0.056));
  const curl = l.sign > 0 ? hold[k][j] : hook[k][j] * f;
  return rot(k === 0 ? -0.48 * curl : 0, 0, (k === 0 ? 1 : -1) * l.sign * curl);
}

function target(doc, access, node, string) {
  const mesh = node.getMesh();
  const primitive = mesh.listPrimitives()[0],
    pos = primitive.getAttribute('POSITION');
  const offsets = new Float32Array(pos.getCount() * 3);
  for (let i = 0; i < pos.getCount(); i++) {
    const [x, y, z] = pos.getElement(i, []);
    const middle = string && Math.abs(y) < 0.2;
    if (middle) pos.setElement(i, [x, REST[1], z]);
    const u = ramp(Math.abs(y), 0.13, 0.7);
    const delta = middle ? v(...DRAWN).sub(v(...REST)) : v(0, -Math.sign(y) * 0.092 * u * u, -0.123 * u);
    delta.toArray(offsets, i * 3);
  }
  primitive.addTarget(doc.createPrimitiveTarget().setAttribute('POSITION', access('VEC3', offsets)));
  mesh.setWeights([0]);
}

export function animateBow(doc, access, gear, limbs) {
  const string = gear.listChildren().find((n) => n.getName() === 'Binding');
  const anchor = doc.createNode('Nock').setTranslation(REST);
  gear.addChild(anchor);
  target(doc, access, gear, false);
  target(doc, access, string, true);
  const up = yAxis.clone().applyQuaternion(handle);
  for (const clip of doc.getRoot().listAnimations()) {
    const channels = clip.listChannels(),
      times = channels[0].getSampler().getInput();
    const swinging = clip.getName() === 'Rake';
    const tracks = new Map(
      channels
        .filter((c) => c.getTargetPath() === 'rotation')
        .map((c) => [c.getTargetNode(), c.getSampler().getOutput()]),
    );
    const added = new Map();
    const write = (node, q) => {
      if (!added.has(node)) added.set(node, []);
      key(added.get(node), q);
    };
    const weights = [],
      positions = [];
    for (let i = 0; i < times.getCount(); i++) {
      const t = times.getScalar(i),
        time = swinging ? t : -1;
      const q = (node) =>
        tracks.has(node)
          ? new Quaternion().fromArray(tracks.get(node).getElement(i, [])).normalize()
          : new Quaternion();
      const w = drawWeight(time);
      weights.push(w);
      positions.push(
        ...v(...REST)
          .lerp(v(...DRAWN), w)
          .toArray(),
      );
      for (const l of limbs) {
        const { hand, elbow, axis, twist } = l;
        const localHand = q(hand.bone);
        if (l.sign > 0) {
          const world = new Quaternion();
          for (let n = elbow.bone; n; n = n.getParentNode()) world.premultiply(q(n));
          const ready = lift(time);
          const walk = clip.getName() === 'Advance' ? Math.sin(t * 2 * Math.PI) : 0;
          const rest = new Quaternion().setFromEuler(new Euler(0.12 * walk, 1.04, -0.46, 'ZXY'));
          const target = rest.slerp(bowPose(time), ready);
          const relative = local(world, target);
          const desired = yAxis.clone().applyQuaternion(relative);
          const restHand = new Quaternion().setFromUnitVectors(up, desired);
          if (ready < 1) localHand.slerp(restHand, 1 - ready);
          const { roll, swing } = separateRoll(axis, localHand);
          // While walking or recoiling, let the bow follow the palm at the wrist limit.
          const limit = 0.6;
          const angle = new Quaternion().angleTo(swing);
          if (angle > limit)
            localHand.copy(turn(axis, roll)).multiply(new Quaternion().slerp(swing, limit / angle));
          const palmUp = up.clone().applyQuaternion(localHand);
          relative.premultiply(new Quaternion().setFromUnitVectors(desired, palmUp));
          write(gear, local(localHand, relative));
        }
        const { roll, swing } = separateRoll(axis, localHand);
        for (let j = 0; j < 3; j++) write(twist[j].bone, turn(axis, (roll * (j + 1)) / 3));
        write(hand.bone, swing);
        l.digits.forEach(({ joints }, k) =>
          joints.forEach(({ bone }, j) => write(bone, fingers(l, k, j, time))),
        );
      }
    }
    function add(node, path, type, data) {
      const output = access(type, new Float32Array(data));
      const sampler = doc.createAnimationSampler().setInput(times).setOutput(output);
      clip
        .addSampler(sampler)
        .addChannel(
          doc.createAnimationChannel().setSampler(sampler).setTargetNode(node).setTargetPath(path),
        );
    }
    for (const [node, data] of added) {
      if (tracks.has(node)) tracks.get(node).setArray(new Float32Array(data));
      else add(node, 'rotation', 'VEC4', data);
    }
    if (swinging) {
      add(anchor, 'translation', 'VEC3', positions);
      for (const node of [gear, string]) add(node, 'weights', 'SCALAR', weights);
    }
  }
}
