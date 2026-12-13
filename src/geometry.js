import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const PI = Math.PI,
  TAU = 2 * PI;
export const V = (x, y, z) => new T.Vector3(x, y, z);
export function pavingGrid(small) {
  const geo = new T.PlaneGeometry(23.54, 48.5, small ? 140 : 270, small ? 285 : 560);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -1);
  return geo;
}
export function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export const stone = [1, 1, 1, 0],
  jet = [0.35, 0.37, 0.45, 0],
  ash = [0.74, 0.76, 0.8, 0],
  chalk = [1.36, 1.3, 1.21, 0],
  gold = [0.98, 0.53, 0.155, 1],
  bronze = [0.46, 0.23, 0.06, 1],
  wax = [0.87, 0.61, 0.36, 2],
  iron = [0.135, 0.124, 0.103, 1];

const mat = new T.Matrix4(),
  rot = new T.Euler(),
  q = new T.Quaternion();
const nm = new T.Matrix3(),
  point = V(),
  dir = V();
const box = new T.BoxGeometry();
const cache = new Map();
function cached(id, make) {
  if (!cache.has(id)) cache.set(id, make());
  return cache.get(id);
}

// Architecture is meshed by bay, not per ornament. Identical bays share buffers.
export class Kit {
  constructor() {
    this.parts = new Map();
  }
  add(geo, x = 0, y = 0, z = 0, tint = stone, r = [0, 0, 0], s = [1, 1, 1], kind = 'solid') {
    let batch = this.parts.get(kind);
    if (!batch) {
      batch = { p: [], n: [], t: [], paint: [], i: [] };
      this.parts.set(kind, batch);
    }
    const { p, n, t, paint, i } = batch;
    mat.compose(point.set(x, y, z), q.setFromEuler(rot.set(...r)), dir.set(...s));
    nm.getNormalMatrix(mat);
    const base = p.length / 3;
    const { position, normal, uv } = geo.attributes;
    for (let j = 0; j < position.count; ++j) {
      point.fromBufferAttribute(position, j).applyMatrix4(mat);
      dir.fromBufferAttribute(normal, j).applyNormalMatrix(nm);
      p.push(point.x, point.y, point.z);
      n.push(dir.x, dir.y, dir.z);
      t.push(uv ? uv.getX(j) : 0, uv ? uv.getY(j) : 0);
      paint.push(tint[0], tint[1], tint[2], tint[3]);
    }
    if (geo.index) for (const j of geo.index.array) i.push(base + j);
    else for (let j = 0; j < position.count; ++j) i.push(base + j);
  }
  box(x, y, z, w, h, d, c = stone, b = 0, r) {
    if (!b) this.add(box, x, y, z, c, r, [w, h, d]);
    else
      this.add(
        cached([w, h, d, b].join(','), () => new RoundedBoxGeometry(w, h, d, 1, b)),
        x,
        y,
        z,
        c,
        r,
      );
  }
  cyl(x, y, z, base, top, h, c = stone, seg = 12, r, open = false) {
    const scale = Math.max(base, top);
    const key = 'c' + [base / scale, top / scale, seg, open].join(',');
    const geo = cached(key, () => new T.CylinderGeometry(top / scale, base / scale, 1, seg, 1, open));
    this.add(geo, x, y, z, c, r, [scale, h, scale]);
  }
  ring(x, y, z, r, t, c = gold, vertical = false, seg = 24) {
    const id = 'r' + [r, t, seg].join(',');
    this.add(
      cached(id, () => new T.TorusGeometry(r, t, 5, seg)),
      x,
      y,
      z,
      c,
      vertical ? undefined : [PI * 0.5, 0, 0],
    );
  }
  jewel(x, y, z, r, c = gold, ratio = 1) {
    this.add(
      cached('j', () => new T.SphereGeometry(1, 8, 6)),
      x,
      y,
      z,
      c,
      undefined,
      [r, r * ratio, r],
    );
  }
  // A profile consists of [height, radius] pairs.
  profile(x, y, z, profile, c = stone, seg = 16) {
    const key = 'p' + profile.join(',') + ',' + seg;
    this.add(
      cached(
        key,
        () =>
          new T.LatheGeometry(
            profile.map(([a, b]) => new T.Vector2(b, a)),
            seg,
          ),
      ),
      x,
      y,
      z,
      c,
    );
  }
  pipe(points, r, c = stone, seg = 12, radial = 6) {
    const curve = new T.CatmullRomCurve3(points.map((p) => V(...p)));
    this.add(new T.TubeGeometry(curve, seg, r, radial, false), 0, 0, 0, c);
  }
  arch(x, y, z, w, h, r, c = stone, seg = 14) {
    const a = w * 0.5,
      offset = (h * h - a * a) / (2 * a),
      radius = a + offset;
    for (const sign of [-1, 1]) {
      const pts = [];
      for (let k = 0; k <= seg; k++) {
        const t = (Math.acos(offset / radius) * k) / seg;
        pts.push([x + sign * (Math.cos(t) * radius - offset), y + radius * Math.sin(t), z]);
      }
      this.pipe(pts, r, c, seg);
    }
  }
  // Parametric sheets keep their own UVs, including over the step nosings.
  sheet(kind, tint, nx, ny, sample) {
    const geo = new T.PlaneGeometry(1, 1, nx, ny);
    const { position, uv } = geo.attributes;
    for (let i = 0; i < position.count; ++i) {
      const [x, y, z, u, v] = sample(uv.getX(i), uv.getY(i), i);
      position.setXYZ(i, x, y, z);
      if (u !== undefined) uv.setXY(i, u, v);
    }
    geo.computeVertexNormals();
    this.add(geo, 0, 0, 0, tint, undefined, undefined, kind);
  }
  group(name, materials) {
    const group = new T.Group();
    group.name = name;
    for (const [kind, { p, n, t, paint, i }] of this.parts) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(t, 2));
      g.setAttribute('paint', new T.Float32BufferAttribute(paint, 4));
      g.setIndex(i);
      const m = new T.Mesh(g, materials[kind]);
      m.name = name + '/' + kind;
      if (kind === 'glass') m.layers.set(1);
      group.add(m);
    }
    this.parts.clear();
    return group;
  }
}
export function place(scene, template, x, y, z, heading = 0) {
  const g = template.clone();
  g.position.set(x, y, z);
  g.rotation.y = heading;
  g.updateMatrix();
  g.matrixAutoUpdate = false;
  scene.add(g);
  return g;
}
