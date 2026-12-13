import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { CameraRig, projectCamera, shots } from '../src/camera.js';
import { combatShot, orbitView } from '../src/combat-camera.js';
import { Battle, drills } from '../src/battle.js';
import { accent } from '../src/impact.js';

function frameDuel(g, aspect, dt) {
  const [x, y, z, u, v, w, fov] = combatShot(g, dt, aspect);
  const camera = new PerspectiveCamera(fov, aspect, 0.15, 96);
  camera.position.set(x, y, z);
  camera.lookAt(u, v, w);
  camera.updateMatrixWorld();
  const project = (a, h) => new Vector3(a.x, h, a.z).project(camera);
  return {
    camera,
    foot: project(g.hero, 0),
    crown: project(g.boss, 5.64),
    boot: project(g.boss, 0),
  };
}

test('Sparring preserves the reference shot and the duel shares its angle and lens', () => {
  const g = new Battle();
  g.spar();
  const aspect = 2201 / 1779;
  const [x, y, z, u, v, w, fov] = combatShot(g, 0, aspect);
  near(x, u);
  near(u, g.hero.x * 0.54 + g.enemies[0].x * 0.46);
  near(w, g.hero.z * 0.54 + g.enemies[0].z * 0.46);
  near(v, 1.03);
  near(y - v, 6.65 * Math.sin(0.326));
  near(z - w, 6.65 * Math.cos(0.326));
  near(fov, 40);
  const tilt = g.view.pitch;
  g.practice();
  near(g.view.pitch, tilt);
  near(combatShot(g, 0, aspect)[6], fov);
});

test('The default duel keeps both fighters inside the frame and clear of the hotbar', () => {
  const g = new Battle();
  for (const aspect of [16 / 9, 2201 / 1779, 390 / 844]) {
    for (const d of [1.38, 2.2, 3.26, 5.9, 9.5]) {
      g.practice();
      g.hero.z = g.boss.z + d;
      const { camera, foot, crown, boot } = frameDuel(g, aspect, 0);
      near(camera.getWorldDirection(new Vector3()).y, -Math.sin(0.326));
      assert.ok(foot.x < boot.x);
      assert.ok(crown.y < 0.76 && foot.y > -0.68);
      for (const point of [foot, crown, boot])
        assert.ok(Math.abs(point.x) < 0.94 && Math.abs(point.y) < 0.94 && point.z < 1);
      if (d <= 3.26) assert.ok(crown.y - boot.y > (aspect < 0.8 ? 0.54 : 0.99));
    }
  }
});

test('Rolling through the boss never swivels, tilts or pumps the lens', () => {
  for (const aspect of [16 / 9, 390 / 844]) {
    const g = new Battle();
    g.practice();
    g.hero.z = g.boss.z + 1.65;
    const shot = combatShot(g, 1 / 60, aspect);
    const { yaw, radius } = g.view;
    g.boss.yaw += Math.PI;
    assert.deepEqual(combatShot(g, 1 / 60, aspect), shot);
    g.input('dash');
    for (let i = 0; i < 98; i++) {
      g.advance(1 / 60, i < 22 ? { x: 1, z: -1 } : {});
      const { camera, foot, crown, boot } = frameDuel(g, aspect, 1 / 60);
      near(g.view.yaw, yaw);
      near(camera.position.y, shot[1]);
      near(camera.fov, shot[6]);
      near(g.view.radius, radius);
      for (const point of [foot, crown, boot])
        assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && point.z < 1);
    }
    assert.ok(g.hero.z < g.boss.z);
  }
});

test('Dragging is direct, bounded and stops on release in all combat modes', () => {
  const g = new Battle();
  for (const mode of ['start', 'practice', 'spar']) {
    g[mode]();
    g.skip();
    const before = combatShot(g, 0, 1.6);
    const { yaw, pitch, radius } = g.view;
    orbitView(g.view, 320, 130, 1600, 1000);
    const after = combatShot(g, 0, 1.6);
    assert.ok(g.view.yaw < yaw && g.view.pitch > pitch);
    assert.notDeepEqual(after, before);
    near(g.view.radius, radius);
    assert.deepEqual(combatShot(g, 1, 1.6), after);
    orbitView(g.view, 10000, -10000, 1600, 1000);
    assert.ok(Math.abs(g.view.yaw) <= Math.PI && g.view.pitch > 0);
    orbitView(g.view, 0, 10000, 1600, 1000);
    assert.ok(g.view.pitch < Math.PI / 2);
  }
});

test('All nine warnings, practice changes and hits preserve the chosen orientation and FOV', () => {
  const g = new Battle();
  g.practice();
  orbitView(g.view, -153, 97, 1280, 720);
  g.view.zoom = 1.17;
  const { yaw, pitch, zoom } = g.view;
  for (let i = 0; i < drills.length; i++) {
    g.practice(i);
    const shot = combatShot(g, 0, 1.2);
    g.boss.pattern = drills[i].name;
    g.boss.attack = 0.45;
    assert.deepEqual(combatShot(g, 1, 1.2), shot);
    assert.deepEqual([g.view.yaw, g.view.pitch, g.view.zoom], [yaw, pitch, zoom]);
    const { camera } = frameDuel(g, 1.2, 0);
    const before = camera.quaternion.clone();
    g.hit(g.boss, 19, 2);
    accent(camera, g);
    assert.ok(camera.quaternion.equals(before));
    near(camera.fov, shot[6]);
  }
});

const near = (value, expected, tolerance = 0.0001) =>
  assert.ok(Math.abs(value - expected) <= tolerance, `${value} ≉ ${expected}`);
function travel(hz, codes) {
  const rig = new CameraRig();
  for (const code of codes) rig.key(code, true);
  for (let i = 0; i < hz; i++) rig.update(1 / hz);
  for (const code of codes) rig.key(code, false);
  for (let i = 0; i < hz / 2; i++) rig.update(1 / hz);
  return Math.hypot(rig.pose.x, rig.pose.z);
}
test('Continuous, normalized WASD input has the same speed across refresh rates', () => {
  const baseline = travel(60, ['KeyW']);
  assert.ok(baseline > 4.7 && baseline < 5);
  for (const hz of [30, 60, 90, 120, 144]) {
    near(travel(hz, ['KeyD']), baseline);
    near(travel(hz, ['KeyW', 'KeyD']), baseline);
  }
});

test('Key release brakes quickly and losing focus cancels held input', () => {
  const rig = new CameraRig();
  rig.key('KeyW', true);
  rig.update(0.45);
  rig.key('KeyW', false);
  rig.update(0.12);
  assert.ok(rig.velocity.forward < 0.16);
  rig.key('KeyA', true);
  rig.update(0.3);
  rig.clear();
  const pos = { ...rig.pose };
  rig.update(2);
  assert.deepEqual(rig.pose, pos);
});

test('A 360° orbit from home preserves lens, scale and height', () => {
  const camera = new PerspectiveCamera();
  const center = new Vector3();
  for (let degree = 0; degree < 360; degree++) {
    const pose = { ...shots[0], yaw: (degree * Math.PI) / 180 };
    projectCamera(camera, pose, 16 / 9);
    near(camera.fov, 27.91162);
    near(camera.position.distanceTo(center), 21.5);
    near(camera.position.y, 8.23367);
  }
});

test('All shots take the short route and can be interrupted without residual movement', () => {
  const rig = new CameraRig();
  for (const index of [3, 1, 4, 2, 0]) {
    const initialYaw = rig.pose.yaw;
    rig.choose(index);
    assert.ok(Math.abs(rig.transition.to.yaw - initialYaw) <= Math.PI);
    rig.update(0.005);
    assert.ok(Math.abs(initialYaw - rig.pose.yaw) < 0.0001);
    rig.update(1.3);
    assert.equal(rig.transition, null);
    near(rig.pose.yaw, shots[index].yaw);
    near(rig.pose.radius, shots[index].radius);
  }
  rig.choose(4);
  rig.update(0.32);
  rig.orbit(46, 10, 1920, 1080);
  const pos = { ...rig.pose };
  rig.update(1);
  assert.deepEqual(rig.pose, pos);
  rig.choose(0);
  rig.update(0.3);
  rig.key('KeyD', true);
  assert.equal(rig.transition, null);
});

test('Dolly and pan never change the selected lens, including in portrait mode', () => {
  const camera = new PerspectiveCamera();
  for (const aspect of [16 / 9, 390 / 844, 21 / 9]) {
    for (let i = 0; i < shots.length; i++) {
      const rig = new CameraRig();
      rig.choose(i);
      rig.update(2);
      projectCamera(camera, rig.pose, aspect);
      const fov = camera.fov;
      rig.pan(2, 1);
      rig.dolly(-0.13);
      rig.update(0.55);
      projectCamera(camera, rig.pose, aspect);
      near(camera.fov, fov);
      assert.ok(camera.position.y >= 0.44);
      assert.ok(camera.matrixWorld.elements.every(Number.isFinite));
    }
  }
});
