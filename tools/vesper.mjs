import { setupForearms, bindForearm, distributeRoll } from './legion-wrists.mjs';
import { forge, gripRegion, fitRelic } from './arsenal.mjs';
import { rigArcher, archerHand } from './archer.mjs';
import { retarget } from './retarget-archer.mjs';
import { inHand, rigHands } from './hands.mjs';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Euler,
  Matrix4,
  Quaternion,
  Ray,
  SphereGeometry,
  Vector3,
} from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { readFile, writeFile } from 'node:fs/promises';
import { motionClips } from './motion.mjs';
import { fittings } from './fittings.mjs';
import { equipment, armory, shapeProp, accents } from './equipment.mjs';
import { roster } from '../src/roster.js';
import { createCloth } from '../src/shroud.js';

const height = 1.96;
const step = (min, max, v) => {
  const t = Math.max(0, Math.min(1, (v - min) / (max - min)));
  return t * t * (3 - 2 * t);
};

// Work on the source atlas. A collapse keeps an existing UV and normal and
// must respect the UV seams. The far LOD indexes a subset of the close one.
function reduce(mesh, indices, budget, eyeHeight, protect, support) {
  const pos = mesh.getAttribute('POSITION');
  const normal = mesh.getAttribute('NORMAL'),
    uv = mesh.getAttribute('TEXCOORD_0');
  const attrs = new Float32Array(pos.getCount() * 5);
  const locks = new Uint8Array(pos.getCount());
  for (let i = 0; i < pos.getCount(); ++i) {
    attrs.set(normal.getElement(i, []), i * 5);
    attrs.set(uv.getElement(i, []), i * 5 + 3);
    const [front, y, side] = pos.getElement(i, []);
    if (protect?.(Math.abs(side), y)) locks[i] = 1;
    if (support?.has(i)) locks[i] = 1;
    if (
      eyeHeight &&
      y > eyeHeight - 0.048 &&
      y < eyeHeight + 0.014 &&
      front > 0.014 &&
      Math.abs(side) < 0.034
    )
      locks[i] = 1;
  }
  if (protect) {
    // Also protect one ring beyond the boundary. Otherwise an outside
    // vertex can collapse onto a fixed one, creating new wrist triangles.
    const fixed = locks.slice();
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i],
        b = indices[i + 1],
        c = indices[i + 2];
      if (fixed[a] || fixed[b] || fixed[c]) locks[a] = locks[b] = locks[c] = 1;
    }
  }
  return MeshoptSimplifier.simplifyWithAttributes(
    indices,
    pos.getArray(),
    3,
    attrs,
    5,
    [0.36, 0.36, 0.36, 1, 1],
    locks,
    budget * 3,
    0.025,
    ['RegularizeLight', 'Prune'],
  )[0];
}

function compact(mesh, indices) {
  const [map, count] = MeshoptEncoder.reorderMesh(indices, true, true);
  if (count >= 65535) throw Error('Unexpected Vesper vertex count');
  for (const attr of [
    ...mesh.listAttributes(),
    ...mesh.listTargets().flatMap((t) => t.listAttributes()),
  ]) {
    const old = attr.getArray(),
      size = attr.getElementSize();
    const packed = new old.constructor(count * size);
    for (let i = 0; i < map.length; ++i) {
      if (map[i] < count) packed.set(old.subarray(size * i, size * (i + 1)), size * map[i]);
    }
    attr.setArray(packed);
  }
  mesh.getIndices().setArray(Uint16Array.from(indices));
}

// Bake a short-range ambient visibility term in the bind pose. This gives the
// inside of the ribs, mail and visor depth even at subpixel size in combat.
function bakeSurface(mesh, access) {
  const geometry = new BufferGeometry();
  for (const [key, name] of [
    ['POSITION', 'position'],
    ['NORMAL', 'normal'],
    ['TEXCOORD_0', 'uv'],
  ]) {
    const attr = mesh.getAttribute(key);
    geometry.setAttribute(
      name,
      new BufferAttribute(attr.getArray(), attr.getElementSize(), attr.getNormalized()),
    );
  }
  geometry.setIndex(new BufferAttribute(mesh.getIndices().getArray(), 1));
  geometry.computeTangents();
  const { position, normal, tangent } = geometry.attributes;
  const bvh = new MeshBVH(geometry, { indirect: true });
  const colors = new Uint8Array(position.count * 4);
  const directions = Array.from({ length: 64 }, (_, i) => {
    const y = (i + 0.5) / 32 - 1,
      r = Math.sqrt(1 - y * y),
      phi = i * 2.39996323;
    return new Vector3(r * Math.cos(phi), y, r * Math.sin(phi));
  });
  const ray = new Ray(),
    n = new Vector3(),
    t = new Vector3();
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(normal, i).normalize();
    t.fromBufferAttribute(tangent, i);
    if (!(t.lengthSq() > 0.9)) {
      t.set(Math.abs(n.x) < 0.85 ? 1 : 0, Math.abs(n.x) < 0.85 ? 0 : 1, 0)
        .cross(n)
        .normalize();
      tangent.setXYZW(i, t.x, t.y, t.z, 1);
    }
    ray.origin.fromBufferAttribute(position, i).addScaledVector(n, 0.0025);
    let blocked = 0,
      total = 0;
    for (const d of directions) {
      const weight = n.dot(d);
      if (weight <= 0) continue;
      ray.direction.copy(d);
      const hit = bvh.raycastFirst(ray, DoubleSide, 0.0002, 0.23);
      total += weight;
      if (hit) blocked += weight * (1 - step(0.022, 0.23, hit.distance));
    }
    const occlusion = Math.round(255 * (1 - (0.89 * blocked) / total));
    colors.set([occlusion, occlusion, occlusion, 255], i * 4);
  }
  const tangents = Int8Array.from(tangent.array, (v) => Math.round(v * 127));
  mesh.setAttribute('TANGENT', access('VEC4', tangents).setNormalized(true));
  mesh.setAttribute('COLOR_0', access('VEC4', colors).setNormalized(true));
}

// The grip never opens. Bake its extra contact darkening once in prop
// space, using the posed Tripo vertices. Only the two AO buffers change.
function bakeGripOcclusion(body, gear) {
  const skin = body.getSkin(),
    inv = new Matrix4().fromArray(gear.getWorldMatrix()).invert();
  const transforms = skin.listJoints().map((bone, i) =>
    inv
      .clone()
      .multiply(new Matrix4().fromArray(bone.getWorldMatrix()))
      .multiply(new Matrix4().fromArray(skin.getInverseBindMatrices().getElement(i, []))),
  );
  const hand = body.getMesh().listPrimitives()[0],
    prop = gear.getMesh().listPrimitives()[0];
  const joint = hand.getAttribute('JOINTS_0'),
    weight = hand.getAttribute('WEIGHTS_0');
  const pos = hand.getAttribute('POSITION'),
    posed = new Float32Array(pos.getArray().length);
  const point = new Vector3(),
    rest = new Vector3(),
    tmp = new Vector3();
  for (let i = 0; i < pos.getCount(); i++) {
    rest.fromArray(pos.getArray(), i * 3);
    const indices = joint.getElement(i, []),
      weights = weight.getElement(i, []);
    point.set(0, 0, 0);
    for (let j = 0; j < 4; j++)
      if (weights[j])
        point.addScaledVector(tmp.copy(rest).applyMatrix4(transforms[indices[j]]), weights[j]);
    point.toArray(posed, i * 3);
  }
  function darken(mesh, vertices, other, otherVertices, falloff, strength) {
    const surface = new BufferGeometry()
      .setAttribute('position', new BufferAttribute(otherVertices, 3))
      .setIndex(new BufferAttribute(other.getIndices().getArray(), 1));
    const bvh = new MeshBVH(surface, { indirect: true });
    const colors = mesh.getAttribute('COLOR_0').getArray();
    for (let i = 0; i < vertices.length; i += 3) {
      point.fromArray(vertices, i);
      if (point.lengthSq() > 0.14 ** 2) continue;
      const { distance } = bvh.closestPointToPoint(point);
      const ao = Math.round(colors[(i / 3) * 4] * (1 - strength * (1 - step(0, falloff, distance))));
      colors.fill(ao, (i / 3) * 4, (i / 3) * 4 + 3);
    }
    surface.dispose();
  }
  const handle = prop.getAttribute('POSITION').getArray();
  darken(hand, posed, prop, handle, 0.021, 0.37);
  if (prop.getAttribute('COLOR_0').getType() === 'VEC4') darken(prop, handle, hand, posed, 0.034, 0.57);
}

// Rest pivots in units of character height. +Y up and +Z forward.
function dress(doc, mesh, role, part, propModel) {
  const fit = fittings[role];
  const joint = (x, sign) => [x[0] * sign, x[1], x[2]];
  const root = doc.getRoot(),
    buffer = root.listBuffers()[0],
    scene = root.listScenes()[0];
  const access = (type, data) => doc.createAccessor().setType(type).setArray(data).setBuffer(buffer);
  const pos = mesh.getAttribute('POSITION'),
    normal = mesh.getAttribute('NORMAL');
  const joints = new Uint8Array(pos.getCount() * 4);
  const weights = new Uint8Array(pos.getCount() * 4);
  const bones = [],
    inv = [];
  const skin = doc.createSkin('Vesper');
  function pivot(name, parent, x, y, z) {
    const origin = [x * height, y * height, z * height];
    const bone = doc.createNode(name);
    bone.setTranslation(origin.map((v, i) => v - (parent?.origin[i] ?? 0)));
    (parent?.bone ?? scene).addChild(bone);
    skin.addJoint(bone);
    inv.push(...new Matrix4().makeTranslation(...origin.map((v) => -v)).elements);
    const joint = { bone, origin, id: bones.length };
    bones.push(joint);
    return joint;
  }
  const hips = pivot('Hips', null, 0, role === 'hero' ? 0.551 : 0.52, -0.01);
  const spine = pivot('Spine', hips, 0, 0.597, -0.028);
  const chest = pivot('Chest', spine, 0, 0.695, -0.036);
  const head = pivot('Head', chest, 0, fit.neck, -0.024);
  const mantle = role === 'knight' ? pivot('Mantle', hips, 0, 0.533, -0.074) : null;
  const hem = mantle ? pivot('Hem', mantle, 0, 0.354, -0.088) : null;
  const limbs = [-1, 1].map((sign) => {
    const prefix = sign < 0 ? 'Right' : 'Left';
    const arm = pivot(prefix + 'Arm', chest, ...joint(fit.arm, sign));
    const elbow = pivot(prefix + 'ForeArm', arm, ...joint(fit.elbow, sign));
    const hand = pivot(prefix + 'Hand', elbow, ...joint(fit.hand, sign));
    const thigh = pivot(prefix + 'UpLeg', hips, 0.071 * sign, role === 'hero' ? 0.532 : 0.498, -0.018);
    const knee = pivot(
      prefix + 'Leg',
      thigh,
      0.093 * sign,
      role === 'hero' ? 0.331 : role === 'boss' ? 0.323 : 0.292,
      -0.009 + 0.02 * sign,
    );
    const foot = pivot(prefix + 'Foot', knee, 0.109 * sign, 0.079, -0.028 + 0.044 * sign);
    return { arm, elbow, hand, thigh, knee, foot, sign };
  });
  const bindHands = role === 'boss' ? rigHands(mesh, limbs, pivot, fit) : null;
  const archerHands = role === 'archer' ? rigArcher(mesh, limbs, pivot) : null;
  const grip = fitRelic(doc, role, propModel, limbs[0], pivot),
    region = gripRegion(role);
  const leftGrip =
    role === 'vesper' || role === 'hero' ? fitRelic(doc, role, propModel, limbs[1], pivot) : null;
  const melee = !!grip;
  if (melee) setupForearms(limbs, pivot);
  if (melee || role === 'boss') for (const limb of limbs) limb.sole = [];
  skin.setSkeleton(hips.bone).setInverseBindMatrices(access('MAT4', new Float32Array(inv)));
  root
    .listNodes()
    .find((n) => n.getMesh())
    .setSkin(skin)
    .setName('Vesper');
  root.listMaterials()[0].setName('Mail and bone');
  for (let i = 0; i < pos.getCount(); i++) {
    const [z, y, side] = pos.getElement(i, []);
    const [nz, ny, ns] = normal.getElement(i, []);
    const x = -side,
      width = Math.abs(x);
    const { arm, elbow, hand, thigh, knee, foot, sign } = limbs[Number(x > 0)];
    // Level the raised heels and stagger the stance while keeping soles flat.
    const sole = (1 - step(0.04, 0.125, y)) * Math.max(0, fit.sole[0] - fit.sole[1] * z);
    // The back panel is separated from both boots by a gap in the scan.
    // Fade into the belt where the two surfaces meet.
    const back = 0.076 - 0.021 * step(0.26, 0.41, y) + 0.013 * step(0.42, 0.49, y);
    const cape = mantle ? step(back - 0.007, back + 0.006, -z) * step(0.61, 0.462, y) : 0;
    const gripping = region?.(width, y) && (x < 0 ? grip : leftGrip);
    const isHand = gripping || (bindHands && inHand(width, y)) || (archerHands && archerHand(width, y));
    const stagger = isHand ? 0 : sign * 0.044 * (1 - step(0.085, 0.48, y)) * (1 - cape);
    pos.setElement(i, [x * height, (y - sole) * height, (z + stagger) * height]);
    if ((melee || role === 'boss') && y < 0.062) {
      const leg = limbs[Number(x > 0)];
      leg.sole.push([pos.getElement(i, [])[1], (z + stagger) * height - leg.foot.origin[2]]);
    }
    normal.setElement(i, [-ns, ny, nz]);
    const inf = [];
    const mix = (a, b, f, amount = 1) => {
      if (f < 1) inf.push([a.id, (1 - f) * amount]);
      if (f > 0) inf.push([b.id, f * amount]);
    };
    const seam =
      fit.seam[0] + (fit.seam[1] - fit.seam[0]) * step(fit.hand[1] - 0.01, fit.elbow[1] + 0.024, y);
    const spread = 0.011 + 0.023 * step(0.65, 0.75, y);
    const armShare = isHand
      ? 1
      : (1 - cape) *
        step(0.34, 0.39, y) *
        step(seam - spread, seam + spread, width) *
        step(fit.arm[1] + 0.073, fit.arm[1] - 0.003, y);
    if (armShare > 0) {
      if (gripping && y < fit.hand[1] - 0.02) gripping(inf, x, y, z);
      else if (melee && y < fit.elbow[1] - 0.008)
        bindForearm(limbs[Number(x > 0)], y, fit, mix, armShare);
      else if (archerHands && y < 0.596) archerHands(inf, i, limbs[Number(x > 0)], x, y, z, armShare);
      else if (bindHands && y < fit.elbow[1] - 0.027)
        bindHands(inf, i, limbs[Number(x > 0)], x, y, z, armShare);
      else if (y < (fit.hand[1] + fit.elbow[1]) / 2)
        mix(hand, elbow, step(-0.02, 0.015, y - fit.hand[1]), armShare);
      else mix(elbow, arm, step(-0.027, 0.017, y - fit.elbow[1]), armShare);
    }
    if (cape > 0) mix(mantle, hem, step(0.405, 0.303, y), cape);
    const w = 1 - armShare - cape;
    if (w > 0) {
      if (y > 0.797) mix(chest, head, step(-0.029, 0.018, y - fit.neck) * step(0.1, 0.067, width), w);
      else if (y > 0.64) mix(spine, chest, step(0.635, 0.735, y), w);
      else if (y > 0.5) mix(hips, spine, step(0.575, 0.655, y), w);
      else if (y > 0.17) {
        const share =
          step(0.491, 0.37, y) *
          step(
            0.001,
            0.06,
            width + 0.066 * step(role === 'boss' ? 0.26 : 0.36, role === 'boss' ? 0.21 : 0.295, y),
          );
        if (share < 1) inf.push([hips.id, (1 - share) * w]);
        if (share > 0)
          mix(
            knee,
            thigh,
            role === 'hero'
              ? step(0.301, 0.365, y)
              : role === 'boss'
                ? step(0.287, 0.361, y)
                : step(0.26, 0.343, y),
            w * share,
          );
      } else mix(foot, knee, step(0.059, 0.112, y), w);
    }
    inf.sort((a, b) => b[1] - a[1]);
    if (inf.length > 4) {
      inf.length = 4;
      const sum = inf.reduce((s, v) => s + v[1], 0);
      for (const influence of inf) influence[1] /= sum;
    }
    let remaining = 255;
    for (let j = inf.length - 1; j >= 0; j--) {
      weights[i * 4 + j] = j === 0 ? remaining : Math.round(inf[j][1] * 255);
      if (weights[i * 4 + j]) joints[i * 4 + j] = inf[j][0];
      remaining -= weights[i * 4 + j];
    }
  }
  mesh.setAttribute('JOINTS_0', access('VEC4', joints));
  mesh.setAttribute('WEIGHTS_0', access('VEC4', weights).setNormalized(true));
  bakeSurface(mesh, access);

  // One seamless sentry loop. Feet and hips stay planted, the head scans
  // independently of the shoulders, and the forearms lag the chest.
  const anim = doc.createAnimation('Vigil'),
    samples = 192;
  const times = access(
    'SCALAR',
    Float32Array.from({ length: samples + 1 }, (_, i) => (8 * i) / samples),
  );
  function rotate({ bone }, pose) {
    const data = [];
    for (let i = 0; i <= samples; i++) {
      const euler = new Euler(...pose((Math.PI * 2 * i) / samples), 'YXZ');
      data.push(...new Quaternion().setFromEuler(euler).toArray());
    }
    const sampler = doc
      .createAnimationSampler()
      .setInput(times)
      .setOutput(access('VEC4', new Float32Array(data)));
    anim
      .addSampler(sampler)
      .addChannel(
        doc.createAnimationChannel().setSampler(sampler).setTargetNode(bone).setTargetPath('rotation'),
      );
  }
  const { sin, cos } = Math;
  if (mantle) {
    rotate(mantle, (t) => [0.053 + 0.037 * sin(t * 3), 0.013 * sin(t * 2), 0.026 * cos(t * 2)]);
    rotate(hem, (t) => [
      0.065 + 0.085 * sin(t * 3 - 0.7),
      0.072 * cos(t * 2),
      0.051 * cos(t * 2 - 0.53),
    ]);
  }
  rotate(spine, (t) => [0.064 + 0.014 * sin(2 * t), -0.13 + 0.018 * sin(t), 0.026 + 0.009 * cos(t)]);
  rotate(chest, (t) => [
    0.048 + 0.016 * sin(2 * t - 0.43),
    0.032 + 0.032 * sin(t - 0.18),
    -0.018 + 0.011 * sin(t),
  ]);
  rotate(head, (t) => [
    -0.183 + 0.029 * cos(2 * t - 0.5),
    0.15 + 0.151 * Math.tanh(2.4 * sin(t + 0.6)),
    0.022 + 0.039 * sin(t + 0.9),
  ]);
  for (const { arm, elbow, hand, sign: s } of limbs) {
    const carrying = role === 'boss' && s < 0;
    const spread = carrying
      ? -0.09
      : role === 'king'
        ? 0.029
        : role === 'archer' && s > 0
          ? -0.117
          : 0.14;
    rotate(arm, (t) => [
      s < 0 ? 0.035 + 0.025 * sin(2 * t) : -0.193 + 0.027 * cos(2 * t),
      s * 0.019,
      -s * (spread + 0.023 * sin(2 * t + s)),
    ]);
    const rest = s > 0 ? -0.64 : role === 'boss' ? -0.16 : -0.36;
    rotate(elbow, (t) => [rest + 0.032 * cos(2 * t + s), -s * 0.26, -s * 0.07]);
    if (!carrying) rotate(hand, (t) => [0.083 + 0.022 * sin(2 * t), s * 0.17, s * 0.063]);
  }
  const mount = propModel
    ? new Quaternion().fromArray(
        root
          .listNodes()
          .find((n) => n.getName() === 'Insignia')
          .getRotation(),
      )
    : null;
  motionClips(doc, access, { hips, spine, chest, head, limbs, role, mantle, hem, mount });
  equipment(doc, access, role, limbs, part);
  if (melee) distributeRoll(doc, access, limbs, role === 'hero');
  if (role === 'hero') {
    const node = (name) => root.listNodes().find((n) => n.getName() === name);
    bakeGripOcclusion(node('Vesper'), node('Insignia'));
    return;
  }
  if (role === 'boss') {
    const node = (name) => root.listNodes().find((n) => n.getName() === name);
    bakeGripOcclusion(node('Vesper'), node('Regalia'));
    const cloth = createCloth();
    const weave = doc
      .createMaterial('Midnight')
      .setDoubleSided(true)
      .setMetallicFactor(0)
      .setRoughnessFactor(0.92)
      .setBaseColorFactor([0.016, 0.036, 0.102, 1]);
    const drape = doc
      .createMesh('Shroud')
      .addPrimitive(
        doc
          .createPrimitive()
          .setMaterial(weave)
          .setAttribute('POSITION', access('VEC3', cloth.attributes.position.array))
          .setAttribute('NORMAL', access('VEC3', cloth.attributes.normal.array))
          .setAttribute('TEXCOORD_0', access('VEC2', cloth.attributes.uv.array))
          .setIndices(access('SCALAR', cloth.index.array)),
      );
    chest.bone.addChild(doc.createNode('Shroud').setMesh(drape));
  }
  // Mesh eyes belong to the skull joint, so their position and occlusion
  // stay correct without screen-space tracking, also outside the game.
  const sphere = new SphereGeometry(1, 16, 12);
  const spirit = doc
    .createMaterial('Soul')
    .setBaseColorFactor([0.03, 0.63, 1, 1])
    .setMetallicFactor(0)
    .setRoughnessFactor(0.32)
    .setEmissiveFactor(roster[role].eyes.map((x) => Math.min(x, 1)));
  const iris = doc
    .createMesh('Soul')
    .addPrimitive(
      doc
        .createPrimitive()
        .setMaterial(spirit)
        .setAttribute('POSITION', access('VEC3', sphere.attributes.position.array))
        .setAttribute('NORMAL', access('VEC3', sphere.attributes.normal.array))
        .setIndices(access('SCALAR', sphere.index.array)),
    );
  for (const s of [-1, 1])
    head.bone.addChild(
      doc
        .createNode(s < 0 ? 'EyeR' : 'EyeL')
        .setMesh(iris)
        .setScale(role === 'boss' ? [0.022, 0.004, 0.004] : [0.0069, 0.0057, 0.0066])
        .setRotation(
          new Quaternion().setFromEuler(new Euler(0, 0, role === 'boss' ? 0.41 * s : 0)).toArray(),
        )
        .setTranslation([
          s * fit.eye[0] * height,
          (fit.eye[1] - fit.neck) * height,
          (fit.eye[2] + 0.024) * height,
        ]),
    );
}

// Lock the sole's lower envelope in the combat LOD. These are the points
// about which the close model rolls, including the heel and toe extremes.
function bootContacts(mesh, fit) {
  const pos = mesh.getAttribute('POSITION'),
    result = new Set();
  const soles = [[], []];
  for (let i = 0; i < pos.getCount(); i++) {
    const [z, y, side] = pos.getElement(i, []);
    if (y > 0.062) continue;
    const level = y - (1 - step(0.04, 0.125, y)) * Math.max(0, fit.sole[0] - fit.sole[1] * z);
    soles[Number(side < 0)].push({ i, z, level });
  }
  for (const points of soles)
    for (let pitch = -20; pitch <= 35; pitch++) {
      const slope = Math.tan((Math.PI * pitch) / 180);
      let best = Infinity,
        vertex;
      for (const { i, z, level } of points)
        if (level - z * slope < best) {
          best = level - z * slope;
          vertex = i;
        }
      result.add(vertex);
    }
  return result;
}
export async function makeVesper(role) {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const path = 'art/' + role + '/';
  const doc = await io.read(path + 'soldier.glb');
  const mesh = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  const original = mesh.getIndices().getArray();
  const fit = fittings[role];
  if (original.length !== fit.faces * 3) throw Error('Uncalibrated ' + role + ' model');
  const keepHands = role === 'boss' ? inHand : role === 'archer' ? archerHand : gripRegion(role);
  const hero = role === 'hero';
  const close = reduce(
    mesh,
    original,
    hero ? 82000 : role === 'boss' ? 68000 : role === 'king' ? 54000 : 44000,
    fit.eye[1],
    hero ? (x, y) => y > 0.86 || keepHands(x, y) : keepHands,
  );
  compact(mesh, close);
  const far = reduce(
    mesh,
    close,
    hero ? 26800 : role === 'boss' ? 28500 : role === 'king' ? 22400 : 16000,
    false,
    keepHands,
    gripRegion(role) || role === 'boss' || role === 'vesper' ? bootContacts(mesh, fit) : null,
  );
  if (mesh.getAttribute('POSITION').getCount() > 65535) throw Error('LOD index overflow: ' + role);
  const lod = Uint16Array.from(far);
  let part, gearLod;
  const asset = armory[role];
  if (asset) {
    const dir = 'art/' + asset + '/';
    const prop = await io.read(dir + 'source.glb');
    const node = prop
      .getRoot()
      .listNodes()
      .find((n) => n.getMesh());
    node.setName('Regalia');
    part = node.getMesh().listPrimitives()[0];
    const src = part.getIndices().getArray();
    const high = reduce(part, src, role === 'boss' ? 18700 : asset === 'shield' ? 16200 : 12700, false);
    compact(part, high);
    // The two LODs share the exact contact surface within the grasp.
    const keepContact =
      role === 'boss'
        ? (_, y) => Math.abs(y - 0.17) < 0.06
        : role === 'archer'
          ? (_, y) => Math.abs(y - 0.5) < 0.066
          : null;
    const low = reduce(
      part,
      high,
      role === 'boss' ? 5600 : asset === 'shield' ? 4900 : 3700,
      false,
      keepContact,
    );
    gearLod = new Uint8Array(Uint16Array.from(low).buffer);
    shapeProp(part, role);
    bakeSurface(part, (type, arr) =>
      prop.createAccessor().setBuffer(prop.getRoot().listBuffers()[0]).setArray(arr).setType(type),
    );
    if (role !== 'boss') accents(prop, node, role);
    await io.write(dir + asset + '.glb', prop);
    console.log(
      asset + ' triangles: source / close / arena',
      src.length / 3,
      high.length / 3,
      low.length / 3,
    );
  }
  dress(doc, mesh, role, part, await forge(role));
  if (role === 'archer') {
    // Keep A for comparisons. Retarget exactly once, before writing either game LOD.
    await io.write(path + 'comparison/Original.glb', doc);
    retarget(doc.getRoot(), JSON.parse(await readFile(path + 'comparison/native77.json', 'utf8')));
  }
  const glb = await io.writeBinary(doc);
  await writeFile(path + role + '.glb', glb);
  compact(mesh, far);
  if (gearLod) {
    const gear = doc
      .getRoot()
      .listNodes()
      .find((n) => n.getName() === 'Regalia')
      .getMesh()
      .listPrimitives()[0];
    compact(gear, Uint32Array.from(new Uint16Array(gearLod.buffer)));
  }
  await io.write(path + role + '-game.glb', doc);
  console.log(
    role + ' body triangles: source / close / arena',
    original.length / 3,
    close.length / 3,
    far.length / 3,
  );
  return { glb, gearLod, lod: new Uint8Array(lod.buffer) };
}
