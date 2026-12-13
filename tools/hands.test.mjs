import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { CONTACT, RECOIL_TIME, SWING_TIME } from '../src/encounter.js';
import { readFile } from 'node:fs/promises';
import { sampleTime } from './retarget-archer.mjs';
import assert from 'node:assert/strict';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import {
  Line3,
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  Quaternion,
  Vector3,
  PerspectiveCamera,
} from 'three';
import { projectCamera, shots } from '../src/camera.js';
import { MeshBVH } from 'three-mesh-bvh';
import { roster } from '../src/roster.js';
import { RELEASE } from '../src/archery.js';
import { impactTime } from '../src/eclipse.js';
import { heroActions } from './hero-attack.mjs';
import { eclipseAttacks } from './eclipse-attacks.mjs';
import { combinations } from '../src/rhythm.js';
import { WALK_STRIDE, RUN_STRIDE } from '../src/footwork.js';

await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const raw = (await io.read('art/boss/soldier.glb')).getRoot().listMeshes()[0].listPrimitives()[0];
const digits = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'];
const sides = ['Left', 'Right'];
const field = (pr, k) => pr.getAttribute(k);
const vec = (array) => new Vector3().fromArray(array);

// Use only the Tripo source as the reference. Do not depend on generator
// bounds or joint assignments to decide which vertices need to survive.
function surface(pr, source, archer = false) {
  const position = field(pr, 'POSITION'),
    uv = field(pr, 'TEXCOORD_0'),
    normal = field(pr, 'NORMAL');
  const keys = new Map();
  for (let i = 0; i < position.getCount(); i++) {
    let [x, y, z] = position.getElement(i, []),
      [nx, ny, nz] = normal.getElement(i, []);
    if (source) {
      [x, y, z] = [-z, y, x].map((n) => Math.fround(n * 1.96));
      [nx, nz] = [-nz, nx];
    }
    if (
      archer
        ? Math.abs(x) > 0.163 * 1.96 && y > 0.414 * 1.96 && y < 0.518 * 1.96
        : Math.abs(x) > 0.195 * 1.96 && y > 0.33 * 1.96 && y < 0.534 * 1.96
    )
      keys.set(i, [x, y, z, nx, ny, nz, ...uv.getElement(i, [])].join(','));
  }
  const faces = [],
    idx = pr.getIndices().getArray();
  for (let i = 0; i < idx.length; i += 3) {
    const tri = [keys.get(idx[i]), keys.get(idx[i + 1]), keys.get(idx[i + 2])];
    if (tri.some((k) => k === undefined)) continue;
    // Meshoptimizer may cyclically permute the three indices.
    const k = tri.indexOf([...tri].sort()[0]);
    faces.push([tri[k], tri[(k + 1) % 3], tri[(k + 2) % 3]].join('/'));
  }
  return { vertices: [...keys.values()].sort(), faces: faces.sort() };
}
const original = surface(raw, true);
function checkSurface(pr) {
  for (const map of ['BaseColor', 'Normal', 'MetallicRoughness']) {
    const image = (mesh) => mesh.getMaterial()['get' + map + 'Texture']().getImage();
    assert.equal(Buffer.compare(image(raw), image(pr)), 0, 'Changed Tripo texture ' + map);
  }
  const { vertices, faces } = surface(pr, false);
  for (const [key, actual] of Object.entries({ vertices, faces })) {
    assert.equal(actual.length, original[key].length, key);
    const mismatch = actual.findIndex((v, i) => v !== original[key][i]);
    assert.equal(mismatch, -1, 'Changed original hand ' + key + ' at ' + mismatch);
  }
}

function skinData(body) {
  const pr = body.getMesh().listPrimitives()[0],
    skin = body.getSkin(),
    bones = skin.listJoints();
  const bind = bones.map((_, i) =>
    new Matrix4().fromArray(skin.getInverseBindMatrices().getElement(i, [])),
  );
  const pos = field(pr, 'POSITION'),
    joint = field(pr, 'JOINTS_0'),
    weight = field(pr, 'WEIGHTS_0');
  const used = new Set(),
    seams = new Map(),
    verts = [];
  for (let i = 0; i < pos.getCount(); i++) {
    const rest = vec(pos.getElement(i, []));
    if (Math.abs(rest.x) < 0.195 * 1.96 || rest.y < 0.33 * 1.96 || rest.y > 0.534 * 1.96) continue;
    const indices = joint.getElement(i, []),
      weights = weight.getElement(i, []);
    assert.ok(Math.abs(weights.reduce((a, b) => a + b, 0) - 1) < 1e-6);
    const key = rest.toArray().join(','),
      signature = [...indices, ...weights].join(',');
    if (seams.has(key)) assert.equal(signature, seams.get(key), 'UV seam mismatch');
    seams.set(key, signature);
    const name = bones[indices[0]].getName();
    used.add(name);
    const side = rest.x > 0 ? 'Left' : 'Right';
    const digit = digits.find((d) => name.startsWith(side + d));
    weights.forEach((w, j) => {
      if (!w) return;
      const target = bones[indices[j]].getName();
      assert.ok(target.startsWith(side), 'Opposite hand weight');
      if (rest.y < 0.456 * 1.96) assert.ok(digit && target.startsWith(side + digit), 'Coupled fingers');
    });
    if (digit) verts.push({ rest, indices, weights, side, digit });
  }
  return { verts, bones, bind, used };
}
function collider(prop) {
  const pr = prop.getMesh().listPrimitives()[0],
    geom = new BufferGeometry();
  geom.setAttribute('position', new BufferAttribute(field(pr, 'POSITION').getArray(), 3));
  geom.setIndex(new BufferAttribute(pr.getIndices().getArray().slice(), 1));
  return new MeshBVH(geom);
}

// Sample the actual exported tracks, including the halfway poses a viewer
// interpolates between keys. All channels in each baked clip share a clock.
function* poses(clip) {
  const channels = clip.listChannels();
  const times = channels[0].getSampler().getInput();
  const tracks = channels.map((c) => {
    const sampler = c.getSampler();
    assert.ok(sampler.getInput() === times);
    assert.equal(sampler.getInterpolation(), 'LINEAR');
    const output = sampler.getOutput();
    const node = c.getTargetNode();
    const path = c.getTargetPath();
    assert.ok(
      path === 'rotation' || path === 'translation' || path === 'weights',
      'Unexpected joint track ' + path,
    );
    return (i, j, fraction) => {
      const a = output.getElement(i, []),
        b = output.getElement(j, []);
      if (path === 'rotation') {
        const q = new Quaternion().fromArray(a).normalize();
        node.setRotation(q.slerp(new Quaternion().fromArray(b).normalize(), fraction).toArray());
      } else if (path === 'weights') node.setWeights(a.map((v, k) => v + (b[k] - v) * fraction));
      else node.setTranslation(vec(a).lerp(vec(b), fraction).toArray());
    };
  });
  for (let sample = 0; sample <= times.getCount() - 1; sample += 0.5) {
    const i = Math.floor(sample),
      j = Math.ceil(sample);
    for (const apply of tracks) apply(i, j, sample - i);
    yield (times.getScalar(i) + times.getScalar(j)) * 0.5;
  }
}

const melee = ['vesper', 'guard', 'knight', 'king'];
test('Flow takes match their Native77 tracks and share one recoil source', async () => {
  const { takes } = JSON.parse(await readFile('art/mocap/takes.json'));
  const hashes = new Set();
  for (const name of [...melee, 'recoil']) {
    const src = 'art/mocap/' + name + '/';
    const clip = JSON.parse(await readFile(src + 'native77.json'));
    const sha = createHash('sha256')
      .update(await readFile(src + 'Flow.mp4'))
      .digest('hex');
    assert.equal(clip.sourceSHA256, sha);
    hashes.add(sha);
    assert.equal(clip.start, takes[name].start);
    assert.equal(clip.end, takes[name].end);
    assert.equal(clip.fps, 30);
    assert.equal(clip.names.length, 77);
    for (const joint of clip.names) {
      assert.equal(clip.tracks[joint].length, Math.round((clip.end - clip.start) * 30));
      assert.ok(clip.tracks[joint].every((p) => p.length === 3 && p.every(Number.isFinite)));
    }
  }
  assert.equal(hashes.size, 5);
});

function bootSoles(n) {
  const attr = n('Vesper').getMesh().listPrimitives()[0].getAttribute('POSITION');
  const result = {};
  for (const side of sides) {
    const origin = vec(n(side + 'Foot').getWorldTranslation()),
      points = [];
    for (let i = 0; i < attr.getCount(); i++) {
      const v = vec(attr.getElement(i, []));
      if (v.y < 0.11 && v.x * origin.x > 0) points.push(v.sub(origin));
    }
    assert.ok(points.length > 10);
    result[side] = (m) => {
      const e = m.elements;
      let min = Infinity;
      for (const v of points) min = Math.min(min, e[1] * v.x + e[5] * v.y + e[9] * v.z + e[13]);
      return min;
    };
  }
  return result;
}
for (const role of [...melee, 'hero'])
  test(role + ' steps into the attack, rolls the support boot and recovers in both LODs', async (t) => {
    let drift = 0,
      bend = 0,
      roll = 0,
      turn = 0,
      ground = Infinity;
    const deg = 180 / Math.PI,
      identity = new Quaternion();
    for (const suffix of ['', '-game']) {
      const root = (await io.read('art/' + role + '/' + role + suffix + '.glb')).getRoot();
      const nodes = new Map(root.listNodes().map((n) => [n.getName(), n]));
      const n = (name) => nodes.get(name);
      const matrix = (name) => new Matrix4().fromArray(n(name).getWorldMatrix());
      const pt = (name, y = 0) => new Vector3(0, y, 0).applyMatrix4(matrix(name));
      const weapon = n('Insignia');
      const sole = bootSoles(n);
      const lead = role === 'guard' ? 'Left' : 'Right';
      const rear = lead === 'Right' ? 'Left' : 'Right';
      if (role === 'vesper') assert.equal(weapon, undefined, 'Line infantry fights bare-handed');
      const geo = weapon ? collider(weapon).geometry : null;
      const shield = role === 'guard' ? collider(n('Regalia')) : null;
      const end = weapon?.getMesh().listPrimitives()[0].getAttribute('POSITION').getMax([])[1];
      for (const name of ['Rake', 'Recoil']) {
        const clip = root.listAnimations().find((c) => c.getName() === name);
        const attack = name === 'Rake';
        const times = clip.listChannels()[0].getSampler().getInput();
        assert.ok(
          Math.abs(times.getScalar(times.getCount() - 1) - (attack ? SWING_TIME : RECOIL_TIME)) < 1e-6,
        );
        assert.equal(times.getCount(), attack ? 121 : 73);
        assert.ok(
          !clip
            .listChannels()
            .some(
              (c) =>
                c.getTargetNode() === weapon ||
                (role !== 'vesper' &&
                  /^Right(Thumb|Index|Middle|Ring|Little)/.test(c.getTargetNode().getName())),
            ),
        );
        const feet = {};
        const initial = {};
        const hips = pt('Hips');
        let lift = 0,
          returnLift = 0,
          toeRoll = 0,
          travel = 0,
          plant = null,
          advance = 0,
          drop = 0;
        let wind = 0,
          follow = 0,
          hipStart = 0,
          hipFinish = 0;
        let prev,
          contact = false;
        for (const time of poses(clip)) {
          for (const side of sides) {
            const foot = pt(side + 'Foot');
            feet[side] ??= foot;
            if (!attack) drift = Math.max(drift, foot.distanceTo(feet[side]));
            else {
              const m = matrix(side + 'Foot');
              const y = sole[side](m);
              initial[side] ??= y;
              const height = y - initial[side];
              assert.ok(y > -0.009, 'sole below floor ' + time);
              if (side === rear) {
                assert.ok(Math.abs(height) < 0.002, 'lifted support foot ' + time);
                toeRoll = Math.max(toeRoll, 1 - m.elements[5]);
              } else {
                travel = Math.max(travel, foot.z - feet[side].z);
                if (time < CONTACT) lift = Math.max(lift, height);
                if (time > 0.9) returnLift = Math.max(returnLift, height);
                if (time > CONTACT - 0.03 && time < 0.91) {
                  plant ??= foot;
                  assert.ok(
                    Math.abs(height) < 0.002 && foot.distanceTo(plant) < 0.002,
                    'sliding contact ' + time,
                  );
                }
              }
              if (time > SWING_TIME - 0.0001)
                assert.ok(foot.distanceTo(feet[side]) < 0.001, 'missed recovery');
            }
            const cuff = n(side + 'Twist3'),
              axis = vec(cuff.getTranslation()).normalize();
            const wrist = new Quaternion().fromArray(n(side + 'Hand').getRotation()).normalize();
            assert.ok(Math.abs(axis.dot(vec(wrist.toArray()))) < 0.00001, 'Axial twist at wrist');
            bend = Math.max(bend, identity.angleTo(wrist) * deg);
            roll = Math.max(
              roll,
              identity.angleTo(new Quaternion().fromArray(cuff.getRotation()).normalize()) * deg,
            );
          }
          const q = new Quaternion()
            .fromArray((weapon || n('RightHand')).getWorldRotation())
            .normalize();
          if (prev) turn = Math.max(turn, prev.angleTo(q) * deg);
          prev = q;
          const m = matrix(weapon ? 'Insignia' : 'RightHand'),
            e = m.elements,
            pos = geo?.attributes.position;
          for (let i = 0; i < (pos?.count || 0); i++)
            ground = Math.min(
              ground,
              e[1] * pos.getX(i) + e[5] * pos.getY(i) + e[9] * pos.getZ(i) + e[13],
            );
          if (shield)
            assert.ok(
              !shield.intersectsGeometry(geo, matrix('Regalia').invert().multiply(m)),
              'Shield overlap at ' + time,
            );
          const tip = weapon ? pt('Insignia', end) : pt('RightHand', -0.149);
          if (!weapon) ground = Math.min(ground, tip.y);
          if (attack) {
            const pelvis = pt('Hips');
            advance = Math.max(advance, pelvis.z - hips.z);
            drop = Math.max(drop, hips.y - pelvis.y);
            const shoulder = matrix('Chest').elements[8],
              hip = matrix('Hips').elements[8];
            if (time < CONTACT - 0.1) {
              wind = Math.min(wind, shoulder);
              hipStart = Math.min(hipStart, hip);
            } else {
              follow = Math.max(follow, shoulder);
              hipFinish = Math.max(hipFinish, hip);
            }
          }
          if (attack && Math.abs(time - CONTACT) < 0.003) {
            contact = true;
            assert.ok(
              Math.abs(tip.x) < 0.2 && tip.y > 0.8 && tip.y < 1.4 && tip.z > (weapon ? 1.4 : 1.22),
              'Contact alignment',
            );
          }
          const face = pt('Head', 0.11);
          const segment = new Line3(pt(weapon ? 'Insignia' : 'RightHand'), tip);
          assert.ok(
            face.distanceTo(segment.closestPointToPoint(face, true, new Vector3())) > 0.28,
            'Head clearance',
          );
        }
        assert.equal(contact, attack);
        if (attack) {
          t.diagnostic(
            JSON.stringify({
              lift,
              returnLift,
              toeRoll,
              travel,
              advance,
              drop,
              wind,
              follow,
              hipStart,
              hipFinish,
            }),
          );
          assert.ok(plant && lift > 0.105 && returnLift > 0.09 && toeRoll > 0.04 && travel > 0.38);
          assert.ok(
            advance > 0.24 &&
              drop > 0.13 &&
              wind < -0.35 &&
              follow > 0.24 &&
              hipFinish - hipStart > 0.38,
          );
        }
      }
    }
    t.diagnostic(JSON.stringify({ drift, bend, roll, turn, ground }));
    assert.ok(drift < 0.001 && ground > 0.04);
    assert.ok(bend < 35 && roll < 70 && turn < 8);
  });

test('hero walk and run loop with stable knees, alternating contacts and planted feet in both LODs', async (t) => {
  for (const suffix of ['', '-game']) {
    const root = (await io.read('art/hero/hero' + suffix + '.glb')).getRoot();
    const nodes = new Map(root.listNodes().map((n) => [n.getName(), n]));
    const n = (key) => nodes.get(key),
      sole = bootSoles(n);
    const matrix = (key) => new Matrix4().fromArray(n(key).getWorldMatrix());
    const tip = n('Insignia').getMesh().listPrimitives()[0].getAttribute('POSITION').getMax([])[1];
    for (const [key, stride] of [
      ['Advance', WALK_STRIDE],
      ['Run', RUN_STRIDE],
    ]) {
      const running = key === 'Run',
        clip = root.listAnimations().find((c) => c.getName() === key);
      assert.ok(clip, key);
      const track = sides.map(() => ({ flat: [], lift: 0, angle: 0 }));
      let low = Infinity,
        clearance = Infinity;
      for (const time of poses(clip)) {
        clearance = Math.min(clearance, new Vector3(0, tip, 0).applyMatrix4(matrix('Insignia')).y);
        for (const [i, s] of sides.entries()) {
          const a = track[i],
            foot = matrix(s + 'Foot'),
            y = sole[s](foot);
          const k = new Quaternion().fromArray(n(s + 'Leg').getWorldRotation()).normalize();
          if (a.prev) a.angle = Math.max(a.angle, (a.prev.angleTo(k) * 180) / Math.PI);
          a.prev = k;
          const u = (time + 0.5 * i) % 1;
          if (u === 0) assert.ok(Math.abs(y) < 0.01, s + ' heel contact');
          if (running ? u >= 0.0625 && u <= 0.17 : u >= 0.125 && u <= 0.32) {
            a.flat.push(foot.elements[14] + u * stride);
            assert.ok(Math.abs(y) < 0.009, s + ' planted sole');
          }
          if (time === 0) a.first = foot;
          if (time === 1)
            assert.ok(
              foot.elements.every((v, j) => Math.abs(v - a.first.elements[j]) < 1e-5),
              s + ' loop seam',
            );
          low = Math.min(low, y);
          a.lift = Math.max(a.lift, y);
        }
      }
      assert.ok(low > -0.008 && clearance > 0.57, key + ' ground clearance');
      for (const [i, a] of track.entries()) {
        const drift = Math.max(...a.flat) - Math.min(...a.flat);
        t.diagnostic(
          [
            suffix || 'detail',
            key,
            sides[i],
            drift.toFixed(4),
            a.lift.toFixed(3),
            a.angle.toFixed(2),
          ].join(' '),
        );
        assert.ok(
          a.flat.length > 10 && drift < 0.025 && a.lift > (running ? 0.22 : 0.064) && a.angle < 4,
        );
      }
    }
  }
});

for (const [role, moves] of Object.entries({ hero: heroActions, boss: eclipseAttacks })) {
  test(
    role + ' uses the original finger chains, planted support and a safe arc for every skill',
    async (t) => {
      if (role === 'hero')
        assert.deepEqual(
          Object.keys(moves),
          combinations.map((m) => m.clip),
        );
      const degrees = 180 / Math.PI;
      let samples = 0,
        minHead = Infinity,
        minGround = Infinity,
        minFree = Infinity,
        maxBend = 0,
        maxRoll = 0,
        minLift = Infinity;
      for (const suffix of ['', '-game']) {
        const root = (await io.read('art/' + role + '/' + role + suffix + '.glb')).getRoot();
        const nodes = new Map(root.listNodes().map((n) => [n.getName(), n]));
        const n = (key) => nodes.get(key);
        const pt = (key, x = 0, y = 0, z = 0) =>
          new Vector3(x, y, z).applyMatrix4(new Matrix4().fromArray(n(key).getWorldMatrix()));
        const prop = role === 'hero' ? 'Insignia' : 'Regalia';
        const end = n(prop).getMesh().listPrimitives()[0].getAttribute('POSITION').getMax([])[1];
        const bones = new Set(root.listSkins()[0].listJoints());
        for (const side of sides)
          for (const digit of digits) {
            let parent = n(side + 'Hand');
            for (let j = 1; j <= 3; j++) {
              const joint = n(side + digit + j);
              assert.ok(bones.has(joint) && joint.getParentNode() === parent, side + digit + j);
              parent = joint;
            }
          }
        const neutral = new Quaternion();
        const sole = bootSoles(n);
        // The giant subtly tightens all 15 phalanges on impact. Compare
        // their local rotations with the closed bind pose in both rigs.
        const fingers = digits.flatMap((digit) =>
          [1, 2, 3].map((j) => {
            const joint = n('Right' + digit + j);
            return [joint, new Quaternion().fromArray(joint.getRotation()).normalize()];
          }),
        );
        const views =
          role === 'hero'
            ? [16 / 9, 390 / 844].map((aspect) => {
                const camera = new PerspectiveCamera();
                projectCamera(camera, { ...shots[18] }, aspect);
                return camera;
              })
            : [];
        for (const name of Object.keys(moves)) {
          const context = role + suffix + ' ' + name;
          const clip = root.listAnimations().find((c) => c.getName() === name);
          assert.ok(clip, context);
          assert.ok(
            !clip
              .listChannels()
              .some((c) => c.getTargetNode() === n(prop) || c.getTargetNode() === n('RightGrip')),
            context + ' moves the attachment',
          );
          const chain = role === 'hero' && ['Rake', 'Return', 'Zenith'].includes(name);
          let aligned = false,
            high = 0,
            count = 0,
            prev;
          for (const time of poses(clip)) {
            count++;
            const spot = context + ' at ' + time.toFixed(4);
            for (const [joint, bind] of fingers) {
              const angle =
                bind.angleTo(new Quaternion().fromArray(joint.getRotation()).normalize()) * degrees;
              assert.ok(angle < 1, spot + ' opens ' + joint.getName() + ' by ' + angle);
            }
            let ground = Infinity;
            for (const side of sides) {
              const height = sole[side](new Matrix4().fromArray(n(side + 'Foot').getWorldMatrix()));
              high = Math.max(high, height);
              ground = Math.min(ground, height);
              const cuff = n(side + 'Twist3');
              const hand = new Quaternion().fromArray(n(side + 'Hand').getRotation()).normalize();
              maxBend = Math.max(maxBend, neutral.angleTo(hand) * degrees);
              // The unladen left hand in the original Eclipse rig is
              // directly parented to the forearm. Limit its total turn.
              if (role === 'boss' && side === 'Left' && !cuff) {
                assert.equal(n('LeftHand').getParentNode(), n('LeftForeArm'));
                assert.ok(hand.angleTo(neutral) * degrees < 30, spot + ' left wrist');
                continue;
              }
              const axis = vec(cuff.getTranslation()).normalize();
              assert.ok(
                Math.abs(axis.dot(vec(hand.toArray()))) < 1e-5,
                spot + ' ' + side + ' wrist twist',
              );
              maxRoll = Math.max(
                maxRoll,
                neutral.angleTo(new Quaternion().fromArray(cuff.getRotation()).normalize()) * degrees,
              );
            }
            assert.ok(Math.abs(ground) < 0.023, spot + ' support sole ' + ground);
            const head = pt('Head', 0, 0.1, 0.04),
              free = pt('LeftHand'),
              tip = pt(prop, 0, end);
            const line = new Line3(pt(prop), tip);
            if (chain && Math.abs(time - CONTACT) < 0.003) {
              assert.ok(
                Math.abs(tip.x) < 0.1 && tip.y > 0.8 && tip.y < 1.4 && tip.z > 1.4,
                spot + ' visual contact disagrees with strike time ' + tip.toArray(),
              );
              aligned = true;
            }
            for (const camera of views) {
              const screen = tip
                .clone()
                .add(new Vector3(0, 0.013, 0))
                .project(camera);
              assert.ok(
                Math.abs(screen.x) < 0.97 && Math.abs(screen.y) < 0.92,
                spot + ' clipped in skill gallery',
              );
            }
            const clearance = (p) => p.distanceTo(line.closestPointToPoint(p, true, new Vector3()));
            minGround = Math.min(minGround, tip.y);
            minHead = Math.min(minHead, clearance(head));
            minFree = Math.min(minFree, clearance(free));
            const q = new Quaternion().fromArray(n(prop).getWorldRotation()).normalize();
            if (prev) assert.ok(prev.angleTo(q) * degrees < 8, spot + ' sudden rotation');
            prev = q;
          }
          assert.equal(count, 241, context);
          if (chain) assert.ok(aligned, context + ' has no contact sample');
          assert.ok(high > 0.05, context + ' foot lift ' + high);
          minLift = Math.min(high, minLift);
          samples += count;
        }
      }
      const stats = { samples, minHead, minFree, minGround, maxBend, maxRoll, minLift };
      t.diagnostic(JSON.stringify(stats));
      assert.ok(minHead > 0.3 && minFree > 0.18 && minGround > 0.01, JSON.stringify(stats));
      assert.ok(maxBend < 35 && maxRoll < 70, JSON.stringify(stats));
    },
  );
}

for (const file of ['boss', 'boss-game']) {
  const root = (await io.read('art/boss/' + file + '.glb')).getRoot();
  const find = (name) => root.listNodes().find((n) => n.getName() === name);
  const body = find('Vesper'),
    prop = find('Regalia');
  test(file + ' retains both Tripo hands, including normals, UVs and triangle winding', (t) => {
    checkSurface(body.getMesh().listPrimitives()[0]);
    assert.equal(root.listSkins().length, 1);
    assert.equal(find('Gauntlet'), undefined);
    assert.equal(prop.getParentNode(), find('RightGrip'));
    assert.equal(find('RightGrip').getParentNode(), find('RightHand'));
    t.diagnostic(
      original.vertices.length + ' vertices and ' + original.faces.length + ' source triangles',
    );
  });

  test(
    file + ' distributes forearm roll and keeps the thumb up through the entrance and five attacks',
    (t) => {
      const elbow = find('RightForeArm'),
        hand = find('RightHand');
      const helpers = [1, 2, 3].map((i) => find('RightTwist' + i));
      for (const bone of helpers) assert.ok(bone.getParentNode() === elbow);
      assert.ok(hand.getParentNode() === helpers[2]);
      const axis = vec(helpers[2].getTranslation()).normalize();
      const neutral = new Quaternion(),
        degree = Math.PI / 180;
      const rotation = (bone) => new Quaternion().fromArray(bone.getRotation()).normalize();
      const vectorPart = (q) => new Vector3(q.x, q.y, q.z);
      const height = (name) => find('Right' + name).getWorldTranslation()[1];
      let count = 0,
        maxBend = 0,
        maxRoll = 0,
        minThumb = Infinity;
      for (const clip of root.listAnimations()) {
        const name = clip.getName();
        let previous;
        for (const time of poses(clip)) {
          const at = name + ' ' + time.toFixed(3) + 's';
          const twist = rotation(helpers[2]),
            bend = rotation(hand);
          const world = new Quaternion().fromArray(hand.getWorldRotation()).normalize();
          assert.ok(Math.abs(axis.dot(vectorPart(bend))) < 1e-5, 'Wrist axial twist at ' + at);
          assert.ok(vectorPart(twist).cross(axis).length() < 1e-5, 'Off-axis roll at ' + at);
          for (let i = 0; i < 2; i++) {
            const expected = neutral.clone().slerp(twist, (i + 1) / 3);
            assert.ok(expected.angleTo(rotation(helpers[i])) < 1e-5, 'Uneven forearm roll at ' + at);
          }
          const roll = neutral.angleTo(twist) / degree,
            swing = neutral.angleTo(bend) / degree;
          assert.ok(roll < 90 && swing < 40, 'Excessive forearm or wrist rotation at ' + at);
          if (previous) assert.ok(previous.angleTo(world) < 16 * degree, 'Sudden hand flip at ' + at);
          previous = world;
          maxRoll = Math.max(maxRoll, roll);
          maxBend = Math.max(maxBend, swing);
          count++;
          // During the overhead lift, world up is no longer the thumb-side reference.
          if (
            Object.hasOwn(eclipseAttacks, name) ||
            (name === 'Eclipse' && time >= 2.25 && time <= 6.04)
          ) {
            const delta = height('Thumb2') - height('Little2');
            minThumb = Math.min(minThumb, delta);
            assert.ok(delta > 0.01 && height('Thumb3') > height('Little3'), 'Thumb down at ' + at);
            if (name === 'Eclipse' && time >= impactTime - 0.04 && time <= impactTime + 0.2)
              assert.ok(height('ForeArm') - height('Hand') > 0.15, 'Elbow below wrist at ' + at);
          }
        }
      }
      t.diagnostic(JSON.stringify({ count, maxBend, maxRoll, minThumb }));
    },
  );

  test(file + ' animates all 30 finger joints, holds the prop and plants the left fingertips', (t) => {
    const { verts, bones, bind, used } = skinData(body);
    const digitsInSkin = [];
    for (const side of sides)
      for (const finger of digits) {
        let parent = find(side + 'Hand');
        for (let j = 1; j <= 3; j++) {
          const name = side + finger + j,
            bone = find(name);
          assert.ok(bones.includes(bone) && used.has(name), name + ' has no primary weights');
          assert.equal(bone.getParentNode(), parent);
          parent = bone;
          digitsInSkin.push(bone);
        }
      }
    const clips = root.listAnimations();
    assert.deepEqual(
      clips.map((c) => c.getName()),
      ['Vigil', 'Advance', 'Rake', 'Recoil', 'Eclipse', 'Rift', 'Summon', 'Halo', 'EclipseWave'],
    );
    const bvh = collider(prop),
      pt = new Vector3(),
      tmp = new Vector3(),
      hit = { point: new Vector3() };
    const matrices = bones.map(() => new Matrix4());
    const right = verts.filter((v) => v.side === 'Right'),
      left = verts.filter((v) => v.side === 'Left');
    function deform({ rest, indices, weights }) {
      pt.set(0, 0, 0);
      for (let j = 0; j < 4; j++)
        if (weights[j])
          pt.addScaledVector(tmp.copy(rest).applyMatrix4(matrices[indices[j]]), weights[j]);
      return pt;
    }
    let frames = 0,
      largestGap = 0,
      deepest = 0,
      floorError = 0;
    const planted = new Map();
    for (const clip of clips) {
      const channels = clip.listChannels(),
        times = channels[0].getSampler().getInput();
      for (const bone of digitsInSkin) {
        const c = channels.find((c) => c.getTargetNode() === bone && c.getTargetPath() === 'rotation');
        assert.ok(c, bone.getName() + ' missing from ' + clip.getName());
        const track = c.getSampler().getOutput();
        assert.equal(track.getCount(), times.getCount());
        const start = new Quaternion().fromArray(track.getElement(0, [])).normalize();
        let change = 0;
        for (let i = 1; i < track.getCount(); i++) {
          const q = new Quaternion().fromArray(track.getElement(i, []));
          assert.ok(Math.abs(q.length() - 1) < 1e-5);
          change = Math.max(change, start.angleTo(q.normalize()));
        }
        assert.ok(change > 1e-5, bone.getName() + ' is static');
      }
      for (let i = 0; i < times.getCount(); i++) {
        for (const c of channels) {
          const n = c.getTargetNode(),
            sample = c.getSampler().getOutput().getElement(i, []);
          if (c.getTargetPath() === 'translation') n.setTranslation(sample);
          else n.setRotation(sample);
        }
        const inv = new Matrix4().fromArray(prop.getWorldMatrix()).invert();
        bones.forEach((n, j) => {
          matrices[j].fromArray(n.getWorldMatrix()).multiply(bind[j]);
          if (n.getName().startsWith('Right')) matrices[j].premultiply(inv);
        });
        const nearest = {};
        for (const vert of right) {
          const p = deform(vert);
          if (p.x * p.x + p.z * p.z > 0.035 ** 2) continue;
          const { distance, point } = bvh.closestPointToPoint(p, hit);
          nearest[vert.digit] = Math.min(nearest[vert.digit] ?? Infinity, distance);
          if (point.x ** 2 + point.z ** 2 > p.x ** 2 + p.z ** 2) deepest = Math.max(deepest, distance);
        }
        for (const d of digits) largestGap = Math.max(largestGap, nearest[d] ?? Infinity);
        if (clip.getName() === 'Eclipse') {
          const time = times.getScalar(i),
            grounded = time <= 1.45 || time >= 7.85;
          const lows = {};
          for (const vert of left) {
            const p = deform(vert);
            if (!lows[vert.digit] || p.y < lows[vert.digit].y) lows[vert.digit] = p.clone();
          }
          for (const d of digits.slice(1)) {
            const tip = lows[d],
              // Expected contact plane. verify-paving.mjs also renders the
              // displaced floor under these markers in an actual browser.
              height = tip.y * roster.boss.scale + 0.013 + 0.023;
            assert.ok(height > -0.002, 'Floor penetration at ' + time);
            if (!grounded) continue;
            floorError = Math.max(floorError, Math.abs(height));
            if (!planted.has(d)) planted.set(d, tip);
            assert.ok(tip.distanceTo(planted.get(d)) < 0.0001, 'Sliding left ' + d);
            assert.ok(
              tip.distanceTo(vec(find('Left' + d + 'Tip').getWorldTranslation())) < 0.001,
              'Shadow marker ' + d,
            );
          }
        }
        frames++;
      }
    }
    t.diagnostic(JSON.stringify({ frames, largestGap, deepest, floorError }));
    assert.ok(largestGap < 0.001, 'Lost contact with the prop');
    assert.ok(deepest < 0.001, 'Finger surface too far inside the prop');
    assert.ok(floorError < 0.004, 'Floating fingertips');
  });
}

const archerSource = (await io.read('art/archer/soldier.glb'))
  .getRoot()
  .listMeshes()[0]
  .listPrimitives()[0];
const archerSurface = surface(archerSource, true, true);
test('Flow comparison retains the game timing and follows the captured recovery', async (t) => {
  const { tracks } = JSON.parse(await readFile('art/archer/comparison/native77.json', 'utf8'));
  const source = (await io.read('art/archer/comparison/Original.glb')).getRoot();
  const trial = (await io.read('art/archer/comparison/GEM-X.glb')).getRoot();
  const original = new Map();
  const changes = new Set();
  for (const root of [source, trial]) {
    for (const clip of root.listAnimations())
      for (const channel of clip.listChannels()) {
        const key = [clip.getName(), channel.getTargetNode().getName(), channel.getTargetPath()].join(
          '/',
        );
        const curve = channel.getSampler();
        const input = curve.getInput().getArray(),
          output = curve.getOutput().getArray();
        if (root === source) {
          original.set(key, { input, output });
          continue;
        }
        const before = original.get(key);
        assert.deepEqual(input, before.input, key);
        if (!output.every((v, i) => Math.abs(v - before.output[i]) < 1e-6)) changes.add(key);
        original.delete(key);
      }
  }
  assert.equal(original.size, 0);
  assert.deepEqual(
    changes,
    new Set(
      ['Chest', 'Head', 'LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm'].map(
        (n) => 'Rake/' + n + '/rotation',
      ),
    ),
  );
  // Measure correspondence to the take, using raw positions rather than the
  // retargeter's smoothed and constrained rotations. This measures similarity only.
  function evaluate(root) {
    const nodes = new Map(root.listNodes().map((n) => [n.getName(), n]));
    const position = (name) => vec(nodes.get(name).getWorldTranslation());
    let total = 0,
      count = 0;
    for (const time of poses(root.listAnimations().find((a) => a.getName() === 'Rake'))) {
      if (time < RELEASE || time > 1.3) continue;
      const frame = Math.round(sampleTime(time));
      const capture = (name) => {
        const [x, y, z] = tracks[name][frame];
        return new Vector3(z, y, -x);
      };
      for (const side of sides)
        for (const [a, b] of [
          ['Arm', 'ForeArm'],
          ['ForeArm', 'Hand'],
        ]) {
          const actual = position(side + b).sub(position(side + a));
          const raw = capture(side + b).sub(capture(side + a));
          total += (actual.angleTo(raw) * 180) / Math.PI;
          count++;
        }
    }
    return { count, degrees: total / count };
  }
  const A = evaluate(source),
    B = evaluate(trial);
  assert.equal(A.count, B.count);
  assert.ok(B.degrees < A.degrees);
  for (const file of ['archer', 'archer-game']) {
    const game = (await io.read('art/archer/' + file + '.glb')).getRoot();
    const shot = (root) =>
      root
        .listAnimations()
        .find((c) => c.getName() === 'Rake')
        .listChannels();
    for (const c of shot(trial)) {
      const actual = shot(game).find(
        (a) =>
          a.getTargetNode().getName() === c.getTargetNode().getName() &&
          a.getTargetPath() === c.getTargetPath(),
      );
      assert.deepEqual(
        actual.getSampler().getOutput().getArray(),
        c.getSampler().getOutput().getArray(),
      );
    }
  }
  t.diagnostic(JSON.stringify({ A, B }));
});
for (const file of ['archer', 'archer-game', 'comparison/GEM-X']) {
  const root = (await io.read('art/archer/' + file + '.glb')).getRoot();
  const nodes = new Map(root.listNodes().map((n) => [n.getName(), n]));
  const find = (name) => nodes.get(name);
  const body = find('Vesper'),
    prop = find('Regalia'),
    binding = find('Binding'),
    nock = find('Nock');
  const mesh = body.getMesh().listPrimitives()[0],
    skin = body.getSkin(),
    bones = skin.listJoints();
  const string = binding.getMesh().listPrimitives()[0];

  test(file + ' retains the archer hands and keeps both wrists free of axial twist', (t) => {
    const actual = surface(mesh, false, true);
    for (const k of ['vertices', 'faces']) {
      assert.equal(actual[k].length, archerSurface[k].length);
      assert.ok(
        actual[k].every((v, i) => v === archerSurface[k][i]),
        'Changed archer hand ' + k,
      );
    }
    const joints = field(mesh, 'JOINTS_0');
    const primary = new Set(
      Array.from({ length: joints.getCount() }, (_, i) => bones[joints.getElement(i, [])[0]]),
    );
    let count = 0,
      maxBend = 0,
      maxRoll = 0;
    const q = (n) => new Quaternion().fromArray(n.getRotation()).normalize();
    const id = new Quaternion(),
      deg = Math.PI / 180;
    for (const clip of root.listAnimations()) {
      const tracks = new Set(clip.listChannels().map((c) => c.getTargetNode()));
      for (const side of sides) {
        assert.ok(find(side + 'Hand').getParentNode() === find(side + 'Twist3'));
        for (const digit of digits) {
          let parent = find(side + 'Hand');
          for (let j = 1; j <= 3; j++) {
            const joint = find(side + digit + j);
            assert.ok(
              joint.getParentNode() === parent && primary.has(joint) && tracks.has(joint),
              side + digit + j,
            );
            parent = joint;
          }
        }
      }
      const previous = {};
      for (const time of poses(clip)) {
        count++;
        for (const side of sides) {
          const at = side + ' ' + clip.getName() + ' ' + time.toFixed(3);
          const hand = find(side + 'Hand'),
            last = find(side + 'Twist3');
          const axis = vec(last.getTranslation()).normalize();
          const bend = q(hand),
            roll = q(last);
          const world = new Quaternion().fromArray(hand.getWorldRotation()).normalize();
          assert.ok(Math.abs(axis.dot(new Vector3(bend.x, bend.y, bend.z))) < 1e-5, 'Wrist twist ' + at);
          assert.ok(
            new Vector3(roll.x, roll.y, roll.z).cross(axis).length() < 1e-5,
            'Off-axis forearm ' + at,
          );
          for (let j = 1; j < 3; j++) {
            const twist = find(side + 'Twist' + j);
            assert.ok(twist.getParentNode() === last.getParentNode());
            assert.ok(q(twist).angleTo(id.clone().slerp(roll, j / 3)) < 1e-5, 'Forearm roll ' + at);
          }
          maxBend = Math.max(maxBend, id.angleTo(bend) / deg);
          maxRoll = Math.max(maxRoll, id.angleTo(roll) / deg);
          assert.ok(maxRoll < 85 && maxBend < 40, 'Excessive arm rotation ' + at);
          if (previous[side]) assert.ok(world.angleTo(previous[side]) < 12 * deg, 'Sudden flip ' + at);
          previous[side] = world;
          if (clip.getName() === 'Rake' && time >= 0.35 && time < RELEASE + 0.1) {
            for (const j of [2, 3])
              assert.ok(
                find(side + 'Thumb' + j).getWorldTranslation()[1] >
                  find(side + 'Little' + j).getWorldTranslation()[1],
                'Inverted thumb ' + at,
              );
          }
        }
      }
    }
    t.diagnostic(
      JSON.stringify({
        count,
        maxRoll,
        maxBend,
        handVertices: actual.vertices.length,
        handFaces: actual.faces.length,
      }),
    );
  });

  test(file + ' holds the bow and releases the animated string with the right fingers', (t) => {
    const bow = collider(prop);
    const pos = field(mesh, 'POSITION'),
      idx = field(mesh, 'JOINTS_0'),
      wt = field(mesh, 'WEIGHTS_0');
    const vertices = [];
    for (let i = 0; i < pos.getCount(); i++) {
      const ids = idx.getElement(i, []),
        name = bones[ids[0]].getName().slice(0, -1);
      if (!/^(Right(Index|Middle)|Left(Thumb|Index|Middle|Ring|Little))$/.test(name)) continue;
      vertices.push({ name, ids, weights: wt.getElement(i, []), point: vec(pos.getElement(i, [])) });
    }
    const bind = bones.map((b, i) =>
      new Matrix4().fromArray(skin.getInverseBindMatrices().getElement(i, [])),
    );
    const matrices = bones.map(() => new Matrix4());
    const pt = new Vector3(),
      tmp = new Vector3(),
      hit = { point: new Vector3() };
    let gap = 0,
      inside = 0,
      drawGap = 0,
      held = 0;
    const clip = root.listAnimations().find((c) => c.getName() === 'Rake');
    for (const time of poses(clip)) {
      const w = binding.getWeights()[0];
      assert.ok(Math.abs(prop.getWeights()[0] - w) < 1e-5);
      if (time > 0.74 && time < RELEASE) assert.ok(w > 0.999);
      if (time > RELEASE + 0.07) assert.ok(Math.abs(w) < 0.06);
      // Read the actual animated tube from the exported GLB, in prop space.
      const center = (ring) => {
        const sum = new Vector3();
        for (let i = ring * 7; i < ring * 7 + 6; i++) {
          sum.add(vec(field(string, 'POSITION').getElement(i, [])));
          sum.addScaledVector(vec(field(string.listTargets()[0], 'POSITION').getElement(i, [])), w);
        }
        return sum.multiplyScalar(1 / 6);
      };
      const p = center(1),
        segments = [new Line3(p, center(0)), new Line3(p, center(2))];
      assert.ok(p.distanceTo(vec(nock.getTranslation())) < 1e-5, 'Detached arrow at ' + time);
      const inv = new Matrix4().fromArray(prop.getWorldMatrix()).invert();
      bones.forEach((b, i) =>
        matrices[i].fromArray(b.getWorldMatrix()).multiply(bind[i]).premultiply(inv),
      );
      const nearest = {};
      for (const { point, name, ids, weights } of vertices) {
        pt.set(0, 0, 0);
        for (let i = 0; i < 4; i++)
          if (weights[i]) pt.addScaledVector(tmp.copy(point).applyMatrix4(matrices[ids[i]]), weights[i]);
        if (name.startsWith('Left')) {
          if (Math.abs(pt.y) > 0.08) continue;
          const { distance, point: contact } = bow.closestPointToPoint(pt, hit);
          nearest[name] = Math.min(nearest[name] ?? Infinity, distance);
          if (contact.x ** 2 + contact.z ** 2 > pt.x ** 2 + pt.z ** 2)
            inside = Math.max(inside, distance);
        } else
          for (const line of segments)
            nearest[name] = Math.min(
              nearest[name] ?? Infinity,
              pt.distanceTo(line.closestPointToPoint(pt, true, tmp)),
            );
      }
      for (const digit of digits) gap = Math.max(gap, nearest['Left' + digit] ?? Infinity);
      if (time >= 0.37 && time <= RELEASE) {
        drawGap = Math.max(drawGap, nearest.RightIndex, nearest.RightMiddle);
        held++;
      }
      if (time > RELEASE + 0.07 && time < 1.1) assert.ok(nearest.RightIndex > 0.18, 'Stuck string');
    }
    t.diagnostic(JSON.stringify({ held, gap, inside, drawGap }));
    assert.ok(held > 75 && drawGap < 0.006, 'Drawing fingers detached');
    assert.ok(gap < 0.003 && inside < 0.004, 'Glove misses or intersects grip');
  });
}
