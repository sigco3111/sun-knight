// Static GitHub Pages build. The offline game remains a standalone document.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const txt = (file) => readFile(file, 'utf8');
const put = (path, data) => writeFile('dist/' + path, data);
const copy = (from, to) => copyFile(from, 'dist/' + to);
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 16);

export async function publish(page, js, data) {
  for (const path of ['game', 'trailer/art', 'trailer/type', 'trailer/share', 'preview'])
    await mkdir('dist/' + path, { recursive: true });

  // Transfer binary data instead of base64 over the network. Keep the shapes
  // expected by the offline renderer, including optional gear and image MIME.
  const files = [];
  for (const [group, entries] of Object.entries(data)) {
    for (const [key, value] of Object.entries(entries)) {
      const items = typeof value === 'object' ? Object.entries(value) : [[null, value]];
      for (const [field, source] of items) {
        if (!source) continue;
        const cut = source.indexOf(',') + 1;
        const bytes = Buffer.from(source.slice(cut), 'base64');
        const name = 'game/' + hash(bytes) + '.bin';
        await put(name, bytes);
        files.push({ group, key, field, name, bytes: bytes.length, prefix: source.slice(0, cut) });
      }
    }
  }
  const entry = 'game/' + hash(js) + '.js';
  await put(entry, js);
  const loader = await txt('tools/pages-loader.js');
  const splash = await txt('tools/pages-splash.html');
  const markup = page(
    splash +
      '<script>\n(' +
      loader +
      ')(' +
      JSON.stringify(files) +
      ',' +
      JSON.stringify(entry) +
      ');<\/script>',
  );
  const meta = `<link rel="icon" href="trailer/art/seal.png">
<link rel="alternate" type="text/html" href="trailer/" title="게임 예고편">
<meta name="description" content="일식이 시작되기 전, 성당을 되찾아라. 해골 군단과 일식의 기사에 맞서는 3D 액션 게임.">
<meta property="og:title" content="SUN KNIGHT · 일식의 성당">
<meta property="og:description" content="해골 군단을 돌파하고 일식의 기사에게 도전하세요. WebGL 2 브라우저 게임">
<meta property="og:image" content="https://freeboxwork.github.io/sun-knight/trailer/Sun-Knight-Poster.jpg">`;
  await put('index.html', markup.replace('<link rel="icon" href="data:,">', meta));
  await sharp('preview/Cathedral-4K.jpg').resize(1440).webp({ quality: 78 }).toFile('dist/game/chapel.webp');
  await copy('preview/Archer-Compare.html', 'preview/Archer-Compare.html');
  const film = (await txt('preview/Sun-Knight-Theater.html'))
    .replaceAll('../trailer/public/', './')
    .replace('href="../index.html" target="_blank" rel="noopener"', 'href="../"')
    .replace('원본 1080p', '웹용 1080p');
  await put('trailer/index.html', film);
  for (const file of [
    'art/seal.png',
    'art/sky.jpg',
    'type/serif.woff2',
    'type/cinzel.woff2',
    'type/Cinzel-OFL.txt',
    'type/Noto-Serif-KR-OFL.txt',
  ])
    await copy('trailer/public/' + file, 'trailer/' + file);
  for (const id of ['Poster', 'Short'])
    await copy('preview/Sun-Knight-' + id + '.jpg', 'trailer/Sun-Knight-' + id + '.jpg');
  for (const id of ['Trailer', 'Short']) {
    const stem = 'Sun-Knight-' + id;
    await copy('preview/web/' + stem + '.mp4', 'trailer/' + stem + '.mp4');
    await copy('preview/share/' + stem + '-720p.mp4', 'trailer/share/' + stem + '-720p.mp4');
  }
  await put('.nojekyll', '');
  console.log(
    'Pages ·',
    files.length,
    'binary assets ·',
    files.reduce((n, f) => n + f.bytes, 0),
    'bytes',
  );
}
