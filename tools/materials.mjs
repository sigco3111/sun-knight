// Optional. The downloaded CC0 files are included for offline builds.
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
await mkdir('art/stone', { recursive: true });
const headers = { 'User-Agent': 'SunKnightLocal/1.0 Game art prototyping' };
for (const [id, size, names] of [
  ['cobblestone_floor_03', '2k', ['Diffuse', 'nor_gl', 'arm', 'Displacement']],
  ['rock_face_04', '1k', ['Diffuse', 'nor_gl']],
  ['stone_wall_02', '1k', ['Diffuse', 'nor_gl', 'arm']],
]) {
  const files = await (await fetch('https://api.polyhaven.com/files/' + id, { headers })).json();
  await Promise.all(
    names.map(async (name) => {
      const { url, md5 } = files[name][size].jpg;
      const data = Buffer.from(await (await fetch(url, { headers })).arrayBuffer());
      if (createHash('md5').update(data).digest('hex') !== md5) throw new Error('Bad download ' + url);
      console.log(url, data.length);
      await writeFile('art/stone/' + id + '_' + name + '.jpg', data);
    }),
  );
}
