// Original low-poly relics. One indexed, vertex-painted primitive per character.
// Origin at the centre of the closed hand. +Y follows the thumb, +Z faces the viewer.
import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Document, NodeIO } from '@gltf-transform/core';
import { chain } from './hands.mjs';

const grips = {
  vesper: {
    bare: true,
    center: [225, 474, 33],
    thumb: [
      [221, 515, 47],
      [214, 491, 60],
      [209, 479, 66],
      [206, 466, 69],
    ],
    z: [62, 42, 24, 6],
    x: [253, 249, 238, 225],
    y: [480, 455, 440, 425],
  },
  hero: {
    center: [215, 497.578, 48.539],
    r: 20,
    thumb: [
      [209, 532, 57],
      [201, 516, 56],
      [195, 504, 58],
      [191, 493, 61],
    ],
    paths: {
      Index: [
        [224, 511, 67],
        [221, 490, 68],
        [219, 479, 68],
        [217, 468, 67],
      ],
      Middle: [
        [239, 508, 56],
        [237, 484, 56],
        [234, 470, 57],
        [233, 458, 58],
      ],
      Ring: [
        [246, 508, 44],
        [247, 486, 44],
        [246, 472, 44],
        [245, 461, 44],
      ],
      Little: [
        [250, 510, 31],
        [253, 492, 29],
        [254, 481, 28],
        [255, 473, 27],
      ],
    },
  },
  guard: {
    center: [277, 463, 57],
    r: 27,
    thumb: [
      [266, 507, 74],
      [261, 489, 83],
      [258, 472, 90],
      [257, 457, 94],
    ],
    z: [91, 71, 51, 31],
    x: [310, 300, 285, 270],
    y: [472, 443, 420, 409],
  },
  knight: {
    center: [226, 438, 47],
    r: 21,
    thumb: [
      [220, 480, 57],
      [215, 461, 67],
      [211, 446, 72],
      [208, 434, 73],
    ],
    z: [71, 55, 38, 23],
    x: [246, 245, 239, 227],
    y: [453, 430, 410, 399],
  },
  king: {
    center: [230, 451, 55],
    r: 24,
    thumb: [
      [225, 494, 61],
      [220, 473, 69],
      [216, 456, 74],
      [214, 443, 77],
    ],
    z: [82, 67, 49, 30],
    x: [256, 256, 247, 236],
    y: [461, 433, 412, 401],
  },
};
const { sin, cos, PI } = Math;
const iron = 0x515463,
  steel = 0x99a6b7,
  silver = 0xe2e5e2,
  blue = 0x252c48,
  gold = 0xc48b46,
  light = 0xffdb89,
  brass = 0x926336,
  dark = 0x30252a;
function sculpt(role) {
  const pos = [],
    norm = [],
    paint = [];
  const noble = role === 'king',
    knight = role === 'knight' || role === 'hero',
    foot = role === 'vesper';
  const edge = noble ? light : knight ? silver : steel;
  const trim = noble ? gold : knight ? steel : brass;
  const metal = noble ? 0x694027 : knight ? blue : iron;
  const hide = foot ? 0x752d2c : noble ? 0x451e22 : knight ? 0x202840 : 0x392625;
  const rr = grips[role].r;
  function add(g, color, x = 0, y = 0, z = 0, spin = 0, roll = 0) {
    g.rotateZ(roll).translate(x, y, z).rotateY(spin);
    if (g.index) g = g.toNonIndexed();
    const a = g.attributes.position,
      b = g.attributes.normal,
      c = new T.Color(color);
    for (let i = 0; i < a.count; i += 3) {
      const A = new T.Vector3().fromBufferAttribute(a, i),
        B = new T.Vector3().fromBufferAttribute(a, i + 1),
        C = new T.Vector3().fromBufferAttribute(a, i + 2);
      if (B.sub(A).cross(C.sub(A)).lengthSq() < 0.00001) continue;
      for (let j = i; j < i + 3; j++) {
        const X = a.getX(j),
          Y = a.getY(j),
          Z = a.getZ(j);
        pos.push(X * 0.001, Y * 0.001, Z * 0.001);
        norm.push(b.getX(j), b.getY(j), b.getZ(j));
        const m = 0.91 + 0.06 * cos(0.23 * X + Y * 0.091) + 0.03 * sin(0.21 * Z + Y * 0.36);
        paint.push(c.r * m, c.g * m, c.b * m);
      }
    }
  }
  function lathe(points, col, segments = 12) {
    add(
      new T.LatheGeometry(
        points.map((p) => new T.Vector2(...p)),
        segments,
      ),
      col,
    );
  }
  function band(y, r, h, col) {
    lathe(
      [
        [r * 0.65, y - h],
        [r * 0.93, y - h],
        [r, y - h * 0.52],
        [r, y + h * 0.52],
        [r * 0.93, y + h],
        [r * 0.65, y + h],
      ],
      col,
    );
  }
  function relief(path, z, depth, col, bevel = 1.5, spin = 0) {
    const shape = new T.Shape(path.map((p) => new T.Vector2(...p)));
    add(
      new T.ExtrudeGeometry(shape, { depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 }),
      col,
      0,
      0,
      z - depth * 0.5,
      spin,
    );
  }
  function stud(x, y, z, r, col, spin = 0) {
    add(new T.IcosahedronGeometry(1, 0).scale(r, r, r * 0.74), col, x, y, z, spin);
  }
  function badge(y, z, r, gem) {
    for (const spin of [0, PI]) {
      add(new T.TorusGeometry(r * 0.83, r * 0.12, 5, 20), trim, 0, y, z, spin);
      for (let i = 0; i < 8; i++)
        stud(
          r * 0.84 * sin((i * PI) / 4),
          y + r * 0.84 * cos((i * PI) / 4),
          z + 2,
          r * 0.104,
          edge,
          spin,
        );
      stud(0, y, z, r * 0.62, gem, spin);
    }
  }
  const base = foot ? -108 : knight ? -165 : -178;
  const top = foot ? 124 : knight ? 149 : noble ? 860 : 604;
  lathe(
    [
      [0, base - 1],
      [rr, base],
      [rr, top],
      [0, top + 1],
    ],
    hide,
  );
  // Twisted leather seam, fading into the caps.
  const stop = foot ? 100 : knight ? 120 : 152;
  const turns = Math.round((stop - base) / 20);
  const seam = new T.CatmullRomCurve3(
    Array.from(
      { length: turns * 8 + 1 },
      (_, i) =>
        new T.Vector3(
          rr * cos((i * PI) / 4),
          base + ((stop - base) * i) / (turns * 8),
          rr * sin((i * PI) / 4),
        ),
    ),
  );
  add(new T.TubeGeometry(seam, turns * 10, 1.8, 4), foot ? 0xaf5940 : 0x694337);
  for (const y of [base, stop]) {
    band(y, rr + 6, 8, trim);
    band(y - 10, rr + 3, 2, edge);
    band(y + 10, rr + 3, 2, edge);
  }
  lathe(
    [
      [0, base - 72],
      [13, base - 69],
      [35, base - 47],
      [36, base - 29],
      [21, base - 12],
      [0, base],
    ],
    metal,
    8,
  );
  band(base - 38, 37, 4, trim);
  band(base - 62, 24, 3, edge);
  if (knight || noble) badge(base - 37, 34, 16, noble ? 0xec7731 : 0x4f95da);
  if (foot || knight) {
    const y = top;
    for (const s of [-1, 1]) {
      const guard = foot
        ? [
            [0, -18],
            [78, -11],
            [123, -32],
            [140, -21],
            [123, 2],
            [58, 14],
            [0, 24],
          ]
        : [
            [0, -28],
            [83, -11],
            [153, 19],
            [206, 71],
            [181, 25],
            [113, -14],
            [147, -15],
            [97, -37],
            [58, -26],
            [0, -49],
          ];
      relief(
        guard.map(([x, v]) => [s * x, y + v]),
        0,
        32,
        metal,
        4,
      );
      const inset = foot
        ? [
            [33, 1],
            [103, -8],
            [129, -23],
            [118, -6],
            [84, 2],
            [44, 6],
          ]
        : [
            [27, -7],
            [92, 1],
            [185, 53],
            [139, 13],
            [65, -12],
            [97, -24],
            [63, -19],
            [31, -26],
          ];
      for (const f of [0, PI])
        relief(
          inset.map(([x, v]) => [s * x, y + v]),
          20,
          2,
          trim,
          0.8,
          f,
        );
      for (const f of [0, PI]) stud(s * (foot ? 119 : 109), y - (foot ? 16 : 19), 21, 6, edge, f);
    }
    // Explicit bevel strips keep the nicks and central ridge sharp from either side.
    const rows = foot
      ? [
          [0, -39, 39],
          [115, -47, 44],
          [122, -35, 44],
          [134, -47, 44],
          [353, -53, 46],
          [360, -44, 46],
          [371, -51, 46],
          [525, -53, 52],
          [532, -43, 52],
          [545, -52, 52],
          [586, -46, 52],
          [643, -24, 50],
          [710, 45, 46],
        ]
      : [
          [0, -56, 56],
          [95, -51, 51],
          [119, -38, 38],
          [146, -42, 42],
          [809, -27, 27],
          [928, -21, 21],
          [1062, -0.7, 0.7],
        ];
    const cross = [-1, -0.74, -0.21, 0, 0.21, 0.74, 1];
    const thick = [0, 7, 13, 10, 13, 7, 0];
    for (const f of [1, -1])
      for (let i = 1; i < rows.length; i++)
        for (let k = 0; k < 6; k++) {
          const p = (i, k) => {
            const [h, a, b] = rows[i];
            return [(a + b + (b - a) * cross[k]) * 0.5, h + y, f * thick[k] * Math.min(1, (b - a) / 49)];
          };
          const tri = [p(i - 1, k), p(i - 1, k + 1), p(i, k + 1), p(i, k + 1), p(i, k), p(i - 1, k)];
          const g = new T.BufferGeometry().setAttribute(
            'position',
            new T.Float32BufferAttribute((f === 1 ? tri : tri.reverse()).flat(), 3),
          );
          g.computeVertexNormals();
          add(
            g,
            k === 0 || k === 5
              ? knight
                ? silver
                : 0xb3afaa
              : k === 2 || k === 3
                ? metal
                : knight
                  ? 0x91a2c1
                  : 0x7a716b,
          );
        }
    relief(
      [
        [0, y - 58],
        [47, y],
        [0, y + (knight ? 125 : 62)],
        [-47, y],
      ],
      0,
      43,
      trim,
      2,
    );
    if (knight)
      for (const f of [0, PI])
        for (const v of [140, 179, 219, 680])
          relief(
            [
              [0, y + v],
              [-5, y + v + 12],
              [0, y + v + 32],
              [5, y + v + 12],
            ],
            13,
            1,
            light,
            0.4,
            f,
          );
    badge(y, 24, 32, knight ? 0x4185e5 : iron);
  } else {
    lathe(
      [
        [21, 149],
        [30, 184],
        [25, 240],
        [23, top - 110],
        [41, top - 40],
        [31, top + 83],
        [0, top + 103],
      ],
      metal,
      10,
    );
    for (const y of [186, 202, top - 139, top - 120, top - 80]) band(y, 32, 6, trim);
    for (let i = 0; i < 8; i++) stud(0, 186, 32, 5, edge, (i * PI) / 4);
    if (!noble) {
      for (let i = 0; i < 7; i++) {
        const spin = (i * PI * 2) / 7;
        const flange = [
          [28, 513],
          [61, 535],
          [111, 604],
          [111, 673],
          [62, 742],
          [28, 756],
        ];
        relief(flange, 0, 18, iron, 3, spin);
        relief(
          [
            [64, 547],
            [115, 606],
            [115, 669],
            [64, 730],
            [95, 657],
            [95, 618],
          ],
          0,
          20,
          steel,
          1.5,
          spin,
        );
        for (const f of [-1, 1])
          relief(
            [
              [42, 569],
              [74, 630],
              [42, 707],
              [55, 641],
            ],
            12 * f,
            2,
            brass,
            0.6,
            spin,
          );
        stud(0, 635, 114, 8, brass, spin + PI / 2);
      }
      lathe(
        [
          [25, 670],
          [35, 740],
          [25, 775],
          [0, 816],
        ],
        iron,
        7,
      );
      for (const y of [524, 749, 765]) band(y, 46, 6, trim);
    } else {
      const cy = 884;
      lathe(
        [
          [27, 847],
          [43, 951],
          [23, 1020],
          [0, 1130],
        ],
        gold,
        8,
      );
      band(1008, 38, 9, light);
      for (const s of [-1, 1]) {
        const motif = (path, z, depth, col, b, spin = 0) =>
          relief(
            path.map(([x, y]) => [s * x, cy + y]),
            z,
            depth,
            col,
            b,
            spin,
          );
        motif(
          [
            [0, -75],
            [102, -46],
            [166, -69],
            [222, -171],
            [231, -250],
            [277, -179],
            [308, -68],
            [307, 66],
            [263, 181],
            [214, 241],
            [216, 173],
            [175, 89],
            [99, 51],
            [0, 83],
          ],
          0,
          37,
          metal,
          4,
        );
        motif(
          [
            [224, -222],
            [277, -155],
            [314, -63],
            [313, 65],
            [272, 178],
            [221, 225],
            [256, 121],
            [271, 12],
            [263, -87],
          ],
          0,
          21,
          light,
          3,
        );
        for (const f of [0, PI]) {
          motif(
            [
              [34, -13],
              [181, -66],
              [212, -143],
              [238, -128],
              [259, -30],
              [253, 85],
              [213, 151],
              [170, 79],
              [34, 13],
              [181, 46],
              [227, 100],
              [237, 9],
              [222, -51],
              [168, -33],
            ],
            23,
            3,
            gold,
            1.4,
            f,
          );
          motif(
            [
              [76, 0],
              [192, -21],
              [222, 2],
              [192, 26],
            ],
            24,
            4,
            light,
            1,
            f,
          );
          for (const y of [-60, 0, 60]) stud(s * 249, cy + y, 26, 7, light, f);
        }
      }
      for (const f of [0, PI])
        for (let i = 0; i < 16; i++) {
          const a = (i * PI) / 8;
          const ray = [
            [-10, 45],
            [0, i % 2 ? 87 : 128],
            [10, 45],
          ];
          relief(
            ray.map(([x, y]) => [x * cos(a) - y * sin(a), cy + y * cos(a) + x * sin(a)]),
            37,
            5,
            light,
            0.8,
            f,
          );
        }
      badge(cy, 44, 64, 0xf56918);
    }
  }
  const g = new T.BufferGeometry();
  for (const [name, array] of Object.entries({ position: pos, normal: norm, color: paint }))
    g.setAttribute(name, new T.Float32BufferAttribute(array, 3));
  return mergeVertices(g, 0.000002);
}

export function relic(doc, role, g) {
  const buffer = doc.getRoot().listBuffers()[0] || doc.createBuffer();
  const attr = (type, data) => doc.createAccessor().setBuffer(buffer).setType(type).setArray(data);
  const part = doc
    .createPrimitive()
    .setMaterial(doc.createMaterial('Patina').setMetallicFactor(0.71).setRoughnessFactor(0.39));
  for (const [name, source] of Object.entries({
    POSITION: 'position',
    NORMAL: 'normal',
    COLOR_0: 'color',
  }))
    part.setAttribute(name, attr('VEC3', g.attributes[source].array));
  part.setIndices(attr('SCALAR', g.index.array));
  return doc.createNode('Insignia').setMesh(doc.createMesh(role + ' relic').addPrimitive(part));
}
export async function forge(role) {
  if (!grips[role] || grips[role].bare) return;
  const g = sculpt(role),
    doc = new Document();
  doc.createScene().addChild(relic(doc, role, g));
  await new NodeIO().write('art/' + role + '/weapon.glb', doc);
  return g;
}

// Static finger fit only. All existing wrist and locomotion keys are retained.
// Source scans use different gauntlets. Blend near adjacent digits on welded surfaces.
export const gripRegion = (role) =>
  grips[role]
    ? (x, y) =>
        x > (grips[role].center[0] - 43) / 1000 &&
        y > (role === 'hero' ? 0.436 : 0.365) &&
        y < (grips[role].thumb[0][1] + 36) / 1000
    : null;
export function fitRelic(doc, role, g, limb, pivot) {
  if (!g && !grips[role]?.bare) return;
  const fit = grips[role],
    {
      center: [cx, cy, cz],
    } = fit;
  if (limb.sign < 0 && g) {
    const sock = relic(doc, role, g);
    const at = [-cx, cy, cz].map((v, i) => v * 0.00196 - limb.hand.origin[i]);
    sock.setTranslation(at).setRotation(
      new T.Quaternion()
        .setFromEuler(
          new T.Euler(role === 'hero' ? 1.715 : 1.73, role === 'hero' ? 0.652 : -0.1, 0.025, 'YXZ'),
        )
        .multiply(
          new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), role === 'king' ? 1.32 : 1.12),
        )
        .toArray(),
    );
    limb.hand.bone.addChild(sock);
  }
  const paths = { Thumb: fit.thumb, ...fit.paths };
  if (!fit.paths)
    for (const [i, finger] of ['Index', 'Middle', 'Ring', 'Little'].entries())
      paths[finger] = fit.y.map((y, k) => [fit.x[k], y + (i === 3 ? 3 * k : 0), fit.z[i]]);
  const digits = Object.keys(paths).map((name, i) => {
    const d = chain(name, limb, pivot, paths);
    // The hero's finger roots form a diagonal line across the glove.
    // Fit each chain in that plane. Keep the thumb on its own opposition axis.
    const hero = role === 'hero',
      right = limb.sign < 0;
    const curl = fit.bare
      ? [0, 0, 0]
      : !hero
        ? i === 0
          ? [-0.09, -0.39, -0.47]
          : [0.2, 0.55, 0.78]
        : !right
          ? i === 0
            ? [0.04, 0.12, 0.13]
            : [-0.12, -0.29, -0.16]
          : [
              [-0.078, -0.089, -0.408],
              [-0.117, 0.733, 0.585],
              [0.394, 0.624, 0.727],
              [0.445, 0.77, 0.733],
              [0.213, 1.024, 0.608],
            ][i];
    const tilt = hero && i > 0 ? 0.534 * (right ? 1 : -1) : 0;
    const axis = new T.Vector3(Math.sin(tilt), 0, Math.cos(tilt));
    d.joints.forEach(({ bone }, k) => {
      const q = new T.Quaternion().setFromAxisAngle(axis, curl[k]);
      if (!i && !fit.bare)
        q.premultiply(
          new T.Quaternion().setFromAxisAngle(
            new T.Vector3(1, 0, 0),
            hero && right ? [0.291, 0.248, 0.128][k] : 0.13,
          ),
        );
      bone.setRotation(q.toArray());
    });
    return d;
  });
  limb.digits = digits;
  const p = new T.Vector3(),
    near = new T.Vector3();
  return (inf, x, y, z) => {
    p.set(x * 1000, y * 1000, z * 1000);
    const nearest = digits
      .map((d) => {
        let dist = Infinity;
        for (let k = 0; k < 3; k++) {
          new T.Line3(d.path[k], d.path[k + 1]).closestPointToPoint(p, true, near);
          dist = Math.min(dist, p.distanceTo(near));
        }
        return { d, dist };
      })
      .sort((a, b) => a.dist - b.dist);
    const blend = 0.5 * Math.max(0, 1 - (nearest[1].dist - nearest[0].dist) / 8);
    const weights = new Map();
    for (let i = 0; i < 2; i++) {
      let w = i ? blend : 1 - blend;
      const { joints, cuts } = nearest[i].d;
      for (let j = 0; j < 4; j++) {
        const id = j ? joints[j - 1].id : limb.hand.id;
        const fraction = j === 3 ? 1 : T.MathUtils.smoothstep(-cuts[j](p), j ? -7 : -11, j ? 7 : 11);
        if (w * fraction > 0) weights.set(id, (weights.get(id) || 0) + w * fraction);
        w *= 1 - fraction;
      }
    }
    inf.push(...weights);
  };
}
