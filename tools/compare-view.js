import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { archerEffects } from '../src/archer-fx.js';
import { RELEASE } from '../src/archery.js';

const $ = (s) => document.querySelector(s);
async function start() {
  const { base, rotations, motion } = JSON.parse($('#source').textContent);
  $('#source').remove();
  trackView(motion);
  const model = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(Uint8Array.from(atob(base), (c) => c.charCodeAt(0)).buffer, '');
  const canvas = $('canvas'),
    renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.28;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const camera = new T.PerspectiveCamera(30, 1, 0.05, 40);
  const room = new RoomEnvironment(),
    env = new T.PMREMGenerator(renderer).fromScene(room, 0.05).texture;
  room.dispose();
  const scenes = [0, 1].map((index) => {
    const scene = new T.Scene();
    scene.environment = env;
    scene.environmentIntensity = 0.43;
    const avatar = clone(model.scene);
    scene.add(avatar);
    const body = avatar.getObjectByName('Vesper'),
      bow = avatar.getObjectByName('Regalia');
    avatar.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.material = obj.material.clone();
        if (obj.material.map) obj.material.map.anisotropy = 8;
        obj.frustumCulled = false;
      }
    });
    for (const side of ['L', 'R'])
      avatar.getObjectByName('Eye' + side).material = new T.MeshBasicMaterial({
        color: 0x76ffe5,
        toneMapped: false,
      });
    body.material.uniforms = { uTime: { value: 0 } };
    bow.material.uniforms = { charge: { value: 0 } };
    bow.material.color.multiplyScalar(0.65);
    const mixer = new T.AnimationMixer(avatar);
    const clip = model.animations.find((c) => c.name === 'Rake').clone();
    if (index)
      for (const track of clip.tracks)
        if (rotations[track.name]) track.values.set(rotations[track.name]);
    const action = mixer.clipAction(clip).setLoop(T.LoopOnce, 1).play();
    action.paused = true;
    function pose(time) {
      action.time = time;
      mixer.update(0);
      avatar.updateMatrixWorld(true);
    }
    pose(RELEASE);
    const shot = {
      releaseOrigin: bow.getObjectByName('Nock').getWorldPosition(new T.Vector3()),
      releaseDir: new T.Vector3(0, 0, 1).transformDirection(bow.matrixWorld),
    };
    const fx = archerEffects(scene, bow, body);
    // Keep the transparent canvas alpha intact under additive light.
    scene.traverse((o) => {
      if (o.material?.blending !== T.AdditiveBlending) return;
      Object.assign(o.material, {
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneFactor,
        blendSrcAlpha: T.ZeroFactor,
        blendDstAlpha: T.OneFactor,
      });
    });
    const floor = new T.Mesh(new T.PlaneGeometry(12, 12), new T.ShadowMaterial({ opacity: 0.38 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.003;
    floor.receiveShadow = true;
    scene.add(floor);
    const key = new T.DirectionalLight(0xffecd3, 2.64);
    key.position.set(-3, 4, 2);
    key.castShadow = true;
    Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2.8, bottom: -1, near: 0.1, far: 12 });
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.normalBias = 0.004;
    key.shadow.bias = -0.00015;
    const rim = new T.DirectionalLight(0xb2d3ff, 4.32);
    rim.position.set(1, 2, -3);
    const warm = new T.DirectionalLight(0xffb277, 1.76);
    warm.position.set(2, 1, 3);
    scene.add(key, rim, warm, new T.HemisphereLight(0xb7ceff, 0xcca874, 0.59));
    return (t) => {
      pose(t);
      body.material.uniforms.uTime.value = t;
      fx.update({ avatar, shot }, { strike: t, scale: 1 });
      renderer.render(scene, camera);
    };
  });
  let playing = true,
    speed = 0.5,
    time = 0,
    yaw = -1.15,
    pitch = 0.095,
    zoom = 1,
    focus = 0,
    last = performance.now(),
    dirty = true;
  function select(group, button) {
    document.querySelectorAll(group).forEach((el) => el.classList.toggle('selected', el === button));
  }
  function play(value) {
    playing = value;
    $('#play').textContent = value ? '일시 정지' : '재생';
    if (value && time >= 1.46) time = 0;
  }
  function seek(t) {
    play(false);
    time = T.MathUtils.clamp(t, 0, 1.46);
    dirty = true;
  }
  $('#play').onclick = () => play(!playing);
  $('#time').oninput = (e) => seek(e.target.valueAsNumber / 1000);
  $('#release').onclick = () => seek(RELEASE);
  for (const b of document.querySelectorAll('[data-speed]'))
    b.onclick = () => {
      speed = +b.dataset.speed;
      select('[data-speed]', b);
      play(true);
    };
  for (const b of document.querySelectorAll('[data-camera]'))
    b.onclick = () => {
      const idx = +b.dataset.camera;
      select('[data-camera]', b);
      yaw = [-1.15, -1.37, -0.12][idx];
      pitch = idx === 1 ? 0.02 : 0.095;
      zoom = 1;
      focus = +(idx === 1);
      dirty = true;
    };
  let resume;
  $('#film').onclick = () => {
    resume = playing;
    play(false);
    $('dialog').showModal();
    $('video').play();
  };
  $('#close').onclick = () => $('dialog').close();
  $('dialog').onclose = () => {
    $('video').pause();
    play(resume);
  };
  canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    yaw -= e.movementX * 0.008;
    pitch = T.MathUtils.clamp(pitch + e.movementY * 0.006, -1, 1);
    dirty = true;
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    zoom = T.MathUtils.clamp(zoom * Math.exp(e.deltaY * 0.001), 0.45, 1.65);
    dirty = true;
  };
  window.onkeydown = (e) => {
    if ($('dialog').open) return;
    if (e.code === 'Space') {
      e.preventDefault();
      play(!playing);
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      seek(time + ((e.key === 'ArrowLeft' ? -1 : 1) * 1.46) / 120);
    }
  };
  let w, h, stack;
  function resize() {
    const box = $('main');
    stack = matchMedia('(max-aspect-ratio:4/5)').matches;
    const a = box.clientWidth,
      b = box.clientHeight;
    renderer.setSize(a, b, false);
    w = stack ? a : Math.floor(a / 2);
    h = stack ? Math.floor(b / 2) : b;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  window.onresize = resize;
  resize();
  renderer.setScissorTest(true);
  function frame(now) {
    // The first RAF timestamp may precede completion of the model load.
    const delta = T.MathUtils.clamp((now - last) / 1000, 0, 0.08);
    last = now;
    if (playing) {
      time = (time + delta * speed) % 1.69;
      dirty = true;
    }
    if (dirty) {
      const t = Math.min(1.46, time);
      const radius = (focus ? 2.28 : 4.52) * Math.max(1, (focus ? 1.26 : 0.91) / camera.aspect) * zoom;
      const center = new T.Vector3(0, focus ? 1.48 : 1.02, focus ? 0.38 : 0.11);
      camera.position.setFromSphericalCoords(radius, Math.PI / 2 - pitch, yaw).add(center);
      camera.lookAt(center);
      scenes.forEach((render, i) => {
        const x = stack ? 0 : w * i,
          y = stack ? h * (1 - i) : 0;
        renderer.setScissor(x, y, w, h);
        renderer.setViewport(x, y, w, h);
        render(t);
      });
      $('#stage').textContent =
        t < 0.34 ? '준비' : t < 0.739 ? '당김' : t < RELEASE ? '조준' : t < 0.964 ? '발사' : '회복';
      $('#time').value = 1000 * t;
      $('output').textContent = t.toFixed(3) + ' / 1.460 s';
      dirty = false;
    }
    requestAnimationFrame(frame);
  }
  $('#loading').remove();
  requestAnimationFrame(frame);
}
start().catch((e) => {
  $('#loading').textContent = e.message;
  console.error(e);
});

// Native y-up positions are sampled on the video's own clock. This view is
// independent of the game skeleton, its contact constraints and its retiming.
function trackView({ names, parents, tracks, fps }) {
  const screen = $('#native'),
    video = $('video'),
    g = screen.getContext('2d');
  let yaw = 0.02,
    last = -1;
  screen.onpointerdown = (e) => screen.setPointerCapture(e.pointerId);
  screen.onpointermove = (e) => {
    if (screen.hasPointerCapture(e.pointerId)) {
      yaw += e.movementX * 0.01;
      last = -1;
    }
  };
  function project([x, y, z]) {
    const u = -x * Math.cos(yaw) + z * Math.sin(yaw);
    const d = -x * Math.sin(yaw) - z * Math.cos(yaw);
    return [566 + u * 350, 659 - y * 350 + 13 * d, d];
  }
  function line(a, b, color, size) {
    g.strokeStyle = color;
    g.lineWidth = size;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(...a.slice(0, 2));
    g.lineTo(...b.slice(0, 2));
    g.stroke();
  }
  function draw(i) {
    g.fillStyle = '#10151d';
    g.fillRect(0, 0, 1280, 720);
    for (let j = -10; j <= 10; j++) {
      line(project([j * 0.2, 0, -2]), project([j * 0.2, 0, 2]), '#29313e', 1.5);
      line(project([-2, 0, j * 0.2]), project([2, 0, j * 0.2]), '#29313e', 1.5);
    }
    const pts = names.map((key) => project(tracks[key][i]));
    const hand = names.map((key) => key.includes('Hand') && !key.endsWith('Hand'));
    const sorted = names.map((_, j) => j).sort((a, b) => pts[a][2] - pts[b][2]);
    for (const j of sorted) {
      if (parents[j] < 0) continue;
      const color = names[j].startsWith('Right')
        ? '#f4b86a'
        : names[j].startsWith('Left')
          ? '#69d8ca'
          : '#d2d9e9';
      const a = pts[parents[j]],
        b = pts[j];
      line(a, b, '#0a111a', hand[j] ? 6 : 15);
      line(a, b, color, hand[j] ? 2.7 : 6);
      g.beginPath();
      g.arc(b[0], b[1], hand[j] ? 3.25 : 7, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
    }
    g.font = '600 24px Malgun Gothic';
    g.fillStyle = '#f2e6d0';
    g.fillText('GEM-X    /    77개 관절', 32, 52);
    g.font = '24px monospace';
    g.fillStyle = '#acb7c5';
    g.fillText((i / fps).toFixed(2) + ' s', 1144, 52);
    g.font = '22px Malgun Gothic';
    g.fillStyle = '#f4b86a';
    g.fillText('오른쪽', 34, 101);
    g.fillStyle = '#69d8ca';
    g.fillText('왼쪽', 132, 101);
  }
  function sync() {
    if ($('dialog').open) {
      const i = Math.min(tracks.Hips.length - 1, Math.floor(video.currentTime * fps));
      if (last !== i) {
        draw(i);
        last = i;
      }
    }
    requestAnimationFrame(sync);
  }
  sync();
}
