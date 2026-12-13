import sharp from 'sharp';
import { readFile } from 'node:fs/promises';

// Extract at build time so all image maps share a single offline document.
// The icon grid is inset two source pixels to prevent neighbouring tiles
// bleeding into each other during minification.
export async function interfaceAssets() {
  const gold = sharp('art/gui/gold.png');
  const abilities = sharp('art/gui/abilities.png');
  const slots = [
    ['sun-crest', gold, 10, 9, 515, 516, 420],
    ['slot', gold, 534, 47, 468, 443, 280],
    ['compass', gold, 1015, 15, 508, 508, 390],
    ['gauge', gold, 13, 567, 1510, 80, 1280],
    ['plaque', gold, 13, 696, 1510, 140, 1160],
    ['fillet', gold, 28, 867, 1480, 102, 985],
    ...Array.from({ length: 6 }, (_, i) => [
      'spell-' + i,
      abilities,
      (i % 3) * 512 + 2,
      Math.floor(i / 3) * 512 + 2,
      508,
      508,
      196,
    ]),
    ['nave-map', sharp('art/gui/nave.png'), 0, 0, 0, 0, 434],
    ['covers', sharp('art/gui/soundtrack.webp'), 0, 0, 0, 0, 960],
  ];
  const maps = await Promise.all(
    slots.map(async ([name, atlas, left, top, width, height, w]) => {
      const img = atlas.clone();
      if (width) img.extract({ left, top, width, height });
      const data = await img.resize(w).webp({ quality: 94, alphaQuality: 99, effort: 4 }).toBuffer();
      return '--' + name + ':url("data:image/webp;base64,' + data.toString('base64') + '")';
    }),
  );
  return ':root{' + maps.join(';') + '}';
}
export async function scoreAssets() {
  const tracks = await Promise.all(
    ['vigil', 'procession', 'eclipse', 'cinders'].map(async (id) => [
      id,
      (await readFile('art/music/' + id + '.mp3')).toString('base64'),
    ]),
  );
  return JSON.stringify(Object.fromEntries(tracks));
}
