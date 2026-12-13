import { Matrix4, Vector3, Quaternion, MathUtils } from 'three';
import { RELEASE, ramp } from '../src/archery.js';

// Match the visible hand opening, not the early visual effect in the generated film.
// The shot starts with raised arms. Keep the rig's lead-in, compress the long hold.
const clock = [
  [0.42, 0],
  [0.69, 26],
  [0.788, 106],
  [RELEASE, 136],
  [0.976, 148],
  [1.12, 161],
  [1.235, 177],
  [1.355, 223],
  [1.43, 239],
];
export function sampleTime(t) {
  for (let i = 1; i < clock.length; i++) {
    const [t0, f0] = clock[i - 1],
      [t1, f1] = clock[i];
    if (t <= t1) return MathUtils.lerp(f0, f1, MathUtils.clamp((t - t0) / (t1 - t0), 0, 1));
  }
  return clock.at(-1)[1];
}
const vec = (p) => new Vector3().fromArray(p),
  q = () => new Quaternion();
const axis = (a, b) => b.clone().sub(a).normalize();
const cap = (delta, max) => q().rotateTowards(delta, max);
const swing = (from, to, strength, max) =>
  q().slerp(cap(q().setFromUnitVectors(from, to), max), strength);
function sample(tracks, name, f) {
  const p = new Vector3();
  let sum = 0;
  // Small symmetric kernel in video time. It does not delay the release.
  for (let j = -5; j <= 6; j++) {
    const k = Math.floor(f) + j,
      w = Math.exp(-0.5 * ((k - f) / 1.8) ** 2);
    const [x, y, z] = tracks[name][MathUtils.clamp(k, 0, 239)];
    p.addScaledVector(new Vector3(z, y, -x), w);
    sum += w;
  }
  return p.divideScalar(sum);
}
export function retarget(root, motion) {
  const clip = root.listAnimations().find((a) => a.getName() === 'Rake');
  const channels = clip.listChannels().filter((c) => c.getTargetPath() === 'rotation');
  const nodes = Object.fromEntries(root.listNodes().map((n) => [n.getName(), n]));
  const outputs = Object.fromEntries(
    channels.map((c) => [c.getTargetNode().getName(), c.getSampler().getOutput()]),
  );
  const times = channels[0].getSampler().getInput();
  const rest = Object.fromEntries(
    Object.keys(outputs).map((name) => [name, nodes[name].getRotation().slice()]),
  );
  const releaseIndex = Array.from(times.getArray()).findIndex((t) => t > RELEASE - 1e-6);
  const changed = ['Chest', 'Head', 'RightArm', 'RightForeArm', 'LeftArm', 'LeftForeArm'];
  const rotations = Object.fromEntries(changed.map((name) => [name + '.quaternion', []]));
  const world = (name) => q().fromArray(nodes[name].getWorldRotation()).normalize();
  const pos = (name) => vec(nodes[name].getWorldTranslation());
  const segment = (a, b) => axis(pos(a), pos(b));
  function setWorld(name, rotation) {
    const node = nodes[name],
      parent = q().fromArray(node.getParentNode().getWorldRotation()).normalize();
    node.setRotation(parent.invert().multiply(rotation).normalize().toArray());
  }
  for (let i = 0; i < times.getCount(); i++) {
    const t = times.getScalar(i),
      f = sampleTime(t);
    for (const [name, out] of Object.entries(outputs)) nodes[name].setRotation(out.getElement(i, []));
    const weight = ramp(t, 0.43, 0.72) * (1 - ramp(t, 1.28, 1.44));
    if (weight > 0) {
      const joint = (name) => sample(motion.tracks, name, f),
        direction = (a, b) => axis(joint(a), joint(b));
      const oldHead = world('Head');
      // Chest motion carries the entire contact triangle so both hands stay together.
      const across = direction('RightArm', 'LeftArm');
      const forward = across.clone().cross(direction('Hips', 'Neck1')).normalize();
      const torso = q().setFromRotationMatrix(
        new Matrix4().makeBasis(across, forward.clone().cross(across), forward),
      );
      const chest = world('Chest');
      const adjustment = torso.multiply(chest.clone().invert());
      setWorld(
        'Chest',
        q()
          .slerp(cap(adjustment, 0.36), weight * 0.58)
          .multiply(chest),
      );
      setWorld(
        'Head',
        swing(
          new Vector3(0, 1, 0).applyQuaternion(oldHead),
          direction('Head', 'HeadEnd'),
          weight * 0.56,
          0.23,
        ).multiply(oldHead),
      );
      // A projected pole can rotate the elbow around the shoulder-to-contact line,
      // without pulling the drawing fingers away from their animated socket.
      const contact = pos('Nock');
      const mark = clip.listChannels().find((c) => c.getTargetNode() === nodes.Nock);
      if (mark)
        contact.copy(
          vec(mark.getSampler().getOutput().getElement(i, [])).applyMatrix4(
            new Matrix4().fromArray(nodes.Regalia.getWorldMatrix()),
          ),
        );
      const line = axis(pos('RightArm'), contact);
      const current = segment('RightArm', 'RightForeArm').projectOnPlane(line).normalize();
      const wanted = direction('RightArm', 'RightForeArm').projectOnPlane(line).normalize();
      const angle = Math.atan2(line.dot(current.clone().cross(wanted)), current.dot(wanted));
      const pole = MathUtils.clamp(angle, -0.24, 0.24) * weight * (1 - ramp(t, RELEASE, 1.015));
      setWorld('RightArm', q().setFromAxisAngle(line, pole).multiply(world('RightArm')));
      // After release, retarget directions and keep original segment lengths, wrist swing,
      // three forearm roll helpers, individual digit tracks and bow parenting.
      for (const side of ['Right', 'Left']) {
        const arm = side + 'Arm',
          elbow = side + 'ForeArm',
          hand = side + 'Hand';
        const blend = weight * ramp(t, RELEASE, side === 'Right' ? 1.012 : 1.075);
        if (!blend) continue;
        const upper = swing(segment(arm, elbow), direction(arm, elbow), blend * 0.81, 1.24).multiply(
          world(arm),
        );
        const lower = swing(segment(elbow, hand), direction(elbow, hand), blend * 0.75, 1.35).multiply(
          world(elbow),
        );
        setWorld(arm, upper);
        setWorld(elbow, lower);
      }
    }
    for (const name of changed) {
      const a = rotations[name + '.quaternion'],
        rotation = q().fromArray(nodes[name].getRotation()).normalize();
      let values = rotation.toArray();
      if (i && rotation.dot(q().fromArray(a, a.length - 4)) < 0) values = values.map((n) => -n);
      a.push(...values);
    }
  }
  // Retiming can concentrate a large recovery arc into three keys. Filter on
  // the quaternion hemisphere, never across the held-contact interval.
  for (const name of ['RightArm', 'RightForeArm', 'LeftArm', 'LeftForeArm']) {
    const a = rotations[name + '.quaternion'],
      raw = a.slice();
    for (let i = 0; i < times.getCount(); i++) {
      const t = times.getScalar(i);
      const mix = ramp(t, RELEASE, 0.954) * (1 - ramp(t, 1.35, 1.455));
      if (!mix) continue;
      const ref = q().fromArray(raw, i * 4);
      const sum = [0, 0, 0, 0];
      for (let j = Math.max(releaseIndex, i - 14); j <= Math.min(times.getCount() - 1, i + 14); j++) {
        const r = q().fromArray(raw, j * 4);
        const factor =
          Math.exp(-0.5 * ((i - j) / (name.startsWith('Right') ? 4.35 : 1.5)) ** 2) *
          Math.sign(ref.dot(r));
        for (let k = 0; k < 4; k++) sum[k] += factor * raw[j * 4 + k];
      }
      ref.slerp(q().fromArray(sum).normalize(), mix).toArray(a, i * 4);
    }
  }
  for (const name of changed) outputs[name].setArray(new Float32Array(rotations[name + '.quaternion']));
  // Restore the skin's authored rest transform, independent of the last animation key.
  for (const name of Object.keys(outputs)) nodes[name].setRotation(rest[name]);
  return rotations;
}
