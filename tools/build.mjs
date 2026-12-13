import { interfaceAssets, scoreAssets } from './interface.mjs';
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { makeVesper } from './vesper.mjs';
import { armory } from './equipment.mjs';
import { models } from '../src/roster.js';
import { createHash } from 'node:crypto';
const assets = {
  solar: 'solar.png',
  uGlass: 'glass.png',
  brocade: 'brocade.png',
  rock: 'stone/rock_face_04_Diffuse.jpg',
  rockN: 'stone/rock_face_04_nor_gl.jpg',
  wall: 'stone/stone_wall_02_Diffuse.jpg',
  wallN: 'stone/stone_wall_02_nor_gl.jpg',
  wallARM: 'stone/stone_wall_02_arm.jpg',
  paving: 'stone/cobblestone_floor_03_Diffuse.jpg',
  pavingN: 'stone/cobblestone_floor_03_nor_gl.jpg',
  pavingARM: 'stone/cobblestone_floor_03_arm.jpg',
  pavingHeight: 'stone/cobblestone_floor_03_Displacement.jpg',
  fallback: '../preview/Cathedral-4K.jpg',
};
await mkdir('.checks', { recursive: true });
const urls = {};
// Avoid repeating the offline ambient-occlusion bake for shader/UI changes.
const inputs = [
  'tools/vesper.mjs',
  'tools/motion.mjs',
  'tools/legion-mocap.mjs',
  'art/mocap/recoil/native77.json',
  'tools/fittings.mjs',
  'src/roster.js',
  'src/encounter.js',
  'package-lock.json',
];
const generator = createHash('sha256');
for (const file of inputs) generator.update(await readFile(file));
const soldier = {};
for (const role of [...models, 'hero']) {
  const dir = 'art/' + role + '/';
  const base = generator.copy().update(await readFile(dir + 'soldier.glb'));
  const asset = armory[role];
  if (role === 'hero') {
    for (const f of [
      'tools/hero-attack.mjs',
      'tools/knight-motion.mjs',
      'art/hero/performance.json',
      'src/footwork.js',
    ])
      base.update(await readFile(f));
  }
  if (role === 'archer')
    for (const file of [
      'tools/archer.mjs',
      'tools/compare-view.html',
      'tools/compare-view.js',
      'tools/compare-archer.mjs',
      'src/archery.js',
      'tools/retarget-archer.mjs',
      'art/archer/comparison/native77.json',
    ])
      base.update(await readFile(file));
  if (role === 'boss')
    for (const file of [
      'src/eclipse.js',
      'src/shroud.js',
      'tools/hands.mjs',
      'tools/legion-attack.mjs',
      'tools/eclipse-attacks.mjs',
    ])
      base.update(await readFile(file));
  if (asset)
    base
      .update(await readFile('tools/equipment.mjs'))
      .update(await readFile('art/' + asset + '/source.glb'));
  if (role !== 'boss' && role !== 'archer') {
    for (const file of [
      'tools/arsenal.mjs',
      'tools/hands.mjs',
      'tools/legion-wrists.mjs',
      'tools/legion-attack.mjs',
    ])
      base.update(await readFile(file));
  }
  const key = base.digest('hex');
  const filename = '.checks/' + role + '-bake.json';
  let cache;
  try {
    cache = JSON.parse(await readFile(filename, 'utf8'));
  } catch {}
  const high = await readFile(dir + role + '.glb').catch(() => null);
  const low = await readFile(dir + role + '-game.glb').catch(() => null);
  if (
    cache?.key === key &&
    (role !== 'archer' || (await readFile(dir + 'comparison/Original.glb').catch(() => null))) &&
    (role === 'archer' || role === 'boss' || (await readFile(dir + 'weapon.glb').catch(() => null))) &&
    high &&
    low &&
    (!asset || (await readFile('art/' + asset + '/' + asset + '.glb').catch(() => null))) &&
    cache.sum === createHash('sha256').update(high).update(low).digest('hex')
  ) {
    soldier[role] = { glb: high.toString('base64'), lod: cache.lod, gearLod: cache.gearLod };
  } else {
    const { glb, lod, gearLod } = await makeVesper(role);
    // An archer bake replaces Original.glb. Keep both sides of the offline
    // comparison on that same rig, even when only a shared clip changed.
    if (role === 'archer') await import('./compare-archer.mjs');
    const sum = createHash('sha256')
      .update(glb)
      .update(await readFile(dir + role + '-game.glb'))
      .digest('hex');
    soldier[role] = {
      glb: Buffer.from(glb).toString('base64'),
      lod: Buffer.from(lod).toString('base64'),
      gearLod: gearLod ? Buffer.from(gearLod).toString('base64') : null,
    };
    await writeFile(
      filename,
      JSON.stringify({ key, sum, lod: soldier[role].lod, gearLod: soldier[role].gearLod }),
    );
  }
}
await Promise.all(
  Object.entries(assets).map(async ([name, path]) => {
    // Keep the precision of the original normal maps, including their linear channels.
    const original = await readFile('art/' + path);
    const isJPEG = path.endsWith('.jpg') && name !== 'fallback';
    const input = sharp(original);
    if (name === 'fallback') input.resize(1600);
    const bytes = isJPEG
      ? original
      : await input.webp({ quality: name === 'fallback' ? 82 : 95, effort: 3 }).toBuffer();
    urls[name] = 'data:image/' + (isJPEG ? 'jpeg' : 'webp') + ';base64,' + bytes.toString('base64');
  }),
);
const res = await build({
  entryPoints: ['src/main.js'],
  write: false,
  minify: true,
  bundle: true,
  format: 'iife',
  target: 'es2022',
  legalComments: 'inline',
  loader: { '.css': 'text', '.glsl': 'text', '.vert': 'text', '.frag': 'text' },
});
const license = await readFile('node_modules/three/LICENSE', 'utf8');
const meshoptLicense = await readFile('node_modules/meshoptimizer/LICENSE.md', 'utf8');
const js = res.outputFiles[0].text.replaceAll('</script', '<\\/script');
const [interfaceCss, soundtrack] = await Promise.all([interfaceAssets(), scoreAssets()]);
const page = (scripts) => `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0a0b11">
<title>SUN KNIGHT · 태양의 기사 | 일식의 성당</title>
<link rel="icon" href="data:,">
<style>
${interfaceCss}
*{box-sizing:border-box}html,body,canvas{width:100%;height:100%;margin:0;overflow:hidden}
body{background:#090b11;color:#e3ca94;font:14px system-ui}
canvas{position:absolute;inset:0;display:block;touch-action:none;outline:0;cursor:grab;opacity:0;transition:opacity .46s}
canvas:active{cursor:grabbing}
#moves{position:fixed;right:2.2vw;top:max(3.2vh,env(safe-area-inset-top));padding:3px;border:1px solid #a5855375;background:linear-gradient(#151418df,#07090ee8);box-shadow:0 3px 12px #08060b60}
#moves button{font:500 clamp(12px,1.2vw,14px)/1.4 system-ui;background:none;padding:7px 12px;border:0;color:#e1d5bd;cursor:pointer}
#moves kbd{font:inherit;color:#dcc388;font-size:.85em;padding-left:3px}
#moves button:hover,#moves button[aria-pressed=true]{background:#ad7c3140;color:#ffdc8e;box-shadow:inset 0 0 0 1px #c0965569}
@media(max-width:540px){#moves kbd{display:none}#moves button{padding:5px 9px}}
nav{position:fixed;bottom:max(3.2vh,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;align-items:center;white-space:nowrap;border:1px solid #a5855375;background:linear-gradient(#151418df,#07090ef2);box-shadow:0 6px 18px #08060b70,0 0 0 3px #09080a88;padding:3px;backdrop-filter:blur(12px)}
nav[hidden],nav.compact button:not(:first-child):not([data-role=boss]){display:none}
nav.compact{left:auto;right:2.1vw;transform:none}
nav button{color:#dccdb8;cursor:pointer;border:none;position:relative;background:none;font:500 clamp(12px,1.55vw,15px)/1.4 system-ui;letter-spacing:.07em;padding:10px clamp(5px,2vw,26px)}
nav button:hover,nav button:focus-visible{color:#fff4cd;background:#cfaa651c}
nav button[aria-pressed=true]{color:#ffe8b6;box-shadow:inset 0 0 0 1px #c0965569;background:linear-gradient(#7457324f,#d4963e42)}
nav button[aria-pressed=true]::after{content:"";position:absolute;bottom:-5px;left:calc(50% - 4px);width:7px;height:7px;transform:rotate(45deg);background:#f1ce84;box-shadow:0 0 9px #eeac3e}
nav [data-role=boss]{color:#a5dafa}nav.compact [data-role=boss]{border-left:1px solid #af855a55}@media(max-width:540px){nav button{letter-spacing:0;padding:9px 1.34vw}nav.compact button{padding:8px 14px}}
#veil{width:50px;height:50px;inset:0;position:fixed;margin:auto;border-radius:50%;border:1px solid #886535;border-top-color:#ffdfad;animation:turn 1.2s linear infinite}
@keyframes turn{to{transform:rotate(360deg)}}
#fallback{background:#090b11 center/cover no-repeat;position:absolute;inset:0;display:flex;align-items:flex-end;justify-content:center;padding:1.6rem}
#fallback span{padding:.48rem 1rem;border:1px solid #796849;background:#0f0f13e3;color:#fff0d4;line-height:1.6}
@media(max-height:590px){nav{bottom:2vh}nav button{padding:5px 1.8vw;font-size:12px}}
</style>
</head>
<body>
<div id="veil" role="status" aria-label="성당을 불러오는 중"></div>
<canvas id="view" tabindex="0" aria-label="3D 성당. 드래그로 회전, 휠로 확대와 축소. 태양 기사 전신 감상에서 I는 걷기, L은 달리기, 1부터 4와 Q, E는 기술 선택. 병사 감상에서 L은 걷기. J는 공격, K는 피격. 0은 최종 보스, G는 보스의 오른손, V는 왼손, 9는 다섯 병종 도감, 대괄호 키로 병종 변경, 8은 병사 12명, 바닥을 누르면 성물 이동, 성물을 누르거나 X를 누르면 빛의 파동. 6과 7은 개인 감상, B로 병사 표시 전환, 더블클릭으로 시점 복귀."></canvas>
<noscript>3D 성당을 보려면 JavaScript를 켜 주세요.</noscript>
<!-- ${license} -->
<!-- ${meshoptLicense} -->
${scripts}
</body>
</html>`;
const html = page(`<script type="application/json" id="score">${soundtrack}</script>
<script type="application/json" id="soldier">${JSON.stringify(soldier)}</script>
<script type="application/json" id="assets">${JSON.stringify(urls)}</script>
<script>${js}</script>`);
await writeFile('index.html', html);
console.log('Offline index.html · ' + (Buffer.byteLength(html) / 1048576).toFixed(1) + ' MiB');
if (process.argv.includes('--pages')) {
  const { publish } = await import('./pages.mjs');
  await publish(page, js, { score: JSON.parse(soundtrack), soldier, assets: urls });
}
