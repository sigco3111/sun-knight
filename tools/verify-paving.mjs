import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { roster } from '../src/roster.js';

// Probe the actual displaced mesh, including WebGL texture filtering.
// The two grids have different vertices and therefore different heights.
export async function verifyPaving(browser) {
  const page = await browser.newPage();
  try {
    const { outputFiles } = await build({
      stdin: {
        contents: `
       import * as T from 'three';
       import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
       import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
       import { pavingGrid } from './src/geometry.js';
       window.testScene={T,GLTFLoader,MeshoptDecoder,pavingGrid};
     `,
        resolveDir: process.cwd(),
      },
      bundle: true,
      write: false,
    });
    await page.addScriptTag({ content: outputFiles[0].text });
    const heights = await page.evaluate(
      async ({ scale, shader, stone, model }) => {
        const { T, GLTFLoader, MeshoptDecoder, pavingGrid } = window.testScene;
        const renderer = new T.WebGLRenderer();
        const gltf = await new GLTFLoader()
          .setMeshoptDecoder(MeshoptDecoder)
          .parseAsync(Uint8Array.from(atob(model), (c) => c.charCodeAt(0)).buffer, '');
        const mixer = new T.AnimationMixer(gltf.scene);
        mixer.clipAction(gltf.animations.find((a) => a.name === 'Eclipse')).play();
        mixer.update(0);
        gltf.scene.updateMatrixWorld(true);
        const body = gltf.scene.getObjectByName('Vesper'),
          attrs = body.geometry.attributes;
        const lowest = new Map(),
          point = new T.Vector3();
        for (let i = 0; i < attrs.position.count; i++) {
          const name = body.skeleton.bones[attrs.skinIndex.getX(i)].name;
          if (!/^Left(Index|Middle|Ring|Little)3$/.test(name)) continue;
          body.getVertexPosition(i, point).applyMatrix4(body.matrixWorld).multiplyScalar(scale);
          point.y += 0.013;
          if (!lowest.has(name) || point.y < lowest.get(name).y) lowest.set(name, point.clone());
        }
        const map = await new T.TextureLoader().loadAsync('data:image/jpeg;base64,' + stone);
        map.wrapS = map.wrapT = T.RepeatWrapping;
        map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        const mat = new T.ShaderMaterial({
          defines: { FLOOR: 1 },
          uniforms: { pavingHeight: { value: map } },
          vertexShader: shader,
          fragmentShader: `varying vec3 vP;
         void main(){
           float k=round(vP.y*100000.+8192.);
           gl_FragColor=vec4(floor(k/256.)/255.,mod(k,256.)/255.,1.,1.);
         }`,
        });
        const camera = new T.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.05, 4);
        camera.up.set(0, 0, -1);
        const target = new T.WebGLRenderTarget(1, 1),
          pixel = new Uint8Array(4);
        renderer.setRenderTarget(target);
        const errors = [];
        for (const small of [false, true]) {
          const floor = new T.Mesh(pavingGrid(small), mat);
          for (const [name, { x, y, z }] of lowest) {
            camera.position.set(x, 2, z);
            camera.lookAt(x, 0, z);
            renderer.render(floor, camera);
            renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel);
            const surface = (pixel[0] * 256 + pixel[1] - 8192) / 100000;
            errors.push({ small, name, gap: y - surface });
          }
        }
        return errors;
      },
      {
        scale: roster.boss.scale,
        model: (await readFile('art/boss/boss.glb')).toString('base64'),
        shader: await readFile('src/glsl/world.vert', 'utf8'),
        stone: (await readFile('art/stone/cobblestone_floor_03_Displacement.jpg')).toString('base64'),
      },
    );
    assert.equal(heights.length, 8);
    for (const h of heights) assert.ok(Math.abs(h.gap) < 0.004, JSON.stringify(h));
    console.log(
      'Maximum fingertip distance to displaced paving, desktop and mobile grids (mm)',
      (1000 * Math.max(...heights.map((h) => Math.abs(h.gap)))).toFixed(2),
    );
  } finally {
    await page.close();
  }
}
