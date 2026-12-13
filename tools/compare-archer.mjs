// Local A/B only. Never overwrite either game GLB or alter its action times.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { retarget } from './retarget-archer.mjs';

const dir = 'art/archer/comparison/';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const base = await readFile(dir + 'Original.glb');
const doc = await io.readBinary(base);
const motion = JSON.parse(await readFile(dir + 'native77.json', 'utf8'));
const source = await readFile(dir + 'Flow.mp4');
if (
  createHash('sha256').update(source).digest('hex') !== motion.sourceSHA256 ||
  motion.names.length !== 77 ||
  motion.names.some((name) => motion.tracks[name]?.length !== 240)
)
  throw Error('Unexpected GEM-X take or source video');
const rotations = retarget(doc.getRoot(), motion);
if (!Object.keys(rotations).length) throw Error('Missing capture tracks');
await io.write(dir + 'GEM-X.glb', doc);

const bundle = await build({
  entryPoints: ['tools/compare-view.js'],
  minify: true,
  write: false,
  bundle: true,
  format: 'iife',
});
const html = (await readFile('tools/compare-view.html', 'utf8'))
  .replace('MODEL_DATA', () => JSON.stringify({ base: base.toString('base64'), rotations, motion }))
  .replace(
    'BGDATA',
    (
      await sharp('preview/Altar.jpg')
        .resize(900, 1024, { fit: 'cover' })
        .blur(8)
        .modulate({ saturation: 0.64, brightness: 0.71 })
        .jpeg()
        .toBuffer()
    ).toString('base64'),
  )
  .replace('FLOWDATA', source.toString('base64'))
  .replace('VIEW_CODE', () => bundle.outputFiles[0].text.replaceAll('</script', '<\\/script'));
await writeFile('preview/Archer-Compare.html', html);
console.log('Generated comparison', Object.keys(rotations).length, 'tracks', html.length);
