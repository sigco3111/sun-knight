import { stridePose } from './knight-motion.mjs';
import { eclipseAttacks } from './eclipse-attacks.mjs';
import { Euler, Quaternion, Vector3, MathUtils } from 'three';
import { STRIDE, SWING_TIME, RECOIL_TIME } from '../src/encounter.js';
import { shoot } from './archer.mjs';
import { react, settleReaction } from './legion-mocap.mjs';
import { heroActions } from './hero-attack.mjs';
import { attack, roll } from './legion-attack.mjs';
import { brace } from './hands.mjs';
import { eclipse, cycle } from '../src/eclipse.js';
const { sin, cos, PI } = Math;
const tau = PI * 2;
const angles = (x = 0, y = 0, z = 0) => new Quaternion().setFromEuler(new Euler(x, y, z, 'YXZ'));
const vec = (x, y, z) => new Vector3(x, y, z);
const at = (joint) => new Vector3().fromArray(joint.origin);
const ramp = (t, a, b) => MathUtils.smoothstep(t, a, b);
const bump = (t, a, b, c) => ramp(t, a, b) * (1 - ramp(t, b, c));

// Two-link inverse kinematics with a forward knee pole. The knee and ankle
// pivots already account for the offsets of the boots in the neutral stance.
function legs(pose, rig, shift, turn, footGoal) {
  const hipCenter = at(rig.hips);
  pose.set(rig.hips.bone, 'translation', hipCenter.clone().add(shift));
  pose.set(rig.hips.bone, 'rotation', turn);
  for (const limb of rig.limbs) {
    const { sign, thigh, knee, foot } = limb;
    const origin = at(thigh);
    const upper = at(knee).sub(origin),
      lower = at(foot).sub(at(knee));
    const a = origin.sub(hipCenter).applyQuaternion(turn).add(hipCenter).add(shift);
    const [target, orientation, kneeYaw] = footGoal(limb);
    const axis = target.clone().sub(a);
    const d = Math.min(axis.length(), upper.length() + lower.length() - 0.00001);
    axis.normalize();
    const proj = (upper.lengthSq() - lower.lengthSq() + d * d) / (2 * d);
    const pole = vec(sign * (rig.role === 'boss' ? (sign > 0 ? 0.073 : 0.68) : 0.13), 0, 1);
    if (kneeYaw !== undefined) pole.set(sin(kneeYaw), 0, cos(kneeYaw));
    pole.addScaledVector(axis, -pole.dot(axis)).normalize();
    const joint = axis
      .clone()
      .multiplyScalar(proj)
      .addScaledVector(pole, Math.sqrt(Math.max(0, upper.lengthSq() - proj * proj)));
    const u = new Quaternion().setFromUnitVectors(upper.normalize(), joint.clone().normalize());
    const l = new Quaternion().setFromUnitVectors(
      lower.normalize(),
      axis.multiplyScalar(d).sub(joint).normalize(),
    );
    pose.set(thigh.bone, 'rotation', turn.clone().invert().multiply(u));
    pose.set(knee.bone, 'rotation', u.invert().multiply(l));
    pose.set(foot.bone, 'rotation', l.invert().multiply(orientation));
  }
}

function walk(r, t, p) {
  const a = t * tau;
  const weight = r.role === 'king' || r.role === 'guard' || r.role === 'boss';
  const feral = r.role === 'vesper';
  const sway = sin(a),
    stride = cos(a);
  if (r.mantle) {
    p.rot(r.mantle, 0.29 + 0.067 * cos(2 * a - 0.6), 0.12 * stride, 0.043 * sway);
    p.rot(r.hem, 0.19 + 0.14 * cos(2 * a - 1.4), 0.087 * cos(a - 0.37), 0.105 * sin(a - 0.53));
  }
  legs(
    p,
    r,
    vec(
      (weight ? 0.053 : 0.041) * sway,
      (weight ? -0.084 : feral ? -0.092 : -0.071) - (weight ? 0.029 : 0.023) * cos(2 * a - 0.42),
      0.007,
    ),
    angles(0, -0.097 * stride, -0.029 * sway),
    ({ sign }) => {
      // Constant reverse speed in stance cancels forward root travel. The
      // recovery spline has matching velocity at toe-off and heel strike.
      const phase = (1 + t + (sign < 0 ? 0.5 : 0)) % 1;
      const stance = 0.5625,
        f = Math.max(0, (phase - stance) / (1 - stance));
      const lift = sin(PI * f) ** 2;
      const z = STRIDE * (stance * 0.5 - phase + f * f * (3 - 2 * f));
      const pitch = lift * (0.19 + 0.25 * cos(PI * f));
      return [
        vec(
          sign * (0.158 + 0.031 * lift),
          0.079 * 1.96 + (weight ? 0.114 : feral ? 0.15 : 0.136) * lift,
          z - 0.054,
        ),
        angles(pitch, sign * 0.04, 0),
      ];
    },
  );
  p.rot(
    r.spine,
    (feral ? 0.279 : weight ? 0.117 : 0.142) + 0.033 * sin(2 * a - 0.3),
    (weight ? 0.114 : feral ? 0.187 : 0.135) * stride,
    0.044 * sway,
  );
  p.rot(r.chest, 0.059 + 0.027 * sin(2 * a - 0.94), 0.105 * cos(a - 0.38), 0.031 * sin(a - 0.3));
  p.rot(r.head, (feral ? -0.245 : -0.117) - 0.04 * sin(2 * a - 0.67), -0.094 * stride, -0.046 * sway);
  for (const { arm, elbow, hand, sign: s } of r.limbs) {
    if (s > 0 && (r.role === 'guard' || r.role === 'archer')) {
      p.rot(arm, -0.26 + 0.093 * stride, 0.02, r.role === 'archer' ? 0.1 : -0.135);
      p.rot(elbow, -0.74 - 0.066 * stride, -0.23, -0.07);
      p.rot(hand, 0.08, 0.17, 0.063);
      continue;
    }
    if (s < 0 && r.mount) {
      // Arm swing follows the collar and stays short for the heavy sets.
      // At the trailing step the elbow folds, preserving ground clearance.
      const trail = -cos(a - 0.36),
        heft = weight ? 0.21 : 0.29;
      p.rot(arm, -0.27 + heft * trail, -0.019, -0.115 + 0.032 * sin(2 * a));
      p.rot(elbow, -0.54 + 0.079 * cos(a - 1.08), 0.19, 0.026);
      p.rot(hand, 0.106 + 0.042 * sin(a - 0.95), -0.162, -0.071);
      continue;
    }
    const carrying = s < 0 && r.role === 'boss';
    p.rot(
      arm,
      (feral ? -0.32 : -0.153) + s * (weight ? 0.31 : 0.46) * cos(a - (feral ? 0.54 : 0.36)),
      -0.105 * s - (carrying ? 0.23 : 0),
      -s * (0.11 + 0.052 * sin(2 * a)) - (carrying ? 0.27 + 0.04 * sway : 0),
    );
    p.rot(elbow, (feral ? -0.57 : -0.41) + s * 0.19 * cos(a - 0.94), -s * 0.23, -s * 0.052);
    if (!carrying) p.rot(hand, 0.173 + 0.063 * s * cos(a - 1.04), s * 0.21, s * 0.086);
  }
}

// The Eclipse entrance uses a wide, asymmetrical kneel. The weight
// transfers onto the forward foot as the other knee rises from the stone.
function entrance(r, t, p) {
  const { kneel: k, charge: c, strike: s, raise: a } = eclipse(t);
  const breath = Math.sin((t * tau) / 4),
    lean = 0.015 * breath;
  const crouch = k - 0.12 * c;
  const hips = angles(0, -0.19 * k - 0.15 * c + 0.37 * s, 0);
  const offset = vec(0.045 * k, -0.586 * crouch - 0.009 * s, 0.06 * k + 0.05 * s);
  legs(p, r, offset, hips, ({ sign, foot }) => {
    const lift = Math.sin(k * PI) ** 2;
    const target = sign < 0 ? vec(-0.452, 0.166, 0.515) : vec(0.236, 0.324, -0.486);
    return [
      at(foot)
        .lerp(target, k)
        .add(vec(0, (sign < 0 ? 0.005 : 0.106) * lift, 0)),
      angles(sign > 0 ? k * 1.14 : 0, sign * 0.27 * k, 0),
    ];
  });
  const spine = angles(
    0.058 + 0.22 * k - 0.17 * c + 0.09 * s + lean,
    -0.09 - 0.02 * k - 0.21 * c + 0.22 * s,
    -0.252 * k + 0.19 * c + 0.25 * s,
  );
  const chest = angles(
    0.055 + 0.115 * k - 0.14 * c + 0.13 * s,
    0.044 - 0.11 * k + 0.35 * s,
    -0.115 * k + 0.113 * s,
  );
  const torso = hips.clone().multiply(spine).multiply(chest);
  p.set(r.spine.bone, 'rotation', spine);
  p.set(r.chest.bone, 'rotation', chest);
  p.rot(
    r.head,
    -0.162 - 0.165 * k + 0.14 * c - 0.01 * s + 0.019 * breath,
    0.125 + 0.29 * k - 0.26 * s,
    0.034 + 0.12 * k - 0.11 * s,
  );
  for (const { arm, elbow, hand, sign } of r.limbs) {
    if (sign > 0) {
      const upper = angles(-0.19 - 0.21 * k + 0.78 * s, -0.1 + 0.27 * s, -0.19 + 0.221 * k + 0.43 * s);
      const fore = angles(-0.46 + 0.435 * k + 0.14 * s, -0.19, -0.038);
      const wrist = angles(0.1 - 0.37 * k, 0.12, -0.074);
      // Counter the breathing of the chest at the shoulder while braced.
      // Preserve both arm lengths, and return to the free pose on lift.
      const planted = brace(k, c, s),
        shoulder = at(arm).sub(at(r.chest));
      const upperWorld = torso.clone().multiply(upper);
      const foreWorld = upperWorld.clone().multiply(fore);
      const free = at(r.hips)
        .add(offset)
        .add(at(r.spine).sub(at(r.hips)).applyQuaternion(hips))
        .add(at(r.chest).sub(at(r.spine)).applyQuaternion(hips.clone().multiply(spine)))
        .add(shoulder.clone().applyQuaternion(torso))
        .add(at(elbow).sub(at(arm)).applyQuaternion(upperWorld))
        .add(at(hand).sub(at(elbow)).applyQuaternion(foreWorld));
      // The four contact points sit on displaced paving about 23 mm
      // below the scene origin on both the desktop and mobile grids.
      const shift = vec(0.34144, 0.15542, 0.28559).sub(free).applyQuaternion(torso.clone().invert());
      p.set(arm.bone, 'translation', shoulder.addScaledVector(shift, planted));
      p.set(arm.bone, 'rotation', upper);
      p.set(elbow.bone, 'rotation', fore);
      const palm = angles(...[-7, -24, 2].map((d) => (d * PI) / 180));
      p.set(hand.bone, 'rotation', wrist.slerp(foreWorld.invert().multiply(palm), planted));
    } else {
      // World-space anchors let the elbow descend with the shoulder. The
      // forearm points down at contact and arcs outside the advancing knee.
      const clearance = sin(PI * s);
      const upper = angles(-0.14, -0.07, 0.145 - 0.36 * clearance)
        .slerp(angles(0.33, 0.88, -0.806), s)
        .slerp(angles(-0.75 + 0.115 * c, 0.17, -1.305 - 0.22 * c), a);
      const fore = angles(-0.18, 0.21, -0.03 - 0.57 * clearance)
        .slerp(angles(0.141, 1.093, 0.039), s)
        .slerp(angles(-0.41, 0.275, -2.34 - 0.17 * c), a);
      p.set(arm.bone, 'rotation', torso.clone().invert().multiply(upper));
      p.set(elbow.bone, 'rotation', upper.invert().multiply(fore));
    }
  }
}

// Bake the clips once into the two GLBs. Runtime blending uses their native
// channels without per-character IK or any network dependency.
export function motionClips(doc, access, rig) {
  for (const [name, duration, frames, sample] of [
    ...(rig.role === 'hero'
      ? ['Advance', 'Run'].map((name) => [
          name,
          1,
          96,
          (r, t, p) => stridePose(r, t, p, legs, roll, name === 'Run'),
        ])
      : [['Advance', 1, 48, walk]]),
    [
      'Rake',
      SWING_TIME,
      120,
      (r, t, p) => (r.role === 'archer' ? shoot(r, t, p, legs) : attack(r, t, p, legs)),
    ],
    ['Recoil', RECOIL_TIME, 72, (r, t, p) => react(r, t, p, legs)],
    ...(rig.role === 'hero'
      ? Object.keys(heroActions)
          .slice(1)
          .map((name) => [name, SWING_TIME, 120, (r, t, p) => attack(r, t, p, legs, name)])
      : []),
    ...(rig.role === 'boss'
      ? [
          ['Eclipse', cycle, 320, entrance],
          ...Object.keys(eclipseAttacks)
            .slice(1)
            .map((name) => [name, SWING_TIME, 120, (r, t, p) => attack(r, t, p, legs, name)]),
        ]
      : []),
  ]) {
    const tracks = new Map();
    const pose = {
      set(bone, path, v) {
        const key = bone.getName() + '-' + path;
        if (!tracks.has(key)) tracks.set(key, { bone, path, data: [] });
        tracks.get(key).data.push(...v.toArray());
      },
      rot(joint, ...anglesXYZ) {
        this.set(joint.bone, 'rotation', angles(...anglesXYZ));
      },
    };
    for (let i = 0; i <= frames; i++) {
      const t = (i * duration) / frames;
      sample(rig, t, pose);
      if (rig.role === 'vesper') {
        for (const { digits, sign } of rig.limbs) {
          const s = sign < 0 ? t : t + 0.13;
          const claw =
            name === 'Rake'
              ? 0.088 * bump(s, 0, 0.31, 0.5) -
                0.138 * bump(s, 0.356, 0.533, 0.669) +
                0.29 * bump(s, 0.542, 0.708, 1.305)
              : name === 'Recoil'
                ? -0.07 * bump(s, 0, 0.17, 0.83)
                : 0.034 * sin(s * tau);
          digits.forEach(({ joints }, d) =>
            joints.forEach(({ bone }, k) => {
              const flex = -sign * (claw + 0.104) * (d === 0 ? -0.6 : 1) * [0.79, 1.27, 0.85][k];
              pose.set(bone, 'rotation', angles(0, 0, flex));
            }),
          );
        }
      }
      if (rig.role === 'hero') {
        // Relax the free gauntlet during the release of spells. The right
        // hand never leaves its measured closed pose during a transition.
        const spell = name === 'Corona' || name === 'Aegis';
        const flex =
          name === 'Advance' || name === 'Run'
            ? 0.061 + 0.038 * sin(t * tau)
            : name === 'Recoil'
              ? -0.095 * bump(t, 0, 0.19, duration)
              : 0.17 * bump(t, 0, 0.29, 0.52) + (spell ? -0.17 : 0.12) * bump(t, 0.37, 0.66, 1.18);
        rig.limbs[1].digits.forEach(({ joints }, d) =>
          joints.forEach(({ bone }, k) => {
            const q = new Quaternion().fromArray(bone.getRotation());
            const bend = flex * (d === 0 ? 0.36 : -1) * [1, 1.42, 0.77][k];
            pose.set(bone, 'rotation', q.multiply(angles(0, 0, bend)));
          }),
        );
      }
    }
    if (name === 'Recoil') settleReaction(tracks);
    const clip = doc.createAnimation(name);
    const times = access(
      'SCALAR',
      Float32Array.from({ length: frames + 1 }, (_, i) => (i * duration) / frames),
    );
    for (const { bone, path, data } of tracks.values()) {
      const sampler = doc
        .createAnimationSampler()
        .setInput(times)
        .setOutput(access(path === 'rotation' ? 'VEC4' : 'VEC3', new Float32Array(data)));
      clip
        .addSampler(sampler)
        .addChannel(
          doc.createAnimationChannel().setSampler(sampler).setTargetNode(bone).setTargetPath(path),
        );
    }
  }
}
