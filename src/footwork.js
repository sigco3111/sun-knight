import { Vector3, Quaternion, Euler, MathUtils } from 'three';
import { reactToImpact } from './reactions.js';
export { displace } from './reactions.js';
const { sin, cos, PI, min, max, abs } = Math;
const ease = MathUtils.smoothstep;
const V = (...x) => new Vector3(...x);
const Q = () => new Quaternion();
const rot = (x, y = 0, z = 0) => Q().setFromEuler(new Euler(x, y, z, 'YXZ'));
const relative = (parent, child) => parent.clone().invert().multiply(child);
export const WALK_STRIDE = 1.32;
export const RUN_STRIDE = 2.68;
export const runWeight = (speed) => ease(speed, 1.48, 3.76);

// Mixer output is immutable between samples. Restore it before the next
// evaluate even when the renderer skips frames during hit stop.
export function overlay(avatar, role) {
  const hero = role === 'hero',
    giant = role === 'boss';
  const bone = (n) => avatar.getObjectByName(n);
  const hips = bone('Hips'),
    spine = bone('Spine'),
    chest = bone('Chest'),
    left = bone('LeftArm'),
    right = bone('RightArm'),
    head = bone('Head'),
    leftElbow = bone('LeftForeArm'),
    rightElbow = bone('RightForeArm');
  const rest = hips.position.clone(),
    pelvis = V();
  const legs = [-1, 1].map((sign) => {
    const prefix = sign < 0 ? 'Right' : 'Left';
    const thigh = bone(prefix + 'UpLeg'),
      knee = bone(prefix + 'Leg'),
      ankle = bone(prefix + 'Foot');
    const neutral = rest.clone().add(thigh.position).add(knee.position).add(ankle.position);
    return { sign, thigh, knee, ankle, neutral };
  });
  const nodes = [
    hips,
    spine,
    chest,
    head,
    left,
    leftElbow,
    right,
    rightElbow,
    ...['Right', 'Left']
      .flatMap((side) => ['Twist1', 'Twist2', 'Twist3', 'Hand'].map((id) => bone(side + id)))
      .filter(Boolean),
    ...legs.flatMap((l) => [l.thigh, l.knee, l.ankle]),
  ];
  const prev = nodes.map(Q),
    held = nodes.map(Q),
    oldHips = V(),
    startHips = V();
  let tag = null,
    start = 0,
    blend = 0,
    last = -1;
  const base = nodes.map(() => Q());
  let applied = false;
  function reset() {
    if (!applied) return;
    hips.position.copy(pelvis);
    nodes.forEach((b, i) => b.quaternion.copy(base[i]));
    applied = false;
  }
  function solve(targets, weight) {
    const center = hips.position.clone();
    const offsets = legs.map((l) => l.thigh.position.clone().applyQuaternion(hips.quaternion));
    legs.forEach(({ knee, ankle }, i) => {
      const a = center.clone().add(offsets[i]),
        goal = targets[i][0];
      const reach = knee.position.length() + ankle.position.length() - 0.004;
      const d2 = (goal.x - a.x) ** 2 + (goal.z - a.z) ** 2;
      center.y = min(center.y, goal.y - offsets[i].y + Math.sqrt(max(0.001, reach * reach - d2)));
    });
    hips.position.lerp(center, weight);
    legs.forEach(({ thigh, knee, ankle, sign }, i) => {
      const [goal, foot, yaw] = targets[i];
      const axis = goal.clone().sub(center).sub(offsets[i]);
      const length = axis.length();
      axis.normalize();
      const ab = knee.position.length(),
        bc = ankle.position.length();
      const along = (ab * ab - bc * bc + length * length) / (2 * length);
      const forward = yaw == null ? V(sign * (hero ? 0.15 : 0.26), 0, 1) : V(sin(yaw), 0, cos(yaw));
      forward.addScaledVector(axis, -axis.dot(forward)).normalize();
      const joint = axis
        .clone()
        .multiplyScalar(along)
        .addScaledVector(forward, Math.sqrt(max(0, ab * ab - along * along)));
      const upper = Q().setFromUnitVectors(knee.position.clone().normalize(), joint.clone().normalize());
      const lower = Q().setFromUnitVectors(
        ankle.position.clone().normalize(),
        axis.multiplyScalar(length).sub(joint).normalize(),
      );
      thigh.quaternion.slerp(relative(hips.quaternion, upper), weight);
      knee.quaternion.slerp(relative(upper, lower), weight);
      ankle.quaternion.slerp(relative(lower, foot), weight);
    });
  }

  function gait(a) {
    // Player locomotion is captured. Only the legion needs this lateral IK layer.
    if (hero) return;
    const lateral = a.sidestep || 0;
    const w = a.walk * abs(lateral);
    if (w <= 0.001) return;
    hips.position.y -= 0.024 * w;
    const targets = legs.map(({ sign }) => {
      const phase = (a.phase + (sign < 0 ? 0.5 : 0)) % 1;
      const support = 0.563;
      const swing = max(0, (phase - support) / (1 - support));
      const lift = sin(PI * swing) ** 2;
      const stride = 1.02;
      const z = stride * (0.5 * support - phase + swing * swing * (3 - 2 * swing));
      // Heel strikes first, followed by a planted sole and a late toe-off.
      const pitch = lift * (0.22 + 0.31 * cos(swing * PI));
      const x = sign * (0.154 + 0.02 * lift) + z * lateral * 0.66;
      return [
        V(x, 0.155 + 0.129 * lift, z * Math.sqrt(max(0, 1 - lateral * lateral)) - 0.047),
        rot(pitch, sign * 0.067 + lateral * 0.19),
        sign * 0.143 + lateral * 0.28,
      ];
    });
    solve(targets, w);
  }
  function dodge(a) {
    const dir = a.direction - a.yaw,
      x = sin(dir),
      z = cos(dir),
      q = 1 - a.dash / 0.365;
    const tuck = ease(q, 0, 0.23) * (1 - ease(q, 0.69, 1)),
      land = ease(q, 0.51, 0.78) * (1 - ease(q, 0.78, 1));
    const lead = abs(x) > 0.52 ? (x > 0 ? 1 : -1) : z > 0 ? 1 : -1;
    const drive = sin(q * PI);
    hips.position.copy(rest).add(V(0.143 * x * drive, -0.17 * tuck - 0.13 * land, 0.154 * z * drive));
    hips.quaternion.copy(rot(0.12 * tuck, 0.24 * x * tuck, -0.14 * x * tuck));
    spine.quaternion.copy(rot(0.19 + 0.34 * tuck, 0.17 * x * drive, -0.18 * x * drive));
    chest.quaternion.copy(rot(0.115 * tuck, -0.28 * tuck, -0.09 * x * tuck));
    head.quaternion.copy(rot(-0.15 - 0.29 * tuck, -0.23 * x * tuck + 0.16 * tuck, 0.09 * x * tuck));
    right.quaternion.copy(rot(0.12 + 0.44 * tuck, -0.21 * tuck, -0.39 * tuck));
    rightElbow.quaternion.copy(rot(-0.88 - 0.23 * tuck, 0.15, 0.09));
    left.quaternion.copy(rot(-0.17 - 0.72 * tuck, 0.03, 0.33 * tuck));
    leftElbow.quaternion.copy(rot(-0.67 - 0.39 * land, -0.24, -0.06));
    const targets = legs.map(({ sign, neutral }) => {
      const front = lead === sign;
      const flight = front
        ? ease(q, 0.055, 0.363) * (1 - ease(q, 0.36, 0.755))
        : ease(q, 0.2, 0.55) * (1 - ease(q, 0.59, 0.955));
      const reach = (front ? 0.34 : -0.39) * tuck;
      const f = neutral.clone();
      f.x += x * reach;
      f.y += (front ? 0.236 : 0.21) * flight;
      f.z += z * reach;
      return [
        f,
        rot((front ? -0.11 : 0.55) * flight, 0.32 * x * tuck + 0.096 * sign * tuck),
        sign * 0.29 + 0.37 * x * tuck,
      ];
    });
    solve(targets, 1);
  }
  function articulated({ thigh, knee, ankle }) {
    const parent = hips.quaternion.clone(),
      pos = hips.position.clone();
    for (const b of [thigh, knee, ankle]) {
      pos.add(b.position.clone().applyQuaternion(parent));
      parent.multiply(b.quaternion);
    }
    return [pos, parent];
  }
  // Account for the approach applied by gameplay. A trailing boot holds
  // its earlier world position, then takes a short catch-up step. During
  // the much longer Ember dash the trailing foot actually leaves the floor.
  function approach(a) {
    if (a.stepIn < 0.0001) return;
    const t = a.strike,
      dist = a.stepIn / a.scale;
    const w = ease(t, 0, 0.16) * (1 - ease(t, 1.14, 1.39));
    const rear = a.combo === 1 || a.combo === 3 ? -1 : 1;
    const home = ease(t, 0.718, 1.168);
    const travel = min(0.345, dist) * (1 - home);
    hips.position.z -= 0.43 * travel * w;
    const targets = legs.map((l) => {
      const [f, q] = articulated(l);
      const yaw = 3.2 * q.y + l.sign * 0.2;
      if (l.sign === rear) {
        f.z -= 0.57 * travel;
        f.y += min(1, dist / 0.2) * 0.096 * sin(PI * home) ** 2;
        if (a.combo === 4) f.y += 0.176 * sin(PI * ease(t, 0.23, 0.827)) ** 2;
      } else {
        f.z += 0.43 * travel;
      }
      return [f, q, yaw * 0.44];
    });
    solve(targets, w);
  }
  function ready(a, t) {
    const breath = sin(t * 3.21 + a.i);
    const settled = 1 - ease(a.walk, 0, 0.87);
    const prep = settled * (hero ? 0.063 : giant ? 0.056 : role === 'vesper' ? 0.088 : 0.041);
    if (prep <= 0.0001) return;
    hips.position.y -= prep * (1 + 0.084 * breath);
    hips.position.x += settled * (0.018 + 0.009 * breath);
    solve(
      legs.map((l) => [l.neutral, rot(0, l.sign * 0.076), l.sign * 0.24]),
      settled,
    );
    if (hero) {
      chest.rotateY(-0.236 * settled);
      spine.rotateX(0.11 * settled);
      head.rotateY(0.155 * settled);
      right.rotateX(-0.17 * settled);
      rightElbow.rotateX(-0.24 * settled);
      left.rotateX(-0.28 * settled);
      leftElbow.rotateX(-0.26 * settled);
    } else if (role === 'vesper') {
      spine.rotateX(0.223 * settled);
      head.rotateX(-0.172 * settled);
      right.rotateX((-0.24 + 0.12 * breath) * settled);
      left.rotateX((-0.1 - 0.15 * breath) * settled);
      leftElbow.rotateX(-0.21 * settled);
      head.rotateZ(0.075 * settled * breath);
    } else if (role === 'guard') {
      spine.rotateX(0.084 * settled);
      left.rotateX(-0.14 * settled);
      leftElbow.rotateX(-0.27 * settled);
      right.rotateZ(-0.18 * settled);
      rightElbow.rotateX(-0.23 * settled);
      head.rotateX(-0.084 * settled);
    } else if (role === 'knight') {
      spine.rotateX(0.094 * settled);
      chest.rotateY(-0.196 * settled);
      head.rotateY(0.146 * settled);
      right.rotateZ(-0.175 * settled);
      rightElbow.rotateX(-0.297 * settled);
    } else if (role === 'king') {
      spine.rotateX(0.075 * settled);
      left.rotateZ(0.145 * settled);
      rightElbow.rotateX(-0.163 * settled);
      head.rotateX(-0.09 * settled);
    } else if (giant) {
      spine.rotateX(0.095 * settled);
      chest.rotateY(-0.12 * settled);
      rightElbow.rotateX(-0.22 * settled);
      left.rotateZ(0.144 * settled);
    }
  }
  function stagger(a) {
    // The upper body follows the shared RGB take. Let a rear boot catch
    // the falling mass and come back without erasing an interrupted step.
    const t = a.recoil;
    const recoil = hero ? 0.65 : role === 'guard' || role === 'king' ? 0.55 : 1;
    const out = ease(t, 0.048, 0.303),
      home = ease(t, 0.418, 0.77);
    const catchStep = (out - home) * recoil;
    const lift = Math.pow(sin(PI * out), 2) + 0.68 * Math.pow(sin(PI * home), 2);
    if (catchStep < 0.001) return;
    hips.position.z -= 0.073 * catchStep;
    hips.position.y -= 0.039 * catchStep;
    const targets = legs.map((l) => {
      const [foot, q] = articulated(l);
      if (l.sign > 0) {
        foot.z -= 0.278 * catchStep;
        foot.x += 0.052 * catchStep;
        foot.y += 0.104 * lift * recoil;
        q.multiply(rot(0.16 * lift, 0.12 * catchStep));
      }
      return [foot, q, l.sign * 0.242];
    });
    solve(targets, ease(t, 0, 0.048) * (1 - ease(t, 0.75, 0.83)));
  }
  function aboutTurn(a) {
    // Lock each support in the arena while transferring the weight to
    // the other side. Convert the footprints back into the turning frame.
    const t = a.pivot,
      phase = a.yaw - a.launchYaw;
    const w = ease(t, 0, 0.134) * (1 - ease(t, 0.806, 1));
    hips.position.z *= 1 - 0.58 * w;
    hips.position.y += 0.069 * w;
    const targets = legs.map(({ sign, neutral }) => {
      const foot = neutral.clone();
      if (sign < 0) {
        const cross = ease(t, 0.35, 0.808);
        foot.x = -0.284 + 0.568 * cross + 0.432 * sin(PI * cross);
        foot.z = 0.461 - 0.922 * cross + 0.144 * sin(PI * cross);
        foot.y += 0.163 * sin(PI * cross) ** 2;
      } else {
        const lead = ease(t, 0.018, 0.364),
          finish = ease(t, 0.715, 0.996);
        foot.x = 0.214 * (1 - lead - finish);
        foot.z = 0.035 - 0.403 * lead + 0.334 * finish;
        foot.y += 0.114 * sin(PI * lead) ** 2 + 0.107 * sin(PI * finish) ** 2;
      }
      foot.applyAxisAngle(V(0, 1, 0), -phase);
      return [foot, rot(0, sign * 0.126), sign * 0.24];
    });
    solve(targets, w);
  }
  function exposed(a) {
    // A low asymmetrical recovery pose is the visual cue for bonus damage.
    const t = a.recovery - a.rest;
    const k = ease(t, 0.01, 0.436) * ease(a.rest, 0.014, 0.434);
    const drop = ease(t, 0.084, 0.406) * (1 - ease(t, 0.47, 0.86));
    hips.position.y -= 0.211 * k;
    hips.position.z += 0.073 * k;
    hips.quaternion.multiply(rot(0.071 * k, 0.128 * k, -0.067 * k));
    const targets = legs.map((l) => {
      const foot = l.neutral.clone();
      if (l.sign < 0) {
        foot.z += 0.209 * k;
        foot.y += 0.084 * sin(PI * k) ** 2;
        foot.x -= 0.062 * k;
      }
      return [foot, rot(0, l.sign * 0.12 * k), l.sign * 0.246];
    });
    solve(targets, ease(k, 0, 0.45));
    spine.rotateX(0.218 * k);
    chest.rotateX(0.119 * k);
    head.rotateX(0.152 * k + 0.113 * drop);
    left.rotateX(0.145 * k);
    right.rotateX(-0.267 * k);
    rightElbow.rotateX(-0.263 * k);
    right.rotateZ(-0.22 * k);
  }
  function collapse(a) {
    const q = ease(a.dead, 0.04, hero ? 1.07 : 0.58);
    const k = ease(a.dead, 0.024, hero ? 0.63 : 0.382);
    const bow = ease(a.dead, 0.28, hero ? 1.22 : 0.67);
    hips.position.lerp(rest.clone().add(V(-0.053, -0.613, 0.037)), k);
    hips.quaternion.slerp(rot(0.04, -0.32, -0.065), k);
    spine.quaternion.slerp(rot(0.16 + 0.44 * bow, 0.1, 0.086), q);
    chest.quaternion.slerp(rot(0.02 + 0.19 * bow, 0.13, -0.09), q);
    head.quaternion.slerp(rot(0.38 * bow, -0.19, 0.155), q);
    right.quaternion.slerp(rot(-0.18, 0.05, -0.48), q);
    rightElbow.quaternion.slerp(rot(-0.46, 0.18, 0.14), q);
    left.quaternion.slerp(rot(0.03, -0.15, 0.03), q);
    leftElbow.quaternion.slerp(rot(-0.27, -0.13, -0.12), q);
    solve(
      legs.map(({ sign: s }) =>
        s > 0 ? [V(0.25, 0.155, 0.402), rot(0, 0.13)] : [V(-0.27, 0.264, -0.459), rot(1.17, -0.29)],
      ),
      k,
    );
  }
  function smoothTransitions(a, t, mode) {
    const state =
      a.dead >= 0
        ? 'dead'
        : a.dash > 0
          ? 'dash'
          : a.recoil >= 0
            ? 'recoil'
            : a.strike >= 0
              ? 'swing' + a.moveNumber
              : mode;
    if (tag !== state) {
      if (tag !== null && last <= t && t - last < 0.18) {
        start = t;
        blend =
          a.recoil >= 0 ? 0.063 : a.dash > 0 ? 0.068 : a.strike >= 0 ? (a.linked ? 0.113 : 0.09) : 0.14;
        nodes.forEach((_, i) => held[i].copy(prev[i]));
        startHips.copy(oldHips);
      } else blend = 0;
      tag = state;
    }
    if (t - start < blend && blend > 0) {
      const w = 1 - ease(t - start, 0, blend);
      hips.position.lerp(startHips, w);
      nodes.forEach((b, i) => b.quaternion.slerp(held[i], w));
    }
    nodes.forEach((b, i) => prev[i].copy(b.quaternion));
    oldHips.copy(hips.position);
    last = t;
  }
  return {
    reset,
    clear() {
      tag = null;
      blend = 0;
      last = -1;
    },
    update(a, t, mode, fxTime = t) {
      nodes.forEach((b, i) => base[i].copy(b.quaternion));
      pelvis.copy(hips.position);
      applied = true;
      if (a.dead >= 0) collapse(a);
      else if (hero && a.dash > 0) dodge(a);
      else if (a.recoil < 0 && a.strike < 0) {
        if (mode === 'fight') ready(a, t);
        gait(a);
        if (hero && a.healCD > 0) {
          const q = 1.1 - a.healCD,
            k = ease(q, 0, 0.21) * (1 - ease(q, 0.29, 0.59));
          left.rotateX(-0.42 * k);
          leftElbow.rotateX(-0.98 * k);
          leftElbow.rotateZ(-0.52 * k);
          head.rotateX(0.15 * k);
        }
      } else if (hero && a.strike >= 0 && a.recoil < 0) approach(a);
      else if (!giant && a.recoil >= 0) stagger(a);
      if (giant && a.pivot > 0 && a.pivot < 1 && a.dead < 0) aboutTurn(a);
      if (giant && a.rest > 0 && a.dead < 0) exposed(a);
      smoothTransitions(a, t, mode);
      // The captured pose and transition cache use game time. A brief
      // physical reaction continues even when a contact holds that time.
      if (!hero && a.impact)
        reactToImpact(a, fxTime, {
          hips,
          spine,
          chest,
          head,
          left,
          right,
          legs,
          articulated,
          solve,
        });
    },
  };
}
