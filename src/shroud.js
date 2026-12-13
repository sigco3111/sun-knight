import * as T from 'three';

const { sin, cos, pow } = Math;
const noise = (i) => {
  const n = sin(i * 58.375 + 611.12) * 9373.31;
  return n - Math.floor(n);
};

// The UVs are Lagrangian cloth coordinates, including the lengths of
// the torn panels. The same mesh casts shadows and appears in the mirror.
export function createCloth() {
  const w = 88,
    h = 53,
    uv = [],
    index = [];
  const holes = Array.from({ length: 48 }, (_, i) => [
    noise(i + 40),
    0.23 + 0.72 * noise(i + 99),
    0.004 + 0.015 * noise(i + 22),
    0.01 + 0.063 * noise(i + 11),
  ]);
  for (let j = 0; j <= h; j++)
    for (let i = 0; i <= w; i++) {
      const u = i / w,
        v = j / h;
      const edge =
        0.955 -
        0.057 * noise(i) -
        0.034 * sin(57 * u) -
        0.145 * pow(Math.abs(sin(23 * u)), 7) -
        0.13 * pow(Math.abs(sin(68 * u)), 14);
      uv.push(u + v * 0.004 * sin(j * 17 + i), v * edge);
      if (i === w || j === h) continue;
      if (
        holes.some(([x, y, a, b]) => ((x - u + 0.004 * sin(v * 43)) / a) ** 2 + ((y - v) / b) ** 2 < 1)
      )
        continue;
      if (v > 0.51 + noise(i) * 0.36 && i % 9 === 2) continue;
      const k = i + j * (w + 1);
      index.push(k, k + w + 1, k + 1, k + 1, k + w + 1, k + w + 2);
    }
  const g = new T.BufferGeometry();
  // Exclude the vertices inside the tears. They have no surface normal.
  const order = new Map(),
    coords = [];
  const elements = index.map((i) => {
    if (!order.has(i)) {
      order.set(i, order.size);
      coords.push(uv[i * 2], uv[i * 2 + 1]);
    }
    return order.get(i);
  });
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(coords.length * 1.5), 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
  g.setIndex(elements);
  drape(g, 0, 0);
  return g;
}

export function drape(g, t, k) {
  const { position, uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i),
      x = 2 * u - 1;
    const wave = sin(t * 3.9 - v * 7.4 + u * 3.4);
    const fold =
      0.081 * sin(36 * u - 1.4 * v + wave * 0.47) +
      0.032 * sin(78 * u + wave - 0.32 * v) +
      0.009 * sin(140 * u + v * 6);
    const hem = v * v,
      gust = k * (0.91 + 0.09 * cos(t * 4.1)) + 0.07 * sin(2.9 * t - v * 5.4);
    const flow = gust * hem;
    const px = x * (0.339 + 0.53 * v) + 0.068 * wave * v + flow * (0.46 + 0.062 * x) + 0.18 * v;
    const py =
      0.145 -
      0.049 * x * x -
      1.51 * v +
      (0.11 + 0.12 * wave) * hem +
      flow * (0.41 + 0.39 * x) +
      k * v * (0.68 * pow(Math.max(x, 0), 3) - 0.12 + 0.105 * sin(17 * u + wave)) +
      k * v * (0.098 + 0.257 * x) * (0.75 + 0.21 * cos(22 * u - t * 4)) +
      0.055 * sin(t * 5 + u * 26 - v * 8) * hem;
    const pz =
      -0.068 -
      0.22 * v -
      0.47 * hem +
      fold * (0.39 + v) +
      0.091 * wave * v -
      0.254 * k * v +
      0.024 * cos(t * 6 - 15 * v + u * 6) * v;
    position.setXYZ(i, px, py, pz);
  }
  position.needsUpdate = true;
  g.computeVertexNormals();
}
