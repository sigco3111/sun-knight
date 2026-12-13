import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { roles, formation } from '../src/roster.js';
import { armory } from './equipment.mjs';
import { Encounter, COUNT, STRIDE } from '../src/encounter.js';
import { RELEASE, FLIGHT } from '../src/archery.js';

test('Identical attack order and movement at 30, 60 and 144 Hz', () => {
  function run(hz) {
    const h = new Encounter();
    for (let i = 0; i < hz * 18; i++) {
      if (i === hz * 6) h.move(3, -1);
      h.advance(1 / hz);
    }
    assert.equal(h.agents.length, COUNT);
    assert.deepEqual(
      h.events.slice(0, 5).map((e) => e.type),
      ['hit', 'hit', 'hit', 'hit', 'nova'],
    );
    assert.ok(h.round >= 2);
    return [h.agents, h.events];
  }
  const baseline = run(60);
  assert.deepEqual(run(30), baseline);
  assert.deepEqual(run(144), baseline);
});

test('Manual pulses have a cooldown, keep boots separated and allow a new pursuit', () => {
  const h = new Encounter();
  h.advance(3);
  h.pulse();
  h.pulse();
  assert.equal(h.round, 1);
  h.advance(0.62);
  assert.equal(h.events.filter((e) => e.type === 'recoil').length, 12);
  h.move(-10, 2);
  assert.ok(Math.hypot(h.goal.x, h.goal.z) <= 3.551);
  for (let i = 0; i < 900; i++) {
    if (i === 180) h.move(3, -1.5);
    h.advance(1 / 60);
    for (const a of h.agents)
      for (const b of h.agents) if (b.i > a.i) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.88);
  }
  assert.ok(h.round >= 2);
});

test('A ranged attack travels before impact and a pulse clears it', () => {
  const h = new Encounter();
  assert.deepEqual(
    h.agents.map((a) => a.role),
    formation,
  );
  for (let i = 0; i < 1200 && !h.bolts.length; i++) h.advance(1 / 120);
  const bolt = h.bolts[0];
  assert.ok(bolt);
  assert.equal(h.agents[bolt.source].role, 'archer');
  assert.ok(h.agents[bolt.source].strike >= RELEASE && h.agents[bolt.source].strike < RELEASE + 1 / 120);
  assert.equal(bolt.duration, FLIGHT);
  assert.ok(Math.hypot(h.agents[bolt.source].x, h.agents[bolt.source].z) > 3);
  h.advance(0.2);
  assert.equal(h.hits, 0);
  h.advance(0.2);
  assert.equal(h.events[0].role, 'archer');
  for (let i = 0; i < 1200 && !h.bolts.length; i++) h.advance(1 / 120);
  assert.ok(h.bolts.length);
  h.pulse();
  assert.equal(h.bolts.length, 0);
});

test('All ten GLBs contain all clips with seamless forward gait and stable foot contact', async () => {
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  for (const role of roles)
    for (const file of [role, role + '-game']) {
      const doc = await io.read('art/' + role + '/' + file + '.glb');
      const root = doc.getRoot();
      assert.deepEqual(
        root.listAnimations().map((a) => a.getName()),
        ['Vigil', 'Advance', 'Rake', 'Recoil'],
      );
      const nodes = root.listNodes();
      const prop = nodes.find((n) => n.getName() === 'Regalia');
      assert.equal(
        root.listSkins()[0].listJoints().length,
        role === 'vesper' || role === 'archer' ? 52 : role === 'knight' ? 39 : 37,
      );
      if (role === 'vesper') {
        assert.ok(!nodes.some((n) => n.getName() === 'Insignia'));
        for (const side of ['Left', 'Right'])
          for (const finger of ['Thumb', 'Index', 'Middle', 'Ring', 'Little'])
            assert.ok(
              root
                .listAnimations()
                .find((a) => a.getName() === 'Rake')
                .listChannels()
                .some((c) => c.getTargetNode().getName() === side + finger + '3'),
            );
      } else if (role !== 'archer') {
        const relic = nodes.find((n) => n.getName() === 'Insignia');
        assert.equal(relic.getParentNode().getName(), 'RightHand');
        assert.ok(relic.getMesh().listPrimitives()[0].getAttribute('COLOR_0'));
        for (const name of ['Thumb', 'Index', 'Middle', 'Ring', 'Little'])
          assert.equal(
            nodes
              .find((n) => n.getName() === 'Right' + name + '3')
              .getParentNode()
              .getName(),
            'Right' + name + '2',
          );
      }
      assert.equal(!!prop, !!armory[role]);
      if (prop) {
        assert.equal(prop.getParentNode().getName(), 'LeftHand');
        const part = prop.getMesh().listPrimitives()[0];
        assert.deepEqual(part.getMaterial().getBaseColorTexture().getSize(), [2048, 2048]);
        assert.ok(part.getIndices().getCount() / 3 <= (file.endsWith('game') ? 5000 : 17000));
        for (const clip of root.listAnimations())
          assert.ok(clip.listChannels().some((c) => c.getTargetNode() === prop));
      }
      const foot = root.listNodes().find((n) => n.getName() === 'LeftFoot');
      const tracks = root.listAnimations()[1].listChannels();
      const times = tracks[0].getSampler().getInput();
      let start;
      for (let i = 0; i < times.getCount(); i++) {
        for (const ch of tracks) {
          const node = ch.getTargetNode();
          const v = ch.getSampler().getOutput().getElement(i, []);
          if (ch.getTargetPath() === 'translation') node.setTranslation(v);
          else node.setRotation(v);
        }
        const [x, y, z] = foot.getWorldTranslation();
        if (!i) start = [x, y, z];
        const phase = times.getScalar(i);
        if (phase <= 0.5625 || phase === 1) {
          assert.ok(Math.hypot(x - start[0], y - start[1], z + STRIDE * (phase % 1) - start[2]) < 0.001);
        }
      }
    }
});
