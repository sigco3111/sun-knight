import { Matrix4, Quaternion, Vector3 } from 'three';
import { eclipse } from '../src/eclipse.js';
import { CONTACT } from '../src/encounter.js';

const v = (...a) => new Vector3(...a);
const turn = (axis, radians) => new Quaternion().setFromAxisAngle(axis, radians);
const rad = Math.PI / 180;
const smooth = (lo, hi, n) => {
  const t = Math.max(0, Math.min(1, (n - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

// Tripo bind space, thousandths of height, +X outwards on each side. The
// first three stations are joint centres. The last measures the fingertip.
const stations = {
  Thumb: [
    [266, 480, 50],
    [255, 461, 62],
    [252, 446, 72],
    [253, 431, 78],
  ],
  Index: [
    [290, 461, 57],
    [299, 440, 70],
    [298, 417, 73],
    [288, 396, 71],
  ],
  Middle: [
    [300, 461, 48],
    [313, 439, 56],
    [314, 415, 59],
    [310, 389, 58],
  ],
  Ring: [
    [304, 461, 35],
    [319, 440, 38],
    [326, 417, 38],
    [325, 397, 35],
  ],
  Little: [
    [304, 461, 21],
    [316, 445, 20],
    [316, 428, 16],
    [312, 414, 14],
  ],
};
const digits = Object.keys(stations);
export const inHand = (width, y) => width > 0.195 && y > 0.33 && y < 0.534;

// Isolate the five connected branches below the webs, welding coincident
// positions in this lookup only. Keep the UV splits in the actual buffer.
export function branches(mesh, paths = stations, selected = (w, y) => inHand(w, y) && y <= 0.456) {
  const pos = mesh.getAttribute('POSITION'),
    idx = mesh.getIndices().getArray();
  const link = new Map(),
    byPosition = new Map();
  for (let i = 0; i < pos.getCount(); i++) {
    const p = pos.getElement(i, []);
    if (!selected(Math.abs(p[2]), p[1], p[0])) continue;
    const key = p.join(',');
    if (!byPosition.has(key)) byPosition.set(key, i);
    link.set(i, byPosition.get(key));
  }
  function root(i) {
    const j = link.get(i);
    if (j === i) return j;
    const top = root(j);
    link.set(i, top);
    return top;
  }
  for (let i = 0; i < idx.length; i += 3) {
    let r;
    for (let j = i; j < i + 3; j++)
      if (link.has(idx[j])) {
        const a = root(idx[j]);
        if (r === undefined) r = a;
        else link.set(a, r);
      }
  }
  const names = new Map();
  for (const i of link.keys()) {
    const [z, y, side] = pos.getElement(i, []),
      r = root(i);
    if (!names.has(r) || names.get(r).y > y) {
      const p = v(Math.abs(side), y, z).multiplyScalar(1000);
      const dist = digits.map((k) => p.distanceToSquared(v(...paths[k][3])));
      names.set(r, { y, rank: dist.indexOf(Math.min(...dist)) });
    }
  }
  if (names.size !== 10) throw Error('Recheck the ten finger contours on the source');
  return (i) => (link.has(i) ? names.get(root(i)).rank : undefined);
}

export function chain(name, limb, pivot, paths = stations) {
  const { sign, hand } = limb;
  const side = sign < 0 ? 'Right' : 'Left';
  const path = paths[name].map(([x, y, z]) => v(x * sign, y, z));
  let parent = hand;
  const joints = path
    .slice(0, 3)
    .map(
      ({ x, y, z }, j) => (parent = pivot(side + name + (j + 1), parent, x / 1000, y / 1000, z / 1000)),
    );
  const cuts = path.slice(0, 3).map((p, j) => {
    const axis = path[j + 1].clone().sub(p).normalize();
    if (j)
      axis
        .add(
          p
            .clone()
            .sub(path[j - 1])
            .normalize(),
        )
        .normalize();
    return (point) => axis.dot(point) - axis.dot(p);
  });
  return { joints, cuts, path };
}
export function splitWrist(limb, pivot) {
  const suffix = limb.sign < 0 ? 'Right' : 'Left';
  const [x, y, z] = limb.hand.origin.map((n) => n / 1.96);
  limb.twist = [1, 2, 3].map((j) => pivot(suffix + 'Twist' + j, limb.elbow, x, y, z));
  // The final forearm helper ends at the wrist. Its child only bends.
  limb.elbow.bone.removeChild(limb.hand.bone);
  limb.twist[2].bone.addChild(limb.hand.bone.setTranslation([0, 0, 0]));
}

export function separateRoll(axis, target) {
  const along = axis.dot(v(target.x, target.y, target.z));
  const half = Math.atan2(along, target.w);
  const roll = Math.atan2(Math.sin(2 * half), Math.cos(2 * half));
  return { roll, swing: turn(axis, -roll).multiply(target) };
}

export function rigHands(mesh, limbs, pivot, fit) {
  const branch = branches(mesh);
  for (const limb of limbs) {
    limb.digits = digits.map((name) => chain(name, limb, pivot));
    limb.axis = v(...limb.hand.bone.getTranslation()).normalize();
    limb.wrist = v(fit.hand[0] * limb.sign, fit.hand[1], fit.hand[2]).multiplyScalar(1000);
    if (limb.sign < 0) splitWrist(limb, pivot);
  }
  return (inf, i, limb, x, y, z, amount) => {
    const p = v(x, y, z).multiplyScalar(1000);
    const { hand, elbow, axis, wrist, twist } = limb;
    const add = (joint, w) => {
      if (w > 0) inf.push([joint.id, w * amount]);
    };
    if (p.y > 487) {
      const d = wrist.clone().sub(p).dot(axis);
      const bend = smooth(-17, 15, d);
      add(hand, 1 - bend);
      if (!twist) {
        add(elbow, bend);
        return;
      }
      const t = 3 * smooth(124, 14, d);
      [elbow, ...twist].forEach((joint, k) => add(joint, bend * (1 - Math.abs(t - k))));
      return;
    }
    const rank = branch(i);
    let total = 0;
    for (const [k, { path, joints, cuts }] of limb.digits.entries()) {
      if (rank !== undefined && rank !== k) continue;
      const thumb = k === 0,
        small = k === 4;
      let base = 1;
      if (rank === undefined) {
        const a = path[0],
          b = path[1],
          dir = b.clone().sub(a).normalize();
        const offset = p.clone().sub(a);
        const lateral = offset.clone().projectOnPlane(dir).length();
        const radius = thumb ? 13 : small ? 8 : 10;
        base =
          smooth(radius + 6, radius - 1, lateral) * smooth(thumb ? -8 : -10, thumb ? 10 : 6, cuts[0](p));
        base *= smooth(thumb ? 487 : 474, 456, p.y);
      }
      if (!base) continue;
      const pip = smooth(-7, 7, cuts[1](p));
      const dip = smooth(-6, 6, cuts[2](p));
      add(joints[0], base * (1 - pip));
      add(joints[1], base * (pip - dip));
      add(joints[2], base * dip);
      total += base;
    }
    if (total > 1) for (const pair of inf) pair[1] /= total;
    else add(hand, 1 - total);
  };
}

// Bind-space axis from little to index, and its outward perpendicular.
// Each row is three local flexion angles, then abduction at the base.
// The thumb opposes the other fingers by turning at all three joints.
const axis = v(0.38, 0, 0.925).normalize();
const out = v(-axis.z, 0, axis.x);
const center = v(-296, 445.48, 41).addScaledVector(out, -15.48);
const closed = [
  [9.42, 2.36, -12.96, 4, -21, -21],
  [16, 49.65, 17.03, -7.8],
  [42.2, 26.15, 47.17, -1.2],
  [39.04, 33.62, 56.14, 1.3],
  [17.57, 13.7, 28.8, 5.2],
];
const relaxed = [
  [7, -10, -22, 0, -9, -12],
  [16, 24, 11, 0],
  [25, 29, 16, 0],
  [29, 38, 22, 1],
  [21, 29, 17, 1],
];
// Fade early on lift. A second contact is allowed only on the return to rest.
export const brace = (kneel, charge, strike) =>
  smooth(0.78, 1, kneel) * (1 - smooth(0, 0.42, charge)) * (1 - smooth(0, 0.16, strike));
const planted = [
  [5, -8, -14, 10, -12, -7],
  [-11.6, 34.1, 11.5, 11],
  [-13.5, 55.2, 19.3, 4.8],
  [-8.7, 59.5, 22, -4],
  [10.2, 13.3, 3.5, -10.3],
];
function fingerRotation(sign, k, j, plant, pulse) {
  const a = sign < 0 ? closed[k] : relaxed[k];
  const get = (i) => (a[i] ?? 0) * (1 - plant) + (planted[k][i] ?? 0) * plant;
  const flex = get(j) + (k === 0 ? -1 : 1) * pulse * [0.4, 0.75, 0.58][j];
  const rotate = turn(out, rad * get(j + 3)).multiply(turn(axis, rad * flex));
  // Mirror an axial vector (not a position) for the character's left hand.
  if (sign > 0) {
    rotate.y *= -1;
    rotate.z *= -1;
  }
  return rotate;
}

const basis = (x, y) =>
  new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y)));
function poses(right) {
  const along = right.wrist.clone().sub(center).projectOnPlane(axis).normalize();
  const frame = basis(along, axis);
  // Work in the forearm's bind frame. Measure the angle from the elbow-to-
  // wrist vector, and the azimuth from the thumb side in the neutral pose.
  const fore = right.axis;
  const thumb = axis.clone().projectOnPlane(fore).normalize();
  function pose(inclination, azimuth, bank = 0) {
    const angle = inclination * rad;
    const side = thumb.clone().applyAxisAngle(fore, azimuth * rad);
    const dir = fore.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle));
    const back = fore.clone().negate().projectOnPlane(dir).normalize();
    return basis(back, dir)
      .multiply(frame.clone().invert())
      .multiply(turn(axis, bank * rad));
  }
  const guard = pose(55, 76),
    raised = pose(88.57, 79.06),
    wind = pose(75.4, 83);
  const impact = pose(53.6, 48.8, 10),
    sweep = pose(54, 62);
  return {
    frame,
    orient: ({ raise, charge, strike }, sway, hit) => {
      const q = guard.clone().slerp(impact, strike).slerp(sweep, hit);
      q.slerp(raised.clone().slerp(wind, charge), raise);
      return q.multiply(turn(out, 0.065 * sway));
    },
  };
}

export function key(list, q) {
  const a = q.toArray();
  if (list.length && q.dot(new Quaternion().fromArray(list, list.length - 4)) < 0)
    for (let i = 0; i < 4; i++) a[i] *= -1;
  list.push(...a);
}
export function animateHands(doc, access, limbs, node) {
  const [right, left] = limbs;
  const { frame, orient } = poses(right);
  const grip = doc
    .createNode('RightGrip')
    .setTranslation(
      center
        .clone()
        .sub(right.wrist)
        .multiplyScalar(right.hand.origin[1] / right.wrist.y)
        .toArray(),
    )
    .setRotation(frame.toArray());
  right.hand.bone.addChild(grip);
  grip.addChild(node);
  // Lowest source vertices expressed relative to the distal left phalanges.
  // Empty markers drive the contact shadows. They carry no geometry or weights.
  const pads = [
    [-8.3, -21.2, -2.5],
    [-0.6, -21.6, -1.7],
    [0.6, -18.9, -1.4],
    [-3, -13.5, -1.8],
  ];
  pads.forEach((p, i) => {
    const tip = doc.createNode('Left' + digits[i + 1] + 'Tip').setTranslation(
      v(...p)
        .multiplyScalar(left.hand.origin[1] / left.wrist.y)
        .toArray(),
    );
    left.digits[i + 1].joints[2].bone.addChild(tip);
  });
  for (const limb of limbs)
    limb.digits.forEach(({ joints }, k) =>
      joints.forEach(({ bone }, j) => {
        bone.setRotation(fingerRotation(limb.sign, k, j, 0, 0).toArray());
      }),
    );
  for (const clip of doc.getRoot().listAnimations()) {
    const name = clip.getName(),
      channels = clip.listChannels(),
      times = channels[0].getSampler().getInput();
    const count = times.getCount(),
      duration = times.getScalar(count - 1);
    const tracks = new Map();
    const add = (joint, q) => {
      if (!tracks.has(joint.bone)) tracks.set(joint.bone, []);
      key(tracks.get(joint.bone), q);
    };
    for (let i = 0; i < count; i++) {
      const t = times.getScalar(i),
        phase = (2 * Math.PI * t) / duration;
      const gait = name === 'Advance' ? Math.sin(phase) : 0;
      const hit = ['Rake', 'Rift', 'Summon', 'Halo', 'EclipseWave'].includes(name)
        ? Math.exp(-(((t - CONTACT) * 5) ** 2))
        : 0;
      const { raise, charge, strike, kneel } =
        name === 'Eclipse' ? eclipse(t) : { raise: 0, charge: 0, strike: 0, kneel: 0 };
      const target = orient({ raise, charge, strike }, gait, hit);
      // Factor Q = twist * swing. Keep twist in the shortest signed range,
      // including when a quaternion is stored with the opposite sign.
      const { roll, swing } = separateRoll(right.axis, target);
      right.twist.forEach((joint, j) => add(joint, turn(right.axis, (roll * (j + 1)) / 3)));
      add(right.hand, swing);
      const plant = brace(kneel, charge, strike);
      for (const limb of limbs) {
        limb.digits.forEach(({ joints }, k) => {
          const wave = Math.sin(phase * (name === 'Vigil' ? 2 : 1) - k * 0.35);
          const flex = name === 'Recoil' ? Math.sin(phase * 0.5) : hit + strike + charge;
          const pulse =
            limb.sign < 0
              ? 0.105 * wave + 0.21 * flex
              : (1 - plant) * (4.1 * wave + 11 * flex) + (k === 0 ? plant * 4 * wave : 0);
          joints.forEach((joint, j) =>
            add(joint, fingerRotation(limb.sign, k, j, limb.sign < 0 ? 0 : plant, pulse)),
          );
        });
      }
    }
    for (const [bone, values] of tracks) {
      const sampler = doc
        .createAnimationSampler()
        .setInput(times)
        .setOutput(access('VEC4', new Float32Array(values)));
      clip
        .addSampler(sampler)
        .addChannel(
          doc.createAnimationChannel().setSampler(sampler).setTargetNode(bone).setTargetPath('rotation'),
        );
    }
  }
}
