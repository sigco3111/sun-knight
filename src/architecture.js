import { Kit, PI, TAU, random, ash, stone, chalk, jet, gold, bronze, iron, place } from './geometry.js';

const bay = 7.7;
function column(materials) {
  const b = new Kit();
  const base = [
    [0, 1.03],
    [0.18, 1.03],
    [0.22, 0.97],
    [0.27, 0.97],
    [0.31, 0.9],
    [0.38, 0.9],
    [0.43, 0.95],
    [0.68, 0.95],
    [0.72, 0.87],
    [0.77, 0.87],
    [0.8, 0.9],
    [0.87, 0.9],
    [0.95, 0.79],
    [0.99, 0.79],
    [1.04, 0.72],
  ];
  b.profile(0, 0, 0, base, stone, 8);
  b.cyl(0, 0.51, 0, 0.91, 0.91, 0.96, ash, 8);
  for (const y of [0.22, 0.76, 0.96, 1.04, 9.4, 9.55])
    b.ring(0, y, 0, y < 0.9 ? 0.91 : 0.735, 0.034, bronze, false, y < 0.9 ? 8 : 24);
  b.cyl(0, 5.31, 0, 0.64, 0.63, 8.56, ash, 16);
  for (let i = 0; i < 8; i++) {
    const ang = (i * PI) / 4,
      x = Math.sin(ang) * 0.55,
      z = Math.cos(ang) * 0.55;
    const radius = i % 2 ? 0.137 : 0.21;
    b.cyl(x, 5.28, z, radius, radius - 0.01, 8.52, stone, 12);
    b.profile(
      x,
      1,
      z,
      [
        [0, radius + 0.08],
        [0.06, radius + 0.08],
        [0.12, radius + 0.025],
        [0.17, radius + 0.05],
        [0.23, radius],
      ],
      chalk,
      12,
    );
    for (let y = 2.2; y < 9.3; y += 1.32)
      b.cyl(x, y, z, radius + 0.007, radius + 0.006, 0.016, jet, 12, undefined, true);
    b.cyl(x, 9.63, z, radius, radius + 0.14, 0.48, chalk, 10);
    b.jewel(x * 1.38, 9.78, z * 1.38, 0.125, bronze, 2.2);
  }
  b.profile(
    0,
    9.38,
    0,
    [
      [0, 0.68],
      [0.06, 0.85],
      [0.19, 0.85],
      [0.26, 0.77],
      [0.64, 1.02],
      [0.7, 1.14],
      [0.86, 1.14],
      [0.96, 0.92],
      [1.1, 0.92],
    ],
    stone,
    12,
  );
  b.cyl(0, 10.55, 0, 0.98, 0.98, 0.22, ash, 8);
  return b.group('Clustered limestone pier', materials);
}

function windowBay(mat) {
  const b = new Kit();
  b.box(0, 1.0, -0.3, bay, 2.02, 0.65);
  b.box(0, 1.94, 0.05, bay, 0.24, 0.94, chalk, 0.045);
  b.box(0, 1.72, 0.04, bay, 0.12, 0.79, ash);
  for (const i of [-1, 1]) {
    b.box(i * 3.36, 6, -0.24, 0.98, 9, 0.65);
    b.box(i * 3, 5.34, 0.18, 0.45, 6.65, 0.57, ash, 0.035);
    b.cyl(i * 2.95, 5.24, 0.43, 0.19, 0.17, 6.52, stone, 12);
    b.cyl(i * 2.95, 2.27, 0.43, 0.3, 0.21, 0.46, chalk, 12);
  }
  for (const a of [-1, 0, 1]) {
    const x = a * 1.84,
      y = a === 0 ? 8.75 : 8.1;
    const h = 1.55;
    // The same pitch and offsets are used by the glass projector in lighting.glsl.
    b.sheet('glass', [1, 1, 1, 0], 1, 1, (u, v) => [
      x + (u - 0.5) * 1.7,
      2.06 + v * (y + h - 2.06),
      0,
      u,
      (v * (y + h - 2.06)) / 5.2 + 0.13 * Math.abs(a),
    ]);
    for (const k of [-1, 1]) {
      b.cyl(x + k * 0.854, (y + 2.06) * 0.5, 0.115, 0.09, 0.09, y - 2.06, chalk, 8);
      b.cyl(x + k * 0.79, (y + 2.06) * 0.5, 0.042, 0.042, 0.042, y - 2.06, jet, 6);
    }
    for (let j = 1; j <= 5; ++j) b.box(x, 2.05 + j * 1.12, 0.045, 1.56, 0.033, 0.038, iron);
    b.arch(x, y, 0.12, 1.69, h, 0.105, chalk);
    b.arch(x, y, 0.04, 1.55, h - 0.18, 0.052, jet);
    for (const k of [-1, 1]) b.arch(x + k * 0.37, y - 0.15, 0.16, 0.75, 0.87, 0.048, ash);
    b.ring(x, y + 0.8, 0.14, 0.255, 0.062, stone, true);
    b.box(x, y + h + 0.49, -0.25, 1.86, 1.2, 0.64, ash);
    // Fill the spandrels over the lancet with fitted stone.
    const offset = (h * h - 0.845 * 0.845) / 1.69,
      R = offset + 0.845;
    b.sheet('solid', ash, 24, 1, (u, v) => {
      const dx = (u - 0.5) * 1.84,
        top = y + Math.sqrt(Math.max(0, R * R - (Math.abs(dx) + offset) ** 2));
      return [x + dx, top + (y + h - top) * v, 0.033];
    });
  }
  for (const s of [-1, 1]) {
    b.cyl(s * 0.92, 5.3, 0.21, 0.116, 0.116, 6.52, stone, 10);
    b.cyl(s * 0.92, 2.27, 0.21, 0.2, 0.13, 0.44, chalk, 10);
    b.ring(s * 0.92, 2.48, 0.21, 0.126, 0.026, bronze);
  }
  b.box(0, 14.9, -0.39, bay, 9.9, 0.78, ash);
  b.arch(0, 8.2, 0.23, 5.96, 4.15, 0.21, ash);
  b.arch(0, 8.2, 0.35, 5.62, 3.88, 0.068, chalk);
  b.arch(0, 10.62, 1.27, 7.7, 5.19, 0.236, stone);
  for (const d of [1.01, 1.52]) b.arch(0, 10.62, d, 7.68, 5.18, 0.073, chalk);
  return b.group('Triple lancet', mat);
}

function rail(mat, broken) {
  const b = new Kit();
  const n = 11,
    r = random(411);
  b.box(0, 0.12, 0, 6.22, 0.25, 0.41, ash, 0.035);
  b.box(0, 0.284, 0, 6.21, 0.081, 0.45, chalk);
  for (let i = 0; i < n; i++) {
    if (broken && i >= 6 && i <= 8) continue;
    const x = (i - (n - 1) * 0.5) * 0.56;
    b.profile(
      x,
      0.32,
      0,
      [
        [0, 0.134],
        [0.08, 0.134],
        [0.11, 0.102],
        [0.17, 0.074],
        [0.55, 0.064],
        [0.58, 0.093],
        [0.64, 0.093],
        [0.72, 0.137],
      ],
      stone,
      8,
    );
    if (i !== n - 1 && !(broken && i === 5)) b.arch(x + 0.28, 0.81, 0, 0.55, 0.278, 0.061, stone, 6);
    const h = 1.142 + r() * 0.018;
    b.box(x, h, 0, 0.565, 0.182, 0.336, stone, 0.02);
    b.box(x, h + 0.108, 0, 0.564, 0.074, 0.4, chalk, 0.013);
  }
  return b.group('Carved rail', mat);
}

function gonfalon(mat, tone) {
  const b = new Kit();
  const w = 1.72,
    h = 4.8;
  b.sheet('banner', [1, 1, 1, tone], 42, 48, (u, v) => {
    const rag =
      0.026 * Math.sin(123 * u) + 0.047 * Math.sin(43 * u) + 0.085 * Math.max(0, Math.sin(49 * u)) ** 19;
    const end = (Math.abs(u - 0.5) * 1.63 + rag) * (1 - v) ** 5;
    return [
      (u - 0.5) * w,
      v * h + end,
      0.11 * Math.sin(18 * u + 0.56 * v) + 0.033 * Math.sin(39 * u - 3 * v) + 0.145 * (1 - v) ** 3,
      u,
      Math.pow(v, 0.77),
    ];
  });
  b.cyl(0, h + 0.04, 0, 0.043, 0.043, w + 0.48, bronze, 12, [0, 0, PI / 2]);
  for (const s of [-1, 1]) {
    b.jewel(s * (w * 0.5 + 0.24), h + 0.04, 0, 0.097, gold, 1.26);
    b.pipe(
      [
        [s * 0.81, 4.8, -0.1],
        [s * 0.76, 5.2, -0.26],
        [s * 0.38, 5.5, -0.95],
      ],
      0.026,
      bronze,
      6,
    );
  }
  b.pipe(
    [
      [0, h, 0],
      [0, h + 0.08, -0.48],
      [0, h + 0.08, -1.26],
    ],
    0.057,
    bronze,
    5,
  );
  b.jewel(0, h + 0.027, 0.065, 0.092, gold);
  return b.group('Embroidered standard', mat);
}

function vault(mat) {
  const b = new Kit();
  for (const side of [-1, 1]) {
    for (const front of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 18; ++i) {
        const t = i / 18;
        pts.push([
          side * 10.42 * (1 - t),
          10.55 + 7.65 * Math.sqrt(t) * (1.05 - 0.05 * t),
          front * 3.85 * (1 - t),
        ]);
      }
      b.pipe(pts, 0.156, stone, 18, 8);
    }
  }
  b.arch(0, 10.56, -3.85, 20.84, 7.74, 0.239, ash, 25);
  b.box(0, 19.6, 0, 24, 0.6, 7.72, jet);
  for (const s of [-1, 1]) {
    b.sheet('solid', ash, 24, 14, (u, v) => {
      const f = s === 1 ? u : 1 - u;
      const dx = 10.47 * f,
        dz = 7.7 * (v - 0.5);
      const shoulder = 7.46 * Math.sqrt(1 - f);
      const crown = 0.9 * (1 - Math.abs(dz) / 3.85) * (1 - f);
      return [s * dx, 11.02 + shoulder + crown, dz];
    });
  }
  b.cyl(0, 18.2, 0, 0.33, 0.5, 0.29, bronze, 10);
  b.box(0, 18.45, 0, 0.37, 0.37, 7.7, stone);
  return b.group('Rib vault', mat);
}

// The west portal is visible from the reverse angle. It is built in the local
// XY plane of the wall, so that the door fittings also appear in reflections.
function westPortal(b) {
  const oak = [0.27, 0.131, 0.073, 0],
    backing = [0.113, 0.062, 0.04, 0];
  const spring = 4.38,
    peak = 3.12;
  const springOffset = (peak * peak - 2.25 * 2.25) / 4.5;
  const radius = springOffset + 2.25;
  for (let j = 0; j < 22; ++j) {
    const x = ((j - 10.5) * 4.5) / 22;
    const h = spring + Math.sqrt(Math.max(0, radius * radius - (Math.abs(x) + springOffset) ** 2));
    b.box(x, h / 2, 0.61, 0.201, h, 0.31, j % 3 === 0 ? backing : oak, 0.014);
  }
  for (const sign of [-1, 1]) {
    for (const [x, r, z, c] of [
      [2.25, 0.12, 0.78, bronze],
      [2.51, 0.235, 0.67, ash],
      [2.75, 0.11, 0.73, chalk],
      [2.93, 0.14, 0.35, stone],
    ]) {
      b.cyl(sign * x, spring * 0.5, z, r, r, spring, c, 12);
      b.cyl(sign * x, 0.21, z, r + 0.09, r + 0.07, 0.421, c, 12);
      b.cyl(sign * x, spring - 0.14, z, r + 0.02, r + 0.104, 0.31, c, 12);
      b.ring(sign * x, spring - 0.217, z, r + 0.077, 0.022, bronze);
    }
    b.box(sign * 0.059, 3.67, 0.786, 0.115, 7.36, 0.081, bronze, 0.009);
    for (let j = 0; j < 5; j++) {
      const y = 0.41 + j * 1.14;
      b.box(sign * 1.19, y, 0.805, 2.13, 0.145, 0.089, iron, 0.018);
      for (let i = 0; i < 7; i++) b.jewel(sign * (0.25 + i * 0.307), y, 0.857, 0.036, bronze);
      for (const k of [-1, 1]) {
        b.pipe(
          [
            [sign * 1.93, y, 0.831],
            [sign * 1.42, y + k * 0.145, 0.83],
            [sign * 1.24, y + k * 0.34, 0.834],
            [sign * 1.07, y + k * 0.28, 0.84],
          ],
          0.04,
          bronze,
          11,
        );
      }
    }
    b.cyl(sign * 0.45, 2.086, 0.86, 0.214, 0.19, 0.155, bronze, 16, [PI * 0.5, 0, 0]);
    b.ring(sign * 0.45, 1.94, 0.974, 0.177, 0.032, gold, true);
    b.jewel(sign * 0.45, 2.1, 0.97, 0.072, gold);
    b.box(sign * 3.44, 4.11, 0.206, 0.64, 8.22, 0.894, stone, 0.046);
    b.cyl(sign * 3.44, 8.77, 0.17, 0.38, 0.008, 1.34, bronze, 8);
    b.box(sign * 3.44, 0.344, 0.212, 0.98, 0.705, 1.13, ash, 0.033);
  }
  b.arch(0, spring, 0.78, 4.5, peak, 0.128, bronze, 20);
  b.arch(0, spring, 0.67, 5.02, 3.52, 0.253, ash, 20);
  b.arch(0, spring, 0.73, 5.49, 3.87, 0.115, chalk, 20);
  b.arch(0, spring, 0.35, 5.92, 4.2, 0.18, stone, 20);
  const cy = 10.96;
  b.sheet('glass', [1, 1, 1, 1], 1, 1, (u, v) => [(u - 0.5) * 4.1, cy + (v - 0.5) * 4.1, 0.75]);
  for (const [r, s, c] of [
    [0.41, 0.07, bronze],
    [1.86, 0.08, jet],
    [2.02, 0.15, chalk],
    [2.26, 0.145, ash],
  ]) {
    b.ring(0, cy, 0.83, r, s, c, true, 46);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    b.cyl(1.14 * Math.sin(a), cy + 1.14 * Math.cos(a), 0.87, 0.049, 0.056, 1.54, ash, 7, [0, 0, -a]);
    b.ring(
      1.46 * Math.sin(a + PI / 12),
      cy + 1.46 * Math.cos(a + PI / 12),
      0.85,
      0.37,
      0.046,
      stone,
      true,
      17,
    );
    b.jewel(2.14 * Math.sin(a), cy + 2.14 * Math.cos(a), 0.962, 0.121, bronze);
  }
}

export function buildNave(scene, mat) {
  const pier = column(mat),
    window = windowBay(mat),
    rails = [rail(mat, false), rail(mat, true)];
  const flags = [0, 1, 2].map((i) => gonfalon(mat, i));
  const vaultBay = vault(mat);
  for (let j = -3; j < 3; j++) place(scene, vaultBay, 0, 0, (j + 0.5) * bay);
  for (const side of [-1, 1]) {
    for (let j = -3; j <= 3; ++j) {
      const z = j * bay;
      place(scene, pier, side * 10.42, 0, z);
      if (j !== 3) {
        place(scene, window, side * 11.7, 0, z + bay * 0.5, (-side * PI) / 2);
        place(
          scene,
          rails[Number((j + 3 + (side === 1 ? 2 : 0)) % 3 === 0)],
          side * 10.76,
          0,
          z + bay * 0.5,
          (-side * PI) / 2,
        );
      }
      if ((j % 2 === 0 || j === 1) && !(j === 0 && side < 0)) {
        const tone = j === -2 ? (side < 0 ? 0 : 2) : j === 0 ? 1 : side < 0 ? 2 : 0;
        const turn = j === 0 ? 1.57 : 0.44;
        place(
          scene,
          flags[tone],
          side * 9.51,
          j === -2 ? 1.23 : j === 0 ? 3.94 : 2.53,
          z + (j === 0 ? 0 : 0.66),
          -side * turn,
        );
      }
    }
  }
  for (const s of [-1, 1]) {
    const standard = place(scene, flags[1], s * 6.94, 2.36, -19.04, -s * 0.18);
    standard.scale.setScalar(0.735);
    standard.updateMatrix();
  }
  // The other end of the nave remains visible when orbiting behind the seal.
  for (const side of [-1, 1]) {
    const b = new Kit();
    b.box(0, 9.9, -0.7, 24, 20.4, 1.18, ash);
    if (side < 0) {
      // Return walls, roof and paving close the deeper apse.
      for (const sign of [-1, 1]) {
        b.box(sign * 11.96, 9.91, 1.02, 0.56, 20.45, 2.16, ash);
        b.box(sign * 11.64, 1.98, 1, 0.38, 0.22, 2.12, chalk);
      }
      b.box(0, 19.6, 1, 24.4, 0.6, 2.21, jet);
      b.box(0, -0.108, 0.51, 24, 0.21, 1.14, ash);
    }
    for (let j = -3; j <= 3; j++) {
      if (side > 0 && Math.abs(j) <= 1) continue;
      const x = j * 3.33;
      b.cyl(x - 1.62, 6.5, 0.25, 0.27, 0.19, 13, stone, 10);
      b.arch(x, 6.95, 0.22, 3.12, 3.57, 0.143, stone);
      b.arch(x, 6.95, 0.16, 2.73, 3.24, 0.054, bronze);
      b.box(x, 3.3, 0.01, 2.76, 6.9, 0.17, jet);
      b.box(x, 6.88, 0.07, 2.84, 0.16, 0.46, stone, 0.02);
    }
    b.box(0, 11.6, 0, 23.8, 0.31, 0.86, chalk, 0.04);
    for (const x of [-9, -5.8, 5.8, 9]) b.cyl(x, 6, 0.41, 0.56, 0.45, 12, stone, 14);
    if (side > 0) westPortal(b);
    place(
      scene,
      b.group(side > 0 ? 'Great west door' : 'Chancel wall', mat),
      0,
      0,
      side * (side > 0 ? 23.1 : 25.1),
      side > 0 ? PI : 0,
    );
    for (let j = -2; j <= 2; j++)
      if (side < 0 || Math.abs(j) > 1)
        place(
          scene,
          flags[(j + 4) % 3],
          j * 3.33,
          side > 0 ? 2.23 : 5.9,
          side * (side > 0 ? 22.36 : 24.4),
          side > 0 ? PI : 0,
        );
  }
}
