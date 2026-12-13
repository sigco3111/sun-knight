import { previewHero } from './hero-preview.js';
import { combinations, bossClips, sampleEnemy, rhythms } from './rhythm.js';
import { overlay, runWeight, displace } from './footwork.js';
import { makeSunKnight } from './sun-knight.js';
import { fightFX } from './battle-fx.js';
import { eclipse, cycle } from './eclipse.js';
import { bossEffects } from './boss-effects.js';
import { roster, models as allModels, formation } from './roster.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Encounter, SWING_TIME, RECOIL_TIME } from './encounter.js';
import { RELEASE } from './archery.js';
import { archerEffects } from './archer-fx.js';
import { createRelic } from './relic.js';
import { createTrails } from './trails.js';
import vertexShader from './glsl/vesper.vert';
import fragment from './glsl/vesper.frag';
import light from './glsl/light.glsl';

const binary = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
const { smoothstep } = T.MathUtils;
// On interruption, the reaction reaches the upper body immediately. The
// lower body gets enough time to put the moving boot back down before
// blending into the common reaction. Sample the same baked IK curves.
function recoveryLegs(avatar, clip) {
  const tracks = [];
  for (const track of clip.tracks) {
    const [name, property] = track.name.split('.');
    if (!/^(Hips|(Left|Right)(UpLeg|Leg|Foot))$/.test(name)) continue;
    const node = avatar.getObjectByName(name);
    tracks.push({
      local: node[property],
      sample: track.createInterpolant(),
      temp: node[property].clone(),
    });
  }
  return (swing, hit) => {
    const retract = swing < 0.36;
    const end = retract ? 0 : SWING_TIME;
    const duration = T.MathUtils.clamp(Math.abs(swing - end) * 0.74, 0.26, 0.68);
    const u = hit / duration;
    if (u >= 1) return;
    const phase = T.MathUtils.lerp(swing, end, u * u * (2 - u));
    const blend = 1 - smoothstep(u, 0.7, 1);
    for (const { local, sample, temp } of tracks) {
      temp.fromArray(sample.evaluate(phase));
      if (local.isQuaternion) local.slerp(temp, blend);
      else local.lerp(temp, blend);
    }
  };
}
function setPose(unit, t, state) {
  const { mixer, actions } = unit;
  const hero = unit.role === 'hero';
  const hit = state.recoil;
  const name = hero
    ? combinations[state.combo].clip
    : unit.role === 'boss' && state.pattern
      ? bossClips[state.pattern]
      : 'Rake';
  const slot = unit.slots.get(name);
  let swing = state.strike;
  // Blend out of the sampled draw, even when a pulse cancels the shot
  // between frames. Gameplay and effects still see the cancellation now.
  const gesture = unit.shot ?? (unit.recover && unit);
  if (gesture) {
    if (hit >= 0 && swing < 0) {
      if (hit < 0.14) swing = gesture.lastDraw;
    } else {
      gesture.lastDraw = swing;
      if (swing >= 0) unit.lastMove = slot;
    }
  }
  if (hero && state.linked && swing >= 0 && swing < 0.39) {
    // Cut out the return to rest between chained attacks. Blend directly
    // into the next loaded pose while the previous foot is still landing.
    swing += 0.211 * (1 - smoothstep(swing, 0, 0.39));
  }
  const weight = (time, duration) =>
    smoothstep(time, 0, 0.065) * (1 - smoothstep(time, duration - 0.13, duration));
  const recoil = gesture && swing >= 0 && hit >= 0 ? smoothstep(hit, 0, 0.14) : weight(hit, RECOIL_TIME);
  const strike = weight(swing, SWING_TIME) * (1 - recoil);
  const walk = state.walk * (1 - strike - recoil);
  const jog = hero ? walk * runWeight(state.pace) : 0;
  const weights = [1 - recoil - strike - walk, walk - jog, strike, recoil];
  const times = [(t + state.i * 1.63 + 8) % 8, state.phase, Math.max(0, swing), Math.max(0, hit)];
  if (hero) {
    const run = unit.slots.get('Run');
    weights[run] = jog;
    times[run] = state.phase;
  }
  for (let i = 0; i < actions.length; i++) {
    const source = i === slot ? 2 : i;
    actions[i].time = times[source] ?? 0;
    actions[i].setEffectiveWeight(i === 2 && slot !== 2 ? 0 : (weights[source] ?? 0));
  }
  mixer.update(0);
  if (unit.recover && hit >= 0 && unit.lastDraw > 0.09 && unit.lastDraw < SWING_TIME - 0.13)
    (unit.altRecovery?.[unit.lastMove] ?? unit.recover)(unit.lastDraw, hit);
}

export async function createSoldier(r, scene, uniforms, canvas) {
  const source = document.querySelector('#soldier');
  const sources = JSON.parse(source.textContent);
  source.remove();
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const models = {};
  await Promise.all(
    [...allModels, 'hero'].map(async (role) => {
      const { glb, lod, gearLod } = sources[role];
      delete sources[role];
      const model = await loader.parseAsync(binary(glb), '');
      function prepare(name, indices) {
        const { geometry: full, material } = model.scene.getObjectByName(name);
        // Geometry objects have independent indices but share all attributes.
        const reduced = new T.BufferGeometry();
        for (const [key, attr] of Object.entries(full.attributes)) reduced.setAttribute(key, attr);
        reduced.morphAttributes = full.morphAttributes;
        reduced.morphTargetsRelative = full.morphTargetsRelative;
        reduced.setIndex(new T.BufferAttribute(new Uint16Array(binary(indices)), 1));
        const { map, normalMap, metalnessMap } = material;
        for (const tex of [map, normalMap, metalnessMap])
          tex.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy());
        return { full, reduced, map, normalMap, metalnessMap };
      }
      models[role] = {
        model,
        ...prepare('Vesper', lod),
        prop: gearLod ? prepare('Regalia', gearLod) : null,
      };
    }),
  );
  const lamp = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 46);
  lamp.position.set(-2.65 * 5, 3.39 * 5 + 0.93, 1.84 * 5);
  lamp.lookAt(0, 0.93, 0);
  lamp.updateMatrixWorld();
  lamp.layers.set(5);
  const size = matchMedia('(max-width: 850px)').matches ? 1024 : 2048;
  const shadow = new T.WebGLRenderTarget(size, size, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    depthTexture: new T.DepthTexture(size, size, T.UnsignedIntType),
  });
  const mask = new T.MeshBasicMaterial({ color: 0x000000, side: T.DoubleSide });
  const white = new T.Color(1, 1, 1);
  uniforms.actorMask.value = shadow.texture;

  const root = new T.Group();
  const relic = createRelic(uniforms);
  const trails = createTrails();
  scene.add(root);
  root.add(relic.root, trails.mesh);
  const fx = fightFX(root, uniforms);
  const units = [...formation, 'boss', 'hero'].map((kind) => {
    const role = kind;
    const { model, full, reduced, map, normalMap, metalnessMap, prop } = models[role];
    const soul = new T.MeshBasicMaterial({ color: new T.Color(...(roster[role]?.eyes ?? [0, 0, 0])) });
    const avatar = clone(model.scene);
    const body = avatar.getObjectByName('Vesper');
    const mixer = new T.AnimationMixer(avatar);
    const clips = [
      'Vigil',
      'Advance',
      'Rake',
      'Recoil',
      ...(role === 'boss'
        ? ['Eclipse', ...Object.values(bossClips).slice(1)]
        : role === 'hero'
          ? [...combinations.slice(1).map((m) => m.clip), 'Run']
          : []),
    ];
    const slots = new Map(clips.map((name, index) => [name, index]));
    const actions = clips.map((name) =>
      mixer.clipAction(T.AnimationClip.findByName(model.animations, name)).setEffectiveWeight(0).play(),
    );
    body.layers.enable(5);
    body.material = new T.ShaderMaterial({
      name: 'Vesper',
      defines: { USE_TANGENT: 1, ...(role === 'boss' ? { ECLIPSE: 1 } : {}) },
      vertexColors: true,
      uniforms: {
        ...uniforms,
        albedo: { value: map },
        detail: { value: normalMap },
        orm: { value: metalnessMap },
        actorDepth: { value: shadow.depthTexture },
        eyeOrigin: {
          value: avatar.getObjectByName('EyeL')?.getWorldPosition(new T.Vector3()) ?? new T.Vector3(),
        },
        soulColor: { value: soul.color },
        flare: { value: 0 },
      },
      vertexShader,
      fragmentShader: light + fragment,
    });
    if (role !== 'hero') {
      avatar.getObjectByName('EyeL').material = soul;
      avatar.getObjectByName('EyeR').material = soul;
    }
    const relic = avatar.getObjectByName('Insignia');
    if (relic) {
      relic.layers.enable(5);
      relic.material = new T.ShaderMaterial({
        name: role + ' relic',
        defines: { INSIGNIA: 1 },
        vertexColors: true,
        uniforms: body.material.uniforms,
        vertexShader,
        fragmentShader: light + fragment,
      });
    }
    const gear = avatar.getObjectByName('Regalia');
    if (gear) {
      const binding = gear.getObjectByName('Binding');
      if (binding) {
        binding.layers.enable(5);
        binding.material = new T.MeshBasicMaterial({ color: binding.material.color });
      }
      gear.layers.enable(5);
      gear.material = new T.ShaderMaterial({
        name: role + ' regalia',
        defines: role === 'boss' ? { SUNBLADE: 1, USE_TANGENT: 1 } : { REGALIA: 1, USE_TANGENT: 1 },
        vertexColors: true,
        uniforms: {
          ...body.material.uniforms,
          charge: { value: 0 },
          albedo: { value: prop.map },
          detail: { value: prop.normalMap },
          orm: { value: prop.metalnessMap },
        },
        vertexShader,
        fragmentShader: light + fragment,
      });
    }
    let shot;
    if (role === 'archer') {
      // Cache release in model space, independent of the current display frame.
      actions.forEach((clip, j) => clip.setEffectiveWeight(j === 2 ? 1 : 0));
      actions[2].time = RELEASE;
      mixer.update(0);
      avatar.updateMatrixWorld(true);
      const releaseOrigin = gear.getObjectByName('Nock').getWorldPosition(new T.Vector3());
      const releaseDir = new T.Vector3(0, 0, 1).transformDirection(gear.matrixWorld);
      shot = { lastDraw: -1, fx: archerEffects(root, gear, body), releaseOrigin, releaseDir };
    }
    const boots = ['RightFoot', 'LeftFoot'].map((name) => avatar.getObjectByName(name));
    root.add(avatar);
    const unit = {
      role: kind,
      shot,
      weapon: relic,
      recover: relic || role === 'vesper' ? recoveryLegs(avatar, actions[2].getClip()) : null,
      lastDraw: -1,
      avatar,
      body,
      full,
      reduced,
      mixer,
      actions,
      slots,
      altRecovery:
        role === 'hero'
          ? actions.map((a, i) => (i >= 4 ? recoveryLegs(avatar, a.getClip()) : null))
          : null,
      boots,
      gear,
      prop,
      hand: avatar.getObjectByName('RightHand'),
    };
    if (kind === 'hero') makeSunKnight(unit);
    unit.layer = overlay(avatar, kind);
    return unit;
  });
  const center = new T.Vector3(0, 1, 0),
    cameraCenter = new T.Vector3();
  const point = new T.Vector3();
  const solo = { i: 0, walk: 0, phase: 0, recoil: -1, strike: -1, x: 0, z: 0, scale: 1, yaw: 0 };
  const find = (role) => units.find((u) => u.role === role);
  const boss = find('boss'),
    host = units.slice(0, -2);
  let showEffects = true;
  let preview = null,
    game = null,
    present = [];
  const retinue = [boss, ...units.filter((u) => u.role === 'vesper')];
  const stage = [
    [0, 0, 0],
    [-4.14, 0.78, 0.24],
    [4.15, 0.48, -0.24],
    [-3.5, -3.24, 0.34],
    [3.65, -3.32, -0.31],
  ];
  const effect = bossEffects(boss, root);
  const knee = boss.avatar.getObjectByName('LeftLeg'),
    palm = boss.avatar.getObjectByName('LeftHand');
  const tips = ['Index', 'Middle', 'Ring', 'Little'].map((name) =>
    boss.avatar.getObjectByName('Left' + name + 'Tip'),
  );
  let opening = false,
    giant = false,
    grip = false,
    left = false,
    clock = 0;
  const lineup = ['vesper', 'guard', 'king', 'knight', 'archer'].map(find);
  const podium = lineup.map(({ role }, i) => {
    const x = [-3.68, -2.12, 0, 2.03, 3.67][i];
    return { i, scale: roster[role].scale, x, z: 0.32 - 0.065 * x * x, yaw: -0.071 * x };
  });
  let active = [],
    gallery = false;
  let replay = -1;
  let alternating = false,
    nextHit = false;
  let crowd = null,
    previous = 0,
    marching = false;
  function setMode(mode, campaign = null) {
    game = campaign;
    preview = mode === 'hero' ? previewHero() : null;
    fx(null);
    present = [];
    replay = -1;
    alternating = nextHit = false;
    crowd = mode === 'horde' ? new Encounter() : null;
    gallery = mode === 'roster';
    left = mode === 'boss-left';
    grip = mode === 'boss-grip' || left;
    opening = mode === 'boss';
    giant = mode.startsWith('boss');
    clock = 0;
    active = game
      ? []
      : crowd
        ? host
        : opening
          ? retinue
          : gallery
            ? lineup
            : giant
              ? [boss]
              : [find(mode)];
    effect.clear();
    boss.actions[4].setEffectiveWeight(0);
    for (const u of units) {
      u.avatar.visible = false;
      u.lastDraw = -1;
      u.layer.clear();
      if (u.shot) {
        u.shot.fx.reset();
        u.shot.lastDraw = -1;
      }
    }
    stat('mode', mode);
    solo.walk = 0;
    solo.strike = solo.recoil = -1;
    marching = false;
    relic.clear();
    trails.clear();
    root.visible = true;
    const span = game ? 10.2 : crowd ? 12.4 : giant ? 8 : gallery ? 5.4 : 1.8;
    lamp.left = lamp.bottom = -span;
    lamp.top = lamp.right = span;
    lamp.updateProjectionMatrix();
    uniforms.actorVP.value.multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse);
    uniforms.actorScale.value = (span * 2) / size;
  }
  setMode('vesper');
  function command(key) {
    if (!root.visible) return;
    if (grip) return;
    if (preview) return preview.perform(key);
    if (opening) {
      if (key === 'KeyJ' || key === 'KeyX') {
        clock = 1.42;
        effect.clear();
      }
      return;
    }
    if (crowd) {
      if (key === 'KeyX') crowd.pulse();
    } else {
      if (key === 'KeyJ' && solo.strike < 0 && solo.recoil < 0) solo.strike = 0;
      if (key === 'KeyK') {
        solo.strike = -1;
        solo.recoil = 0;
      }
      if (key === 'KeyL') marching = !marching;
    }
  }
  const ray = new T.Raycaster();
  const plane = new T.Plane(new T.Vector3(0, 1, 0), -0.015);
  function tap(x, y, camera) {
    if (
      (opening || (!crowd && (['archer', 'vesper'].includes(active[0]?.role) || active[0]?.weapon))) &&
      root.visible
    ) {
      command('KeyJ');
      return;
    }
    if (!crowd || !root.visible) return;
    ray.setFromCamera({ x, y }, camera);
    if (ray.ray.distanceToPoint(point.set(crowd.sun.x, 1.1, crowd.sun.z)) < 0.55) crowd.pulse();
    else if (ray.ray.intersectPlane(plane, point)) crowd.move(point.x, point.z);
  }
  function stat(name, value) {
    const v = String(value);
    if (canvas.dataset[name] !== v) canvas.dataset[name] = v;
  }
  function update(t, camera) {
    const dt = Math.max(0, t - previous);
    previous = t;
    if (game) {
      const actors = [...game.enemies, game.hero];
      if (actors.length !== present.length || actors.some((a, i) => present[i] !== a)) {
        for (const u of active) {
          u.avatar.visible = false;
          u.lastDraw = -1;
          u.layer.clear();
          u.shot?.fx.reset();
        }
        trails.clear();
        effect.clear();
        present = actors;
        const available = units.slice();
        active = actors.map(
          (a) =>
            available.splice(
              available.findIndex((u) => u.role === a.role),
              1,
            )[0],
        );
      }
      stat('state', game.mode);
      stat(
        'action',
        game.hero.strike >= 0
          ? combinations[game.hero.combo].clip
          : game.hero.dash > 0
            ? 'Evade'
            : game.hero.recoil >= 0
              ? 'Recoil'
              : game.hero.walk > 0.25
                ? game.hero.pace > 2.54
                  ? 'Run'
                  : 'Advance'
                : 'Vigil',
      );
      stat('stage', game.stage + 1);
      stat('hp', game.hero.hp);
      stat('foes', game.enemies.map((a) => a.hp).join(','));
      stat(
        'motion',
        game.hero.dash > 0
          ? 'dodge'
          : game.hero.strike >= 0
            ? 'attack'
            : game.hero.walk > 0.5
              ? 'run'
              : 'idle',
      );
    }
    const count = root.visible ? active.length : 0;
    uniforms.actorVisible.value = count;
    stat('soldier', root.visible ? 'visible' : 'hidden');
    stat('count', count);
    uniforms.focus.value.set(0, 0);
    uniforms.relic.value.w = 0;
    uniforms.shock.value.z = 0;
    uniforms.wave.value.w = 0;
    uniforms.giantScale.value = 0;
    if (!count) return;
    relic.root.visible = !!crowd;
    if (game) {
      fx(game, camera);
      clock = game.boss?.cinema ?? 0;
      if (game.depth) uniforms.focus.value.set(game.depth, game.boss && !game.scene ? 0.47 : 0.88);
    } else if (preview) {
      stat('pose', preview.advance(dt));
      fx(showEffects ? preview.game : null);
    } else if (opening || grip) {
      clock = (clock + dt) % cycle;
      stat('pose', 'Eclipse');
    } else if (crowd) {
      crowd.advance(dt);
      relic.update(crowd);
      stat('round', crowd.round);
      stat('hits', crowd.hits);
      stat('goal', crowd.goal.x.toFixed(2) + ',' + crowd.goal.z.toFixed(2));
    } else {
      if (replay >= 0 && (replay -= dt) <= 0) {
        command(nextHit ? 'KeyK' : 'KeyJ');
        replay = alternating ? (nextHit ? 1.4 : 1.84) : 3.25;
        nextHit = alternating && !nextHit;
      }
      solo.phase = (solo.phase + dt) % 1;
      solo.walk += ((marching ? 1 : 0) - solo.walk) * (1 - Math.exp(-12 * dt));
      if (solo.strike >= 0 && (solo.strike += dt) >= SWING_TIME) solo.strike = -1;
      if (solo.recoil >= 0 && (solo.recoil += dt) >= RECOIL_TIME) solo.recoil = -1;
      stat(
        'pose',
        solo.recoil >= 0 ? 'Recoil' : solo.strike >= 0 ? 'Rake' : marching ? 'Advance' : 'Vigil',
      );
    }
    const viewHeight = 1.96 * camera.projectionMatrix.elements[5] * 0.5;
    trails.begin();
    for (let i = 0; i < count; i++) {
      const unit = active[i];
      const { avatar, body, boots, full, reduced } = unit;
      avatar.visible = true;
      let a = preview
        ? preview.game.hero
        : game
          ? present[i]
          : crowd
            ? crowd.agents[i]
            : gallery
              ? { ...solo, ...podium[i] }
              : solo;
      if (giant) {
        const [x, z, yaw] = stage[i];
        a = { ...solo, x, z, yaw, i, scale: i === 0 ? roster.boss.scale : 1 };
        if (i > 0 && clock > 2.86 && clock < 3.74) a.recoil = clock - 2.86;
      }
      const ending = game && unit === boss && game.mode === 'ending';
      const tossed = !!game && unit !== boss && a.impact?.kill;
      const fall = ending
        ? smoothstep(game.elapsed, 2.11, 3.6)
        : smoothstep(a.dead ?? -1, tossed ? 0.39 : 0.14, unit.role === 'hero' ? 1.35 : 0.83);
      const spawn = Math.max(0, a.spawn || 0);
      if (fall === 1 && unit.role !== 'hero') {
        avatar.visible = false;
        uniforms.feet.value[i].set(60, 60, 60, 60);
        if (unit === boss) effect.clear();
        if (unit.shot) unit.shot.fx.update(unit, a, game);
        continue;
      }
      avatar.rotation.set(
        unit.role === 'hero' || tossed ? 0 : -0.18 * fall,
        a.yaw,
        unit.role === 'hero' || tossed ? 0 : 0.22 * fall,
        'YXZ',
      );
      avatar.scale.setScalar(a.scale);
      const farFromCenter = smoothstep(Math.hypot(a.x, a.z), 0.85, 1.18);
      avatar.position.set(a.x, 0.013 - 0.016 * farFromCenter, a.z);
      if (game)
        avatar.position.y -=
          a.scale * (fall * (unit.role === 'hero' ? 0 : 2.12) + 2.13 * smoothstep(spawn, 0, 0.56));
      if (game && a.impact && !ending) displace(avatar, a, game.fxTime);
      const coverage = (viewHeight * a.scale) / camera.position.distanceTo(point.set(a.x, 1, a.z));
      const close = gallery || coverage > (body.geometry === full ? 0.35 : 0.41);
      body.geometry = close ? full : reduced;
      if (unit.gear) unit.gear.geometry = close ? unit.prop.full : unit.prop.reduced;
      body.material.uniforms.flare.value = a.recoil < 0 ? 0 : Math.exp(-a.recoil * 7.7);
      const cinematic = game && a.cinema != null;
      if (game) {
        body.material.uniforms.flare.value =
          (a.impact
            ? (game.reducedMotion ? 0.18 : 0.69) * Math.exp(-21 * (game.fxTime - a.impact.start))
            : (a.flash || 0) * 0.93) +
          fall * 0.75 +
          spawn * 0.74 +
          (a.boost > 0 ? 0.18 : 0) +
          (a.rest > 0 ? 0.15 : 0);
        if (unit === boss) unit.actions[4].setEffectiveWeight(0);
      }
      unit.layer?.reset();
      if (cinematic || ((opening || grip) && i === 0)) {
        unit.actions.forEach((clip, j) => clip.setEffectiveWeight(j === 4 ? 1 : 0));
        unit.actions[4].time = grip ? 0.65 + 0.63 * Math.sin(t * 1.53) : clock;
        unit.mixer.update(0);
      } else {
        // The gallery can replay the same retimed moves as combat.
        if (!game && !crowd && a.strike >= 0 && rhythms[unit.role]) {
          const u = sampleEnemy(unit.role, a.strike);
          a = { ...a, strike: u >= SWING_TIME ? -1 : u };
        }
        setPose(unit, crowd ? crowd.time : t, a);
      }
      if (preview) unit.layer.update(a, preview.game.time, 'fight');
      else if (game && !cinematic) unit.layer.update(a, game.time, game.mode, game.fxTime);
      else unit.layer.clear();
      avatar.updateMatrixWorld(true);
      if (unit.cloak) unit.cloak(a, t, dt, game?.boss, camera);
      if (unit === boss) {
        effect.update(t, opening || cinematic ? eclipse(clock) : null, a.strike, game ? a : null);
        if (game && game.phase === 2) unit.gear.material.uniforms.charge.value += 0.28;
        const p = uniforms.kneeling.value;
        point.setFromMatrixPosition(knee.matrixWorld);
        p.set(point.x, point.z, 0, 0);
        point.set(0, 0, 0);
        tips.forEach((tip, j) =>
          point.add(uniforms.fingertips.value[j].setFromMatrixPosition(tip.matrixWorld)),
        );
        point.multiplyScalar(0.25);
        p.z = point.x;
        p.w = point.z;
        uniforms.giantScale.value = grip
          ? 1
          : opening || cinematic
            ? Math.max(0.01, eclipse(clock).kneel)
            : 0.01;
      } else if (unit.shot) unit.shot.fx.update(unit, a, game || crowd);
      else if (!preview || showEffects)
        trails.sample(
          i,
          a.strike,
          (unit.weapon ?? unit.gear ?? unit.hand).matrixWorld,
          unit.role,
          game?.time ?? crowd?.time ?? t,
          a.combo,
          a.moveNumber,
        );
      const coords = uniforms.feet.value[i];
      for (let j = 0; j < 2; j++) {
        point.set(0, -0.132, 0.064).applyMatrix4(boots[j].matrixWorld);
        coords.setComponent(j * 2, point.x);
        coords.setComponent(j * 2 + 1, point.z);
        // Do not paint a planted-boot contact shadow under an airborne foot.
        uniforms.footContact.value[i].setComponent(
          j,
          unit.recover ? 1 - smoothstep(point.y / a.scale, 0.044, 0.17) : 1,
        );
      }
      if (i === 0) stat('triangles', body.geometry.index.count / 3);
    }
    trails.end();

    if (!game && !crowd && !gallery && !opening && !grip) {
      center.y = giant ? 2.85 : 1;
      cameraCenter.copy(center).applyMatrix4(camera.matrixWorldInverse);
      const framing =
        1 -
        smoothstep(
          Math.hypot(cameraCenter.x, Math.max(0, Math.abs(cameraCenter.y) - (giant ? 2.78 : 0.95))),
          0.37,
          1.6,
        );
      uniforms.focus.value.set(
        -cameraCenter.z,
        framing *
          smoothstep((viewHeight * (giant ? 2.85 : 1)) / camera.position.distanceTo(center), 0.44, 1.22),
      );
    }
    if (grip)
      uniforms.focus.value.set(
        -(
          left
            ? point.set(0.072, -0.091, 0.071).applyMatrix4(palm.matrixWorld)
            : point.setFromMatrixPosition(boss.gear.matrixWorld)
        ).applyMatrix4(camera.matrixWorldInverse).z,
        1,
      );
    const original = scene.background;
    scene.background = white;
    scene.overrideMaterial = mask;
    r.setRenderTarget(shadow);
    r.render(scene, lamp);
    scene.background = original;
    scene.overrideMaterial = null;
    r.setRenderTarget(null);
  }
  return {
    root,
    update,
    setMode,
    previewShot() {
      replay = 0.62;
    },
    previewEffects(enabled) {
      showEffects = enabled;
      if (!enabled) trails.clear();
    },
    previewMoves(enabled) {
      if (preview) return preview.loop(enabled);
      nextHit = false;
      alternating = enabled;
      replay = enabled ? 0.54 : -1;
    },
    command,
    tap,
    get group() {
      return !!crowd || opening || !!active[0]?.weapon || ['archer', 'vesper'].includes(active[0]?.role);
    },
  };
}
