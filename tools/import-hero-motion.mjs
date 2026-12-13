// Offline only. Export the five performances on Mixamo's Default Character
// without skin, binary FBX at 60 fps, key reduction off, In Place unchecked.
// Only knight-specific motion measurements enter the game's build inputs.
import { AnimationMixer, Vector3, Quaternion, Euler, LoopOnce, MathUtils } from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] || '.checks/mix';
const v = () => new Vector3(),
  q = () => new Quaternion();
const { lerp, clamp, smoothstep } = MathUtils;
function take(file) {
  const bytes = new Uint8Array(readFileSync(join(dir, file + '.fbx')));
  const root = new FBXLoader().parse(bytes.buffer, '');
  const clip = root.animations[0],
    mixer = new AnimationMixer(root);
  const bone = (n) => root.getObjectByName('mixamorig' + n);
  const at = (n) => bone(n).getWorldPosition(v());
  const rotation = (n) => bone(n).getWorldQuaternion(q());
  const bind = new Map(
    ['Hips', 'Spine2', 'Head', 'RightFoot', 'LeftFoot'].map((n) => [n, rotation(n).invert()]),
  );
  const length = Math.round(clip.duration * 60);
  const action = mixer.clipAction(clip);
  action.setLoop(LoopOnce, 1).play();
  action.clampWhenFinished = true;
  function read(frame) {
    action.paused = false;
    mixer.setTime(frame / 60);
    const xyz = (n) => new Euler().setFromQuaternion(rotation(n).multiply(bind.get(n)), 'YXZ');
    const angles = (n) => xyz(n).toArray().slice(0, 3);
    const axis = (from, to) => at(to).sub(at(from)).normalize().toArray();
    const p = at('Hips');
    const limbs = ['Right', 'Left'].map((side) => {
      const f = at(side + 'Foot'),
        toe = at(side + 'ToeBase');
      return {
        u: axis(side + 'Arm', side + 'ForeArm'),
        f: axis(side + 'ForeArm', side + 'Hand'),
        foot: [f.x, f.y, f.z - p.z, toe.y, xyz(side + 'Foot').x],
      };
    });
    return [
      p.toArray(),
      angles('Hips'),
      angles('Spine2'),
      angles('Head'),
      ...limbs.flatMap((l) => [l.u, l.f, l.foot]),
    ].flat();
  }
  return { read, length };
}
const frames = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
const mix = (a, b, w) => a.map((x, i) => lerp(x, b[i], w));
function loop(name, start, expected) {
  const { read, length } = take(name);
  if (length !== expected)
    throw Error(name + ': expected ' + expected + ' sample intervals, got ' + length);
  const first = read(0),
    last = read(length);
  return (t) => {
    const u = (start / length + t) % 1;
    // Remove residual loop error including root travel without pinning
    // the lateral transfer of weight. The ankle samples use hip-relative Z.
    return read(u * length).map((x, i) => x - (last[i] - first[i]) * u);
  };
}
const walking = loop('walk', 14, 73),
  fast = loop('armedRun', 12, 42),
  heavy = loop('heavy', 14, 49);
function locomotion(running) {
  const at = running ? (t) => mix(heavy(t), fast(t), 0.565) : walking;
  const raw = frames(96, at);
  const mean = (k) => raw.slice(0, -1).reduce((s, r) => s + r[k] / 96, 0);
  const center = mean(0),
    base = mean(1),
    yaw = mean(4),
    chest = mean(7),
    tilt = mean(3),
    lean = mean(6);
  const ret = raw.map((a, i) => {
    const result = [
      (a[0] - center) * (running ? 0.011 : 0.009),
      (a[1] - base) * 0.009,
      a[3] - tilt,
      a[4] - yaw,
      a[5],
      a[6] - lean,
      a[7] - chest,
      a[8],
      a[9],
      a[10],
      a[11],
    ];
    for (let j = 0; j < 2; j++) {
      const k = 12 + j * 11;
      const [x, y, z, toe, pitch] = a.slice(k + 6, k + 11);
      // The right and left heel strikes start at 0.5 and 0 respectively.
      const ph = (i / 96 + (j === 0 ? 0.5 : 0)) % 1;
      const stance = running ? 0.3 : 0.578;
      const flight = smoothstep(ph, stance - 0.015, stance + 0.144) * (1 - smoothstep(ph, 0.866, 1));
      result.push(
        ...a.slice(k, k + 6),
        (x - center) * 0.01,
        Math.max(0, Math.min(y - 8.7, toe) - (running ? 0.5 : 1.5)) * 0.01 * flight,
        z * 0.01,
        clamp(pitch, -0.4, 1.2),
      );
    }
    return result;
  });
  // Periodic low-pass at the seam, so both pose and velocity match.
  return ret.map((row, i) =>
    row.map((x, k) => [1, 4, 6, 4, 1].reduce((s, w, j) => s + (w * ret[(i + 94 + j) % 96][k]) / 16, 0)),
  );
}
const combo = take('combo'),
  down = take('down');
if (combo.length !== 212 || down.length !== 90)
  throw Error('Use Slash Combo and Downward Slash at 60fps.');
function action(source, keys, sigma = 2.55) {
  return frames(120, (u) => {
    const t = u * 1.46;
    const k = keys.findIndex(([x], i) => i > 0 && x >= t),
      [a, from] = keys[k - 1],
      [b, to] = keys[k];
    const frame = lerp(from, to, (t - a) / (b - a));
    const x = source.read(frame);
    return [...x.slice(3, 9), ...x.slice(12, 18), ...x.slice(23, 29)];
  }).map((row, i, all) =>
    row.map((x, k) => {
      let sum = 0,
        weight = 0;
      for (let d = -7; d <= 7; d++) {
        const w = Math.exp(-0.5 * (d / sigma) ** 2);
        sum += w * all[clamp(i + d, 0, 120)][k];
        weight += w;
      }
      return sum / weight;
    }),
  );
}
const game = {
  Advance: locomotion(false),
  Run: locomotion(true),
  Rake: action(combo, [
    [0, 4],
    [0.31, 26],
    [0.59, 45.1],
    [0.83, 51],
    [1.46, 59],
  ]),
  Return: action(combo, [
    [0, 53],
    [0.32, 63],
    [0.59, 75.4],
    [0.87, 82],
    [1.46, 91],
  ]),
  Zenith: action(
    down,
    [
      [0, 2],
      [0.3, 24.6],
      [0.59, 38.7],
      [0.89, 46],
      [1.46, 78],
    ],
    3.35,
  ),
};
const out = JSON.stringify(game, (_, x) => (typeof x === 'number' ? +x.toFixed(5) : x));
writeFileSync('art/hero/performance.json', out + '\n');
console.log('Sun Knight motion measurements:', Object.keys(game), out.length);
