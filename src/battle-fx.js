import * as T from 'three';
import { skills } from './spell-fx.js';
import { impactFX } from './impact-fx.js';
import light from './glsl/light.glsl';
const blend = {
  transparent: true,
  blending: T.AdditiveBlending,
  depthWrite: false,
  side: T.DoubleSide,
  forceSinglePass: true,
};
const marker = `
varying vec2 field;
uniform float radius,inner,arc,width,progress,impact,strength,kind,preview;
uniform vec3 hue;
void main(){
 float r=length(field);
 float a=abs(atan(field.x,field.y));
 float bound=max(r-radius,inner-r);
 if(arc<3.14)bound=max(bound,(a-arc)*r);
 if(kind==1.)bound=max(abs(field.x)-width,max(-field.y,field.y-radius));
 float outside=1.-smoothstep(.0,.062,bound);
 float aa=max(fwidth(bound),.007);
 float rim=1.-smoothstep(.01,.029+aa,abs(bound));
 float edge=exp(-abs(bound)*11.)+.56*exp(-abs(bound+.115)*72.);
 float d=kind==1.?field.y/radius:(r-inner)/max(.1,radius-inner);
 if(inner>0.)d=(r-inner)/max(1.,radius-inner);
 float sweep=exp(-abs(d-progress)*62.);
 float accent=pow(max(.0,cos(32.*a)),18.)*exp(-abs(bound+.2)*11.);
 float lines=.46+.23*noise2(field*3.)+.31*noise2(field*10.);
 float charge=.101+.21*progress+.22*pow(progress,5.);
 float beam=step(0.,impact)*exp(-impact*9.);
 float alpha=(1.-smoothstep(.04,.35,impact));
 vec3 tint=hue*(.92*rim+edge*.45+outside*(accent*.46+lines*charge+.38*sweep))*(.64+.5*progress);
 tint+=beam*outside*(vec3(1.25,.56,.16)*lines+hue*(.58+edge)*1.4);
 if(inner>0.)tint+=vec3(.85,.47,.092)*exp(-abs(r-inner+.29)*25.);
 // Dotted advance warning for the next area, solid for the imminent strike.
 float dots=smoothstep(-.32,.23,cos((field.x+field.y)*16.));
 vec3 outline=vec3(.52,.27,1.81)*(edge*.66+rim*(.51+.89*dots)+outside*.061);
 gl_FragColor=vec4(mix(tint,outline,preview)*strength*alpha,1.);
}`;
function seal(root) {
  const uniforms = {};
  for (const key of [
    'radius',
    'inner',
    'arc',
    'width',
    'progress',
    'impact',
    'strength',
    'kind',
    'preview',
  ])
    uniforms[key] = { value: 0 };
  uniforms.hue = { value: new T.Color() };
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      ...blend,
      uniforms,
      vertexShader: `varying vec2 field;
 void main(){field=vec2(position.x,-position.y)*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: light + marker,
    }),
  );
  mesh.layers.set(2);
  mesh.frustumCulled = false;
  root.add(mesh);
  return function update(h, t) {
    mesh.visible = !!h;
    if (!h) return;
    const boss = h.owner.role === 'boss',
      line = h.kind === 'line',
      age = t - h.at;
    const start = h.wake ?? h.born;
    const prog = T.MathUtils.clamp((t - start) / (h.at - start), 0, 1);
    uniforms.preview.value = h.wake ? 1 - T.MathUtils.smoothstep(t, h.wake - 0.057, h.wake + 0.043) : 0;
    const extent = (line ? h.length : h.radius) + 0.19;
    mesh.position.set(h.x, 0.04, h.z);
    mesh.rotation.set(-Math.PI / 2, h.yaw, 0, 'YXZ');
    mesh.scale.set(2 * (line ? h.width + 0.19 : extent), 2 * extent, 1);
    uniforms.inner.value = h.inner;
    uniforms.arc.value = h.arc;
    uniforms.radius.value = line ? h.length : h.radius;
    uniforms.width.value = h.width || 0;
    uniforms.progress.value = prog;
    uniforms.kind.value = Number(line);
    uniforms.impact.value = age;
    uniforms.strength.value = (boss ? 1.08 : 0.68) * T.MathUtils.smoothstep(t - h.born, 0, 0.096);
    uniforms.hue.value.setRGB(
      ...(h.kind === 'shot' ? [0.19, 1.47, 0.47] : h.inner ? [0.64, 0.064, 1.16] : [1.54, 0.04, 0.012]),
    );
  };
}
const pigment = {
  ward: [0.14, 0.78, 1.85],
  parry: [0.13, 1.23, 3.37],
  ember: [3.74, 0.54, 0.024],
  dash: [1.41, 0.61, 0.078],
  evade: [1.51, 1.16, 0.27],
  hurt: [1.86, 0.14, 0.03],
  ash: [0.33, 1.43, 3.32],
  spawn: [0.22, 0.86, 2.3],
  quake: [0.26, 1.25, 3.3],
  heal: [0.25, 1.27, 0.49],
  sun: [3.48, 1.37, 0.133],
  dawn: [3.15, 1.3, 0.15],
  open: [0.19, 0.83, 2.34],
};
function sparks(root, uniforms) {
  const count = 2600,
    geo = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
  const paint = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position', pos);
  geo.setAttribute('color', paint);
  const cloud = new T.Points(
    geo,
    new T.ShaderMaterial({
      ...blend,
      vertexColors: true,
      uniforms: { focal: uniforms.focal },
      vertexShader: `uniform float focal;varying vec3 hue;void main(){hue=color;vec4 p=modelViewMatrix*vec4(position,1.);
 gl_Position=projectionMatrix*p;gl_PointSize=clamp(focal*.127/max(-p.z,.3),1.,78.);}`,
      fragmentShader: `varying vec3 hue;void main(){vec2 p=gl_PointCoord-.5;
 float d=dot(p,p);gl_FragColor=vec4(hue*(3.4*exp(-d*143.)+.28*exp(-d*21.)),1.);}`,
    }),
  );
  cloud.frustumCulled = false;
  root.add(cloud);
  const rand = (i) => T.MathUtils.euclideanModulo(Math.sin(i * 287.83 + 34.9) * 8434.58, 1);
  const seed = Array.from({ length: 670 }, (_, i) => [
    rand(i),
    rand(i + 801),
    rand(i + 1800),
    rand(i + 2600),
  ]);
  return ({ effects, time }) => {
    let k = 0;
    for (const e of effects) {
      const color = pigment[e.kind];
      if (!color) continue;
      const a = time - e.time,
        up = ['ash', 'heal', 'open', 'spawn', 'dawn'].includes(e.kind),
        huge = e.kind === 'dawn' || e.kind === 'sun' || e.kind === 'quake',
        cone = e.kind === 'ember',
        shard = e.kind === 'parry',
        small = e.kind === 'dash' || e.kind === 'evade';
      const n = cone || shard ? 310 : huge ? 630 : e.kind === 'ash' ? 81 : up ? 184 : small ? 46 : 65;
      for (let i = 0; i < n && k < count; i++) {
        const [r, s, f, h] = seed[(i + Math.floor(e.time * 163)) % seed.length],
          angle = cone ? e.yaw + (r - 0.5) * 1.84 : r * 6.283;
        const t = a - f * (cone ? 0.16 : up ? 0.18 : 0.05),
          u = t / ((cone || shard ? 0.57 : huge || up ? 0.68 : 0.27) * (1 + h * 0.47));
        if (u <= 0 || u >= 1) continue;
        const q = cone
          ? 0.69 + (1.61 + s * 1.78) * T.MathUtils.smoothstep(t, -0.095, 0.366)
          : shard
            ? 0.63 + 3.5 * (s + 0.35) * t * 1.66
            : up
              ? (s - 0.27) * 0.99 * e.y
              : (huge ? 5.9 : 1) * (s + 0.26) * t * 3.04;
        const y = cone
          ? 0.17 + f * 0.42 + t * (h * 6.34) - t * t * 5.55
          : up
            ? f * 1.82 * e.y + t * 1.8
            : (huge ? 0.05 : small ? 0.24 : Math.min(e.y, 1.54)) +
              t * ((huge ? 10 : 6) * h - 1.7) -
              t * t * 7;
        if (y < 0.05) continue;
        const power = (1 - u) * (1 - u) * (0.62 + 1.32 * s);
        pos.setXYZ(k, e.x + q * Math.sin(angle), y, e.z + q * Math.cos(angle));
        paint.setXYZ(k++, color[0] * power, color[1] * power, color[2] * power);
      }
    }
    cloud.visible = !!k;
    geo.setDrawRange(0, k);
    pos.needsUpdate = paint.needsUpdate = true;
  };
}
export function fightFX(root, uniforms) {
  const group = new T.Group();
  root.add(group);
  const rings = Array.from({ length: 9 }, () => seal(group)),
    motes = sparks(group, uniforms),
    impacts = impactFX(group, uniforms),
    projected = new T.Vector3(),
    spells = skills(group);
  const foot = new T.Mesh(
    new T.RingGeometry(0.49, 0.502, 64),
    new T.MeshBasicMaterial({ ...blend, color: new T.Color(1.18, 0.68, 0.11) }),
  );
  foot.rotation.x = -Math.PI / 2;
  foot.layers.set(2);
  group.add(foot);
  group.visible = false;
  return (g, camera) => {
    group.visible = !!g;
    if (!g) return;
    const p = g.hero;
    foot.visible = g.mode === 'fight';
    foot.position.set(p.x, 0.043, p.z);
    foot.scale.setScalar(p.dash > 0 ? 0.77 : 1);
    rings.forEach((r, i) => r(g.hazards[i], g.time));
    motes(g);
    spells(g);
    impacts(g);
    const age = g.sun ? g.time - g.sun.time : 10;
    uniforms.relic.value.set(
      p.x,
      1.61,
      p.z,
      0.32 + p.flash * 0.85 + p.energy * 0.003 + Math.max(0, 1 - age * 1.53) * 7.8,
    );
    if (age < 1) uniforms.wave.value.set(g.sun.x, g.sun.z, age * 8.5, 4 * (1 - age) ** 2);
    const h = g.contact?.impact;
    if (h && camera && !g.scene && g.fxTime - h.start < 0.24) {
      const t = g.fxTime - h.start;
      const flash = Math.exp(-t * 23) * h.power * (g.reducedMotion ? 0.26 : 1);
      const light = uniforms.relic.value;
      light.x += (h.x - light.x) * Math.min(0.95, flash);
      light.z += (h.z - light.z) * Math.min(0.95, flash);
      light.w += flash * 4.1;
      if (!g.reducedMotion) {
        projected.set(h.x, h.y, h.z).project(camera);
        const pulse = (h.heavy ? 1 : 0.59) * flash;
        uniforms.shock.value.set(0.5 + 0.5 * projected.x, 0.5 + 0.5 * projected.y, pulse);
      }
    }
  };
}
