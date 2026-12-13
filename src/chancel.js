import * as T from 'three';
import {
  place,
  Kit,
  PI,
  TAU,
  V,
  random,
  chalk,
  wax,
  iron,
  ash,
  jet,
  stone,
  gold,
  bronze,
} from './geometry.js';

const count = 10,
  rise = 0.165,
  run = 0.436,
  start = -17.2,
  high = count * rise;
export function chancel(scene, mat) {
  const b = new Kit();
  for (let i = 0; i < count; i++) {
    const z = start - i * run,
      y = (i + 1) * rise;
    const n = i % 2 ? 8 : 9;
    for (let j = 0; j < n; ++j) {
      const w = 11.44 / n,
        x = (j - (n - 1) * 0.5) * w;
      b.box(
        x,
        y - rise * 0.5,
        z - run * 0.5,
        w - 0.006,
        rise,
        run + 0.01,
        i % 2 === 0 ? stone : ash,
        0.017,
      );
      b.box(x, y - 0.038, z + 0.011, w - 0.004, 0.074, 0.078, chalk, 0.015);
    }
    b.box(0, y * 0.5 - 0.039, z - run * 0.5, 11.4, y - 0.12, run + 0.01, jet);
    for (const side of [-1, 1]) {
      b.box(side * 6.19, y * 0.5 + 0.12, z - run * 0.5, 0.94, y + 0.24, run, ash, 0.025);
      b.box(side * 6.19, y + 0.25, z - run * 0.5, 1, 0.117, run + 0.02, stone, 0.018);
    }
  }
  b.box(0, high * 0.5, -23.49, 13.35, high, 3.89, stone);
  // A continuous folded runner. Each bend is a pair of softened creases.
  const path = [];
  const mark = (y, z) => {
    const p = path.at(-1);
    path.push([y, z, p ? p[2] + Math.hypot(y - p[0], z - p[1]) : 0]);
  };
  for (let i = 0; i <= 26; ++i) mark(0.032, start + 6.06 - (i * 5.91) / 26);
  for (let i = 0; i < count; ++i) {
    const y = i * rise + 0.029,
      z = start - i * run;
    mark(y + 0.004, z + 0.122);
    mark(y + 0.033, z + 0.081);
    mark(y + rise - 0.024, z + 0.069);
    mark(y + rise - 0.004, z + 0.046);
    mark(y + rise, z - 0.013);
    mark(y + rise, z - 0.176);
  }
  mark(high + 0.035, -22.9);
  b.sheet('carpet', stone, 54, path.length - 1, (u, v) => {
    const [y, z, len] = path[Math.round(v * (path.length - 1))];
    const wrinkle = Math.sin(37 * u + z * 2.3) * 0.007 + Math.sin(60 * u - z) * 0.004;
    return [
      (u - 0.5) * 2.85 + 0.021 * Math.sin(z * 2.6),
      y + wrinkle,
      z + (v < 0.01 ? 0.032 * Math.cos(u * 40) : 0),
      u,
      len / 4.22,
    ];
  });
  b.box(0, high + 0.13, -22.91, 4.86, 0.25, 1.62, ash, 0.032);
  b.box(0, high + 0.278, -22.91, 4.54, 0.124, 1.54, chalk, 0.025);
  b.box(0, high + 0.685, -22.91, 4.35, 0.87, 1.39, jet, 0.034);
  b.box(0, high + 1.17, -22.91, 4.67, 0.18, 1.59, chalk, 0.02);
  b.box(0, high + 1.025, -22.91, 4.48, 0.079, 1.485, bronze, 0.016);
  b.box(0, high + 0.369, -22.91, 4.46, 0.067, 1.461, bronze);
  for (let j = -3; j <= 3; j++) {
    const x = j * 0.64;
    b.box(x, high + 0.69, -22.2, 0.553, 0.55, 0.058, ash, 0.014);
    b.ring(x, high + 0.69, -22.164, 0.204, 0.016, bronze, true, 16);
    b.box(x, high + 0.69, -22.147, 0.277, 0.277, 0.025, bronze, 0, [0, 0, PI / 4]);
    b.jewel(x, high + 0.69, -22.13, 0.083, gold);
    for (const s of [-1, 1]) b.cyl(x + s * 0.29, high + 0.69, -22.17, 0.032, 0.032, 0.64, gold, 7);
  }
  const sy = high + 1.99;
  b.cyl(0, sy, -23.28, 0.96, 0.95, 0.19, bronze, 48, [PI / 2, 0, 0]);
  b.cyl(0, sy, -23.15, 0.89, 0.89, 0.11, iron, 48, [PI / 2, 0, 0]);
  b.ring(0, sy, -23.07, 0.934, 0.039, gold, true, 64);
  b.sheet('seal', stone, 1, 1, (u, v) => [(u - 0.5) * 1.88, sy + (v - 0.5) * 1.88, -23.056]);
  for (let i = 0; i < 32; i++) {
    const a = (i * TAU) / 32;
    const l = i % 2 ? 0.26 : 0.55;
    b.cyl(
      Math.sin(a) * (0.926 + l * 0.5),
      sy + Math.cos(a) * (0.926 + l * 0.5),
      -23.26,
      0.06,
      0.003,
      l,
      gold,
      5,
      [0, 0, -a],
    );
    b.jewel(Math.sin(a) * 0.938, sy + Math.cos(a) * 0.938, -23.04, 0.035, gold);
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = side * (2.46 + j * 1.1),
        h = 4.26 - 0.33 * j;
      spire(b, x, high, -23.86, h);
      b.arch(x - side * 0.55, high + 1.85, -23.84, 1.12, 1.35, 0.077, bronze);
    }
    for (const z of [-21.7, -17.1]) {
      const y = z < -20 ? high : 0;
      b.cyl(side * 6.18, y + 0.43, z, 0.67, 0.61, 0.86, ash, 8);
      b.profile(
        side * 6.18,
        y,
        z,
        [
          [0, 0.73],
          [0.15, 0.73],
          [0.18, 0.64],
          [0.69, 0.62],
          [0.78, 0.73],
          [0.93, 0.73],
        ],
        stone,
        8,
      );
      b.cyl(side * 6.18, y + 0.93, z, 0.75, 0.735, 0.124, chalk, 8);
      b.ring(side * 6.18, y + 0.74, z, 0.696, 0.025, bronze, false, 8);
    }
    spire(b, side * 6.84, 0, -19.81, 6.31);
  }
  scene.add(b.group('Sanctuary and altar', mat));
}

function spire(b, x, y, z, h) {
  b.cyl(x, y + h * 0.32, z, 0.321, 0.22, h * 0.64, jet, 8);
  b.cyl(x, y + h * 0.8, z, 0.27, 0.0, h * 0.36, bronze, 8);
  for (let j = 0; j < 5; j++) {
    const a = (j - 2) * 0.76;
    b.cyl(x + 0.25 * Math.sin(a), y + h * 0.31, z + 0.25 * Math.cos(a), 0.043, 0.03, h * 0.62, bronze, 7);
  }
  for (const k of [0.14, 0.52, 0.61, 0.64]) b.cyl(x, y + h * k, z, 0.353, 0.332, 0.092, gold, 8);
  b.jewel(x, y + h * 0.989, z, 0.087, gold, 1.75);
}

export function votives(scene, mat) {
  const b = new Kit(),
    rnd = random(369),
    lights = [],
    flames = [];
  function bank(x, y, z, n = 12, r = 0.62, scale = 1, power = 1) {
    lights.push(new T.Vector4(x, y + 0.455 * scale, z, power));
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + 0.44,
        rad = r * Math.sqrt(i / n);
      const px = x + Math.sin(a) * rad,
        pz = z + Math.cos(a) * rad * 0.74;
      const h = (0.14 + 0.49 * (1 - rad / r) * rnd() + rnd() * 0.29) * scale;
      const radius = (0.046 + rnd() * 0.042) * scale;
      b.cyl(px, y + h * 0.5, pz, radius * 1.09, radius, h, wax, 10);
      b.cyl(px, y + h + 0.02, pz, 0.009, 0.006, 0.048, iron, 5);
      b.cyl(px, y - 0.008, pz, radius * 1.39, radius, 0.076, wax, 8);
      for (let j = 0; j < 3; j++) {
        const t = a + (TAU * j) / 3,
          len = radius * 0.93;
        b.cyl(
          px + Math.cos(t) * len,
          y - 0.004,
          pz + Math.sin(t) * len,
          radius * 0.84,
          radius * 0.33,
          0.051,
          wax,
          6,
        );
      }
      for (let k = 0; k < 3; k++) {
        const angle = a + k * 2.1;
        const l = (0.11 + rnd() * 0.58) * h;
        b.cyl(
          px + radius * Math.sin(angle),
          y + h - l * 0.5,
          pz + radius * Math.cos(angle),
          0.006,
          0.018,
          l,
          wax,
          5,
        );
      }
      flames.push([px, y + h + 0.015, pz, (0.111 + rnd() * 0.063) * scale]);
    }
  }
  for (const s of [-1, 1]) {
    for (const z of [-15.4, -7.7, 0, 7.7, 15.4]) bank(s * 9.12, 0.004, z + 0.45, 14, 0.7, 1.05, 1.21);
    bank(s * 6.18, 1, -17.1, 12, 0.52, 1, 1.1);
    bank(s * 6.18, high + 1, -21.7, 10, 0.51, 0.9, 0.9);
    bank(s * 1.49, high + 1.27, -22.7, 13, 0.61, 0.83, 1.06);
    bank(s * 3.51, high, -22.55, 18, 0.82, 1.24, 1.52);
    bank(s * 8.41, 0, -14.28, 7, 0.4, 0.77, 0.53);
    bank(s * 5.02, 0, 21.72, 18, 0.88, 1.19, 1.18);
  }
  bank(0, high + 1.27, -22.53, 8, 0.39, 0.55, 0.95);
  bank(0, 0, 21.67, 23, 1.14, 1.59, 1.49);
  scene.add(b.group('Beeswax votives', mat));
  return { lights, flames };
}

export function rubble(scene, mat) {
  const b = new Kit(),
    rnd = random(17869);
  const colors = [ash, stone, jet, ash, chalk, [0.61, 0.59, 0.55, 0]];
  for (let i = 0; i < 92; i++) {
    const a = rnd() * TAU,
      d = 0.1 + rnd() * 0.91,
      r = 0.023 + rnd() ** 3 * 0.246;
    const g = new T.DodecahedronGeometry(1, 0);
    const p = g.attributes.position;
    const n1 = rnd() * 5,
      n2 = rnd() * 4;
    for (let j = 0; j < p.count; j++) {
      const v = V().fromBufferAttribute(p, j);
      v.multiplyScalar(0.82 + Math.cos(v.x * 5 + n1 + v.z * 3 + v.y * n2) * 0.19);
      p.setXYZ(j, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    b.add(
      g,
      Math.cos(a) * d,
      Math.max(0.001, r * 0.31 - 0.012) + 0.087 * (1 - d),
      Math.sin(a) * d * 1.84,
      colors[Math.floor(rnd() * 6)],
      [rnd() * 0.8, rnd() * TAU, rnd() * 0.8],
      [r * 1.19, r * (0.39 + rnd() * 0.46), r],
    );
  }
  const pile = b.group('Spalled stone', mat);
  for (const s of [-1, 1]) {
    for (const z of [-18.4, -13, -10.5, -5.48, -3.1, 2.6, 5.8, 10, 13.3, 19.3]) {
      const g = place(scene, pile, s * (9.69 + rnd() * 0.39), 0, z, rnd() * 0.55);
      g.scale.setScalar(0.55 + rnd() * 0.89);
      g.updateMatrix();
    }
  }
  for (const [x, z, d] of [
    [-7.92, 6.02, 1.29],
    [-7.91, -16.54, 1.05],
    [8.81, 6.35, 0.88],
    [-8.37, 4.17, 0.81],
    [8.62, -10.66, 0.73],
  ]) {
    const g = place(scene, pile, x, 0, z, 0.6);
    g.scale.setScalar(d);
    g.updateMatrix();
  }
}
