import * as T from 'three';
import { COUNT, CONTACT } from './encounter.js';

// Sample the visible edge in Insignia space. Guard also carries a shield.
const edges = {
  guard: [0.51, 0.77],
  knight: [0.48, 1.19],
  king: [0.7, 1.07],
  hero: [0.29, 1.25],
};
// Sample on the simulation clock. Eased contacts are much faster than the lead-in.
// Keep the ribbon briefly after contact, without following the hand back to idle.
export function createTrails() {
  const samples = 32;
  const history = Array.from({ length: COUNT }, () => []);
  const geometry = new T.BufferGeometry();
  const position = new T.BufferAttribute(new Float32Array(COUNT * samples * 6), 3).setUsage(
    T.DynamicDrawUsage,
  );
  const uv = new T.BufferAttribute(new Float32Array(COUNT * samples * 4), 2).setUsage(
    T.DynamicDrawUsage,
  );
  const indices = new T.BufferAttribute(new Uint16Array(COUNT * samples * 6), 1).setUsage(
    T.DynamicDrawUsage,
  );
  geometry.setAttribute('position', position);
  geometry.setAttribute('uv', uv);
  const tint = new T.BufferAttribute(new Float32Array(COUNT * samples * 6), 3).setUsage(
    T.DynamicDrawUsage,
  );
  geometry.setAttribute('tint', tint);
  geometry.setIndex(indices);
  const material = new T.ShaderMaterial({
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec3 tint;
      varying vec3 hue;
      varying vec2 st;
      void main(){
        hue=tint;
        st=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 hue;
      varying vec2 st;
      void main(){
        float t=st.x,f=st.y;
        float tail=1.-t;
        float flow=f+.033*sin(t*6.4)+tail*(.022*sin(23.*t+9.*f)+.009*sin(56.*t-10.*f));
        float outer=flow-.865;
        float edge=exp(-abs(outer)*94.);
        float thread=exp(-abs(f-.964+.092*tail*tail)*157.);
        float fine=exp(-103.*abs(flow-.52-.15*tail))+.48*exp(-114.*abs(flow-.34-.21*tail));
        float filament=max(0.,.51+.27*sin(68.*flow+4.*t)+.13*sin(245.*flow-13.*t)+.22*cos(31.*flow+8.*t));
        float streak=filament*filament*filament;
        float feather=smoothstep(.16,.79,f)*(1.-smoothstep(.87,1.,f));
        float fade=t*t*(.67+.33*t);
        vec3 light=hue*(.094+.53*streak+.48*exp(-abs(outer)*15.))*feather;
        light+=hue*(2.9*edge+.68*fine+.71*thread)+sqrt(hue)*(edge+.22*thread)*t*2.1;
        gl_FragColor=vec4(light*fade,1.);
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const temp = new T.Vector3();
  let vertex = 0,
    index = 0;
  const hues = {
    hero: [3.19, 1.19, 0.084],
    ember: [4.2, 0.39, 0.025],
    sun: [4.6, 2.18, 0.41],
    guard: [1.04, 0.37, 0.072],
    king: [1.31, 0.37, 0.067],
    knight: [0.11, 0.36, 1.04],
  };
  // Draw at a fixed temporal spacing. Rapid body turns can cover a large
  // arc between two rendered frames, particularly on the heavy characters.
  const inner = new T.Vector3(),
    outer = new T.Vector3(),
    tangent = new T.Vector3();
  function interpolate(out, key, p, a, b, q, u) {
    const span = b.t - a.t,
      inv = 1 - u;
    out.lerpVectors(a[key], b[key], u * u * (3 - 2 * u));
    out.addScaledVector(tangent.subVectors(b[key], p[key]), (span * u * inv * inv) / (b.t - p.t));
    out.addScaledVector(tangent.subVectors(q[key], a[key]), (-span * u * u * inv) / (q.t - a.t));
  }
  function sample(id, strike, world, role, now, combo, move) {
    const list = history[id];
    const hero = role === 'hero';
    const lifetime = hero ? (combo >= 2 ? 0.145 : 0.124) : 0.134;
    const last = list.at(-1);
    if (last && (last.move !== move || now < last.t || now - last.t > lifetime || strike < last.strike))
      list.length = 0;
    if (!edges[role] || strike < 0 || (hero && combo === 5)) {
      list.length = 0;
      return;
    }
    const active = strike >= CONTACT - 0.303 && strike < CONTACT + 0.29;
    if (active && (!list.length || now > last.t)) {
      list.push({
        t: now,
        strike,
        move,
        a: new T.Vector3(0, edges[role][0], 0).applyMatrix4(world),
        b: new T.Vector3(0, edges[role][1], 0).applyMatrix4(world),
      });
    }
    while (list.length > samples || (list.length > 2 && list[1].t < now - lifetime)) list.shift();
    if (list.length < 2) return;
    const t = list.at(-1).t;
    const fade =
      T.MathUtils.smoothstep(strike, CONTACT - 0.287, CONTACT - 0.107) *
      (1 - T.MathUtils.smoothstep(now - t, 0.01, lifetime));
    const color = hero && combo === 4 ? hues.ember : hero && combo === 3 ? hues.sun : hues[role];
    const start = Math.max(list[0].t, now - lifetime);
    let sample = 0;
    for (let j = 0; j < samples; j++) {
      const when = T.MathUtils.lerp(start, t, j / (samples - 1));
      while (sample + 2 < list.length && list[sample + 1].t < when) sample++;
      const a = list[sample],
        b = list[sample + 1],
        u = (when - a.t) / (b.t - a.t);
      const prev = list[sample - 1] ?? a,
        next = list[sample + 2] ?? b;
      interpolate(inner, 'a', prev, a, b, next, u);
      interpolate(outer, 'b', prev, a, b, next, u);
      const w = Math.max(0, 1 - (now - when) / lifetime);
      for (let i = 0; i < 2; i++) {
        temp.lerpVectors(inner, outer, 0.69 + (i - 0.69) * (0.27 + 0.73 * Math.sqrt(w)));
        position.setXYZ(vertex + i, temp.x, temp.y, temp.z);
        tint.setXYZ(vertex + i, ...color);
        uv.setXY(vertex + i, w * fade * T.MathUtils.smoothstep(when, list[0].t, list[0].t + 0.026), i);
      }
      if (j) {
        indices.array.set([vertex - 2, vertex - 1, vertex, vertex, vertex - 1, vertex + 1], index);
        index += 6;
      }
      vertex += 2;
    }
  }
  return {
    mesh,
    sample,
    clear() {
      history.forEach((list) => (list.length = 0));
    },
    begin() {
      index = vertex = 0;
    },
    end() {
      mesh.visible = index > 0;
      if (index) {
        geometry.setDrawRange(0, index);
        for (const attr of [position, uv, indices, tint]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, attr === indices ? index : vertex * attr.itemSize);
          attr.needsUpdate = true;
        }
      }
    },
  };
}
