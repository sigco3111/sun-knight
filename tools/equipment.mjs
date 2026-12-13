import { animateBow, GRIP, stringPoints } from './archer.mjs';
import { animateHands } from './hands.mjs';
import * as T from 'three';
import { CONTACT } from '../src/encounter.js';

const { PI, sin } = Math;
export const armory = { guard: 'shield', archer: 'bow', boss: 'greatsword' };

// Keep Tripo's source and atlas intact. Work on a reduced copy with its
// origin at the attachment, not at the bottom of the object.
export function shapeProp(primitive, role) {
  const heavy = role === 'guard';
  const pos = primitive.getAttribute('POSITION'),
    nrm = primitive.getAttribute('NORMAL');
  const dent = (y, a, w) => Math.max(0, 1 - Math.abs(y - a) / w);
  for (let i = 0; i < pos.getCount(); i++) {
    const [z, y, side] = pos.getElement(i, []),
      [nz, ny, ns] = nrm.getElement(i, []);
    if (role === 'boss') {
      pos.setElement(i, [-side * 1.38, (y - 0.17) * 1.7, z * 1.4]);
      nrm.setElement(i, [-ns, ny, nz]);
    } else if (heavy) {
      const chip =
        side > 0
          ? 0.036 * dent(y, 0.812, 0.042) + 0.016 * dent(y, 0.759, 0.024) + 0.031 * dent(y, 0.316, 0.026)
          : 0.03 * dent(y, 0.58, 0.023) + 0.017 * dent(y, 0.611, 0.024) + 0.024 * dent(y, 0.895, 0.038);
      const edge = T.MathUtils.smoothstep(Math.abs(side), 0.155, 0.243);
      const distress = edge * (chip + 0.0035 * sin(y * 111 + side * 51));
      pos.setElement(i, [
        -Math.sign(side) * (Math.abs(side) - distress) * 1.37,
        (y - 0.551) * 1.37,
        (z + distress * 0.5) * 1.37 + 0.158,
      ]);
      nrm.setElement(i, [-ns, ny, nz]);
    } else {
      // Match the original glove's closed pose. Preserve the existing UVs
      // and the carved silhouette outside the wrapped centre.
      const a = -z * 1.41,
        b = (-side - 0.063) * 1.41,
        h = (y - 0.5) * 1.41;
      const inner = 1 - T.MathUtils.smoothstep(Math.abs(h), 0.084, 0.128);
      const scale = T.MathUtils.lerp(1, 0.02195 / Math.max(0.001, Math.hypot(a, b)), inner);
      pos.setElement(i, [a * scale, h, b * scale]);
      nrm.setElement(i, [-nz, ny, -ns]);
    }
  }
  const material = primitive.getMaterial();
  if (role === 'boss') {
    material.setName('Fallen sun');
    return;
  }
  material
    .setName('Oxidized ' + armory[role])
    .setBaseColorFactor([0.46, 0.5, 0.53, 1])
    .setMetallicFactor(0.49);
}
// Copy just the primitive and its material into the skeleton's document.
// Texture objects are shared for packed channel maps.
export function mountProp(doc, access, part) {
  const mesh = doc.createMesh('Relic').addPrimitive(doc.createPrimitive());
  const out = mesh.listPrimitives()[0];
  const copy = (a) => access(a.getType(), a.getArray()).setNormalized(a.getNormalized());
  for (const attr of part.listSemantics()) out.setAttribute(attr, copy(part.getAttribute(attr)));
  out.setIndices(copy(part.getIndices()));
  const material = part.getMaterial();
  const dest = doc
    .createMaterial(material.getName())
    .setBaseColorFactor(material.getBaseColorFactor())
    .setMetallicFactor(material.getMetallicFactor())
    .setRoughnessFactor(material.getRoughnessFactor());
  const textures = new Map();
  for (const key of ['BaseColor', 'Normal', 'MetallicRoughness', 'Occlusion']) {
    const texture = material['get' + key + 'Texture']();
    if (!texture) continue;
    if (!textures.has(texture))
      textures.set(
        texture,
        doc.createTexture().setImage(texture.getImage()).setMimeType(texture.getMimeType()),
      );
    dest['set' + key + 'Texture'](textures.get(texture));
  }
  out.setMaterial(dest);
  return mesh;
}

export function accents(doc, parent, role) {
  const heavy = role === 'guard';
  const points = heavy
    ? [
        [0, -0.148, 0.161],
        [0, -0.116, 0.057],
        [0, -0.066, 0.026],
        [0, 0.066, 0.026],
        [0, 0.116, 0.057],
        [0, 0.148, 0.161],
      ]
    : stringPoints;
  const path = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)));
  const geometry = new T.TubeGeometry(path, heavy ? 14 : 2, heavy ? 0.022 : 0.00245, 6, false);
  const access = (type, data) =>
    doc.createAccessor().setBuffer(doc.getRoot().listBuffers()[0]).setArray(data).setType(type);
  const mat = doc
    .createMaterial('Fittings')
    .setBaseColorFactor(heavy ? [0.041, 0.025, 0.018, 1] : [0.18, 0.24, 0.19, 1])
    .setRoughnessFactor(0.88);
  const mesh = doc
    .createMesh('Binding')
    .addPrimitive(
      doc
        .createPrimitive()
        .setMaterial(mat)
        .setAttribute('POSITION', access('VEC3', geometry.attributes.position.array))
        .setAttribute('NORMAL', access('VEC3', geometry.attributes.normal.array))
        .setIndices(access('SCALAR', geometry.index.array)),
    );
  parent.addChild(doc.createNode('Binding').setMesh(mesh));
}

export function equipment(doc, access, role, limbs, part) {
  if (!part) return;
  const heavy = role === 'guard';
  const boss = role === 'boss';
  const hand = limbs[boss ? 0 : 1].hand.bone;
  const node = doc
    .createNode('Regalia')
    .setTranslation(boss ? [0, 0, 0] : heavy ? [0.034, -0.118, 0.055] : GRIP.toArray())
    .setMesh(mountProp(doc, access, part));
  if (boss) return animateHands(doc, access, limbs, node);
  hand.addChild(node);
  accents(doc, node, role);
  if (role === 'archer') return animateBow(doc, access, node, limbs);
  const chain = [];
  for (let n = hand; n; n = n.getParentNode()) chain.unshift(n);
  for (const clip of doc.getRoot().listAnimations()) {
    const channels = clip.listChannels();
    const rotations = chain
      .map((n) =>
        channels
          .find((c) => c.getTargetNode() === n && c.getTargetPath() === 'rotation')
          ?.getSampler()
          .getOutput(),
      )
      .filter(Boolean);
    const times = channels[0].getSampler().getInput();
    const values = [];
    for (let i = 0; i < times.getCount(); i++) {
      const t = times.getScalar(i),
        world = new T.Quaternion();
      for (const track of rotations)
        world.multiply(new T.Quaternion().fromArray(track.getElement(i, [])));
      const attack = clip.getName() === 'Rake' ? Math.exp(-(((t - CONTACT) * 5) ** 2)) : 0;
      const carry = clip.getName() === 'Rake' ? Math.exp(-(((t - CONTACT - 0.135) * 6) ** 2)) : 0;
      const walk = clip.getName() === 'Advance' ? sin(t * 2 * PI) : 0;
      const target = new T.Quaternion().setFromEuler(
        new T.Euler(
          -0.11 + 0.05 * walk + 0.16 * carry,
          0.33 - 0.29 * attack + 0.18 * carry,
          -0.055 + 0.03 * walk - 0.11 * attack + 0.22 * carry,
          'YXZ',
        ),
      );
      const q = world.invert().multiply(target);
      if (i > 0 && q.dot(new T.Quaternion().fromArray(values, values.length - 4)) < 0)
        q.set(-q.x, -q.y, -q.z, -q.w);
      values.push(...q.toArray());
    }
    const sampler = doc
      .createAnimationSampler()
      .setInput(times)
      .setOutput(access('VEC4', new Float32Array(values)));
    clip
      .addSampler(sampler)
      .addChannel(
        doc.createAnimationChannel().setSampler(sampler).setTargetNode(node).setTargetPath('rotation'),
      );
  }
}
