import * as T from 'three';
import { V, pavingGrid } from './geometry.js';
import { buildNave } from './architecture.js';
import { chancel, votives, rubble } from './chancel.js';
import { animateAir } from './effects.js';
import { createSoldier } from './vesper.js';
import { COUNT } from './encounter.js';
import light from './glsl/light.glsl';
import vertex from './glsl/world.vert';
import surface from './glsl/world.frag';
import atmosphere from './glsl/atmosphere.frag';
import composite from './glsl/composite.frag';

const param = (value) => ({ value });
const texture = (src) => new T.TextureLoader().loadAsync(src);
const target = (mips, depth, type) =>
  new T.WebGLRenderTarget(1, 1, {
    minFilter: mips ? T.LinearMipmapLinearFilter : T.LinearFilter,
    magFilter: T.LinearFilter,
    generateMipmaps: mips,
    depthBuffer: depth,
    type,
  });
function fullscreen(fragmentShader, uniforms, defines = {}) {
  const mat = new T.ShaderMaterial({
    uniforms,
    defines,
    depthTest: false,
    depthWrite: false,
    fragmentShader,
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  return mesh;
}

export async function renderer(canvas, urls) {
  const r = new T.WebGLRenderer({
    canvas,
    powerPreference: 'high-performance',
    antialias: false,
    alpha: false,
  });
  r.debug.onShaderError = (gl, program, vs, fs) => {
    throw new Error(
      [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].join(' '),
    );
  };
  const small = matchMedia('(max-width: 850px)').matches;
  const type = r.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType;
  const aniso = Math.min(4, r.capabilities.getMaxAnisotropy());
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(28, 16 / 9, 0.15, 96);
  const mirror = camera.clone(),
    sun = new T.OrthographicCamera(-27.5, 27.5, 21, -21, 0.15, 99);
  camera.layers.enableAll();
  mirror.layers.set(0);
  mirror.layers.enable(1);
  mirror.layers.enable(3);
  scene.background = new T.Color(0.018, 0.022, 0.034);
  r.info.autoReset = false;
  const hdr = target(true, true, type);
  hdr.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType);
  const refl = target(true, true, type),
    air = target(false, false, type);
  const shadows = target(false, true, T.UnsignedByteType);
  const contact = target(true, true, T.UnsignedByteType);
  contact.setSize(small ? 512 : 1024, small ? 1024 : 2048);
  const side = small ? 1536 : 3072;
  shadows.depthTexture = new T.DepthTexture(side, side, T.UnsignedIntType);
  shadows.setSize(side, side);

  const uniforms = {
    uTime: param(0),
    lamps: param([]),
    ripples: param(Array.from({ length: 6 }, () => new T.Vector4(0, 0, -5, 0))),
    uSunVP: param(new T.Matrix4()),
    uShadow: param(shadows.depthTexture),
    mirrorVP: param(new T.Matrix4()),
    reflectionMap: param(refl.texture),
    contactMap: param(contact.texture),
    actorMask: param(null),
    actorVP: param(new T.Matrix4()),
    actorVisible: param(0),
    kneeling: param(new T.Vector4()),
    fingertips: param(Array.from({ length: 4 }, () => new T.Vector3())),
    giantScale: param(0),
    feet: param(Array.from({ length: COUNT }, () => new T.Vector4())),
    footContact: param(Array.from({ length: COUNT }, () => new T.Vector2(1, 1))),
    actorScale: param(0),
    wave: param(new T.Vector4()),
    relic: param(new T.Vector4()),
    focus: param(new T.Vector2()),
    shock: param(new T.Vector3()),
    invVP: param(new T.Matrix4()),
    eye: param(camera.position),
    focal: param(1200),
    lightTex: param(air.texture),
    colorTex: param(hdr.texture),
    depthTex: param(hdr.depthTexture),
    exposure: param(1.0),
  };
  await Promise.all(
    Object.entries(urls).map(async ([name, url]) => {
      if (name === 'fallback') return;
      const t = await texture(url);
      t.anisotropy = name === 'solar' ? Math.min(r.capabilities.getMaxAnisotropy(), 8) : aniso;
      t.name = name;
      if (name !== 'solar') t.wrapS = t.wrapT = T.RepeatWrapping;
      uniforms[name] = param(t);
    }),
  );
  const mat = {};
  for (const kind of ['floor', 'solid', 'glass', 'banner', 'carpet', 'seal']) {
    const stone = kind === 'floor' ? 'paving' : 'wall';
    mat[kind] = new T.ShaderMaterial({
      name: kind,
      uniforms: {
        ...uniforms,
        stoneMap: uniforms[stone],
        stoneN: uniforms[stone + 'N'],
        stoneARM: uniforms[stone + 'ARM'],
      },
      defines: { [kind.toUpperCase()]: 1 },
      side: ['carpet', 'banner', 'glass'].includes(kind) ? T.DoubleSide : T.FrontSide,
      vertexShader: vertex,
      fragmentShader: light + surface,
    });
  }
  buildNave(scene, mat);
  chancel(scene, mat);
  rubble(scene, mat);
  const { lights, flames } = votives(scene, mat);
  const intensities = lights.map((l) => l.w);
  uniforms.lamps.value = lights;
  animateAir(scene, uniforms, flames);
  const floor = new T.Mesh(pavingGrid(small), mat.floor);
  floor.name = 'Damp flagstones and brass intarsia';
  floor.layers.set(2);
  scene.add(floor);

  // Static directional shadow atlas, excluding glass, floor, motes and flames.
  const depthMat = new T.MeshBasicMaterial({ side: T.DoubleSide, colorWrite: false });
  function bakeShadow() {
    sun.position.set(-32, 26.8, -23.488);
    sun.lookAt(0, 2, 0);
    sun.updateMatrixWorld();
    uniforms.uSunVP.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse);
    scene.overrideMaterial = depthMat;
    r.setRenderTarget(shadows);
    r.render(scene, sun);
    // A plan view of low occluders supplies near-field ambient shadows even
    // when a candle, the foot of a pier or a broken stone leaves the view.
    const plan = new T.OrthographicCamera(-12, 12, 24.5, -24.5, 0.02, 3.32);
    plan.position.set(0, 3.3, -1);
    plan.up.set(0, 0, -1);
    plan.lookAt(0, 0, -1);
    const background = scene.background;
    scene.overrideMaterial = new T.MeshBasicMaterial({ side: T.DoubleSide, color: 0x000000 });
    scene.background = new T.Color(1, 1, 1);
    r.setRenderTarget(contact);
    r.render(scene, plan);
    scene.overrideMaterial.dispose();
    scene.background = background;
    scene.overrideMaterial = null;
    r.setRenderTarget(null);
  }
  bakeShadow();
  canvas.dispatchEvent(new Event('chapel-ready'));
  const actor = await createSoldier(r, scene, uniforms, canvas);
  canvas.dispatchEvent(new Event('actors-ready'));
  const atmosphereQuad = fullscreen(light + atmosphere, uniforms, {
    MARCH: small ? 18 : 34,
    SS_SAMPLES: small ? 10 : 18,
  });
  const gradeQuad = fullscreen(composite, uniforms);
  const flatCamera = new T.Camera();
  const forward = V(),
    targetPoint = V();
  let frame = 0,
    w,
    h;
  function resize(scale = 1) {
    const ratio =
      Math.min(devicePixelRatio, Math.sqrt((small ? 1830000 : 8390000) / (innerWidth * innerHeight))) *
      scale;
    w = Math.max(2, Math.round(innerWidth * ratio));
    h = Math.max(2, Math.round(innerHeight * ratio));
    r.setSize(w, h, false);
    // On high-end desktops, shade fine geometry above display resolution.
    // Resolve directly in the grade pass. Drop the extra samples before
    // sacrificing any screen pixels when the frame budget runs short.
    const ss = small || scale < 1 ? 1 : Math.max(1, Math.min(1.68, Math.sqrt(4410000 / (w * h))));
    hdr.setSize(Math.round(w * ss), Math.round(h * ss));
    const pr = Math.min(0.65, 1560 / w),
      pa = Math.min(0.53, 1392 / w);
    refl.setSize(Math.max(1, Math.round(w * pr)), Math.max(1, Math.round(h * pr)));
    air.setSize(Math.max(1, Math.round(w * pa)), Math.max(1, Math.round(h * pa)));
    frame = 0;
  }
  function draw(time, moving) {
    r.info.reset();
    uniforms.uTime.value = time;
    for (let i = 0; i < lights.length; i++) {
      const a = i * 73.13,
        t = time * (5.3 + Math.sin(a) * 1.2);
      lights[i].w =
        intensities[i] *
        (1.05 +
          0.075 * Math.sin(t + a) +
          0.047 * Math.sin(2.58 * t + a * 4) +
          0.049 * Math.cos(t * 0.36 - a));
    }
    const focal = camera.projectionMatrix.elements[5] * 0.5;
    actor.update(time, camera);
    uniforms.invVP.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    if (moving || frame % 3 === 0) {
      mirror.projectionMatrix.copy(camera.projectionMatrix);
      mirror.projectionMatrix.elements[8] *= -1;
      mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
      mirror.position.copy(camera.position);
      mirror.position.y *= -1;
      camera.getWorldDirection(forward);
      forward.y *= -1;
      mirror.up.set(0, -1, 0);
      mirror.lookAt(targetPoint.copy(mirror.position).add(forward));
      mirror.updateMatrixWorld();
      uniforms.mirrorVP.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
      uniforms.focal.value = focal * refl.height;
      r.setRenderTarget(refl);
      r.render(scene, mirror);
    }
    uniforms.focal.value = focal * hdr.height;
    r.setRenderTarget(hdr);
    r.render(scene, camera);
    r.setRenderTarget(air);
    r.render(atmosphereQuad, flatCamera);
    r.setRenderTarget(null);
    r.render(gradeQuad, flatCamera);
    frame++;
  }
  return { camera, draw, resize, ripples: uniforms.ripples.value, info: r.info, actor };
}
