import * as T from 'three';

// One shared quad for grit, hot metal and the glint. Project each particle's
// own velocity so its streak also lines up in the reflection on the floor.
const vertexShader = `
  attribute vec3 origin, axis;
  attribute vec4 rect, radiance;
  uniform float focal;
  varying vec2 st;
  varying vec4 light;
  varying float kind;
  void main(){
    vec3 p=(viewMatrix*vec4(origin,1.)).xyz;
    vec3 v=mat3(viewMatrix)*axis;
    float depth=max(.1,-p.z);
    vec2 dir=v.xy+p.xy*v.z/depth;
    float span=length(dir);
    vec2 along=span>.0001 ? dir/span : vec2(1.,0.);
    vec2 size=rect.xy;
    kind=rect.z;
    light=radiance;
    st=position.xy;
    if(kind==2.){
      // Keep the moving filament visible even at reduced render scale.
      float pixel=depth/max(focal,1.);
      size.x*=clamp(span/max(.001,length(axis)),.26,1.);
      size.y=max(size.y,1.6*pixel);
      size.x=max(size.x,size.y);
      light.rgb*=sqrt(rect.y/size.y);
    }
    // The glint sits just outside the armour, at the same screen position
    // as the contact. Other opaque geometry can still occlude the effect.
    p*=1.-min(.14,rect.w/depth);
    p.xy+=mat2(along,vec2(-along.y,along.x))*(size*st);
    gl_Position=projectionMatrix*vec4(p,1.);
  }
`;

const fragmentShader = `
  varying vec2 st;
  varying vec4 light;
  varying float kind;
  float hash(vec2 p){
    vec3 a=fract(p.xyx*vec3(.1031,.11369,.13787));
    a+=dot(a,a.yzx+19.19);
    return fract((a.x+a.y)*a.z);
  }
  float noise(vec2 p){
    vec2 f=fract(p),i=floor(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
               mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }
  void main(){
    vec2 p=st;
    float r2=dot(p,p);
    if(kind<.5){
      // Thin, uneven wisps of the floor's own colour with a lit upper edge.
      vec2 q=p*3.3+light.xy*47.;
      float grain=noise(q)+.48*noise(q*2.7)+.21*noise(q*6.1);
      float a=max(0.,1.-r2)*smoothstep(.28,1.28,grain-.32*r2)*light.a;
      gl_FragColor=vec4(light.rgb*(.92+p.y*.66)*a,a);
    }else if(kind<1.5){
      float slice=max(abs(p.y+.26*p.x),abs(p.x-.28*p.y)*1.38);
      float shard=max(slice,abs(p.x+p.y*.75)*1.22);
      float a=(1.-smoothstep(.6,1.,shard))*light.a;
      float facet=.32+step(p.y,.23*p.x)*.68+1.96*smoothstep(.35,.7,slice);
      gl_FragColor=vec4(light.rgb*a*facet,a);
    }else if(kind<2.5){
      float u=p.x*.5+.5;
      float across=p.y/(.45+.55*u);
      float core=exp(-across*across*13.)*smoothstep(.0,.79,u);
      float halo=exp(-p.y*p.y*3.7)*.21*u;
      float tail=1.-smoothstep(.84,1.,u);
      gl_FragColor=vec4(light.rgb*((core+halo)*tail),0.);
    }else{
      float r=length(p);
      float x=abs(p.x);
      // A narrow slash through the bright core, two broken parallel threads
      // and a shorter asymmetric cross glint. The outer glow fades first.
      float line=exp(-abs(p.y)*129.)*(1.-x);
      float split=exp(-abs(p.y-.044-.031*p.x)*177.)*max(0.,.72-x);
      float spur=exp(-abs(p.x+.19*p.y)*93.)*max(0.,.6-abs(p.y));
      float haze=exp(-r2*13.)*.41+exp(-r2*127.)*2.6;
      float hot=exp(-r2*620.)*12.+line*2.3+spur*1.6;
      vec3 c=light.rgb*(line*4.7+split+spur+light.a*haze)+vec3(hot)*light.a;
      gl_FragColor=vec4(c*(1.-smoothstep(.7,1.,r)),0.);
    }
  }
`;

const capacity = 1280;
const { max, min, exp, sqrt, sin, cos } = Math;
const { smoothstep } = T.MathUtils;
const gold = [1, 0.48, 0.093],
  bone = [1, 0.61, 0.24],
  flame = [1, 0.21, 0.032],
  silver = [0.42, 0.73, 1],
  sun = [1, 0.73, 0.23];

// Positions are analytical functions of the presentation clock. A slow
// frame, pause or hit stop never requires catch-up emission or integration.
export function impactFX(group, uniforms) {
  const geo = new T.InstancedBufferGeometry();
  const quad = new T.PlaneGeometry(2, 2);
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  const attrib = (key, size) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(capacity * size), size);
    geo.setAttribute(key, a.setUsage(T.DynamicDrawUsage));
    return a;
  };
  const origin = attrib('origin', 3),
    axis = attrib('axis', 3),
    rect = attrib('rect', 4),
    radiance = attrib('radiance', 4);
  const streams = [origin, axis, rect, radiance];
  const mesh = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: { focal: uniforms.focal },
      transparent: true,
      depthWrite: false,
      // Premultiplied dust and additive glints (alpha zero) share one draw.
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader,
      fragmentShader,
    }),
  );
  mesh.name = 'Contact sparks and fragments';
  mesh.renderOrder = 4;
  mesh.frustumCulled = mesh.visible = false;
  group.add(mesh);

  const random = new Float32Array(4096);
  let seed = 1327;
  for (let i = 0; i < random.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    random[i] = seed / 4294967296;
  }
  let count = 0;
  function burst(e, age, reduced) {
    const { x, y, z, dx, dz, side, lift, power, block, heavy, kill, weak, seed } = e.impact;
    const dry = e.role === 'vesper' || e.role === 'archer';
    const blue = block || e.combo === 5;
    const tint = blue ? silver : weak || e.combo === 3 ? sun : e.combo === 4 ? flame : dry ? bone : gold;
    const strength = power * (e.primary ? 1 : 0.71) * (reduced ? 0.53 : 1);
    const size = sqrt(strength);
    const tx = dz * side,
      tz = -dx * side;
    const start = Math.imul(seed, 773) & 4095;
    const floor = heavy || kill;
    if (floor && age > 0.018) {
      // Leave the telegraph readable through separated clumps of grit.
      for (let i = 0; i < 10 && count < capacity; i++) {
        const j = (start + i * 4) & 4092;
        const a = i * 2.4 + random[j],
          r = random[j + 1],
          s = random[j + 2];
        const t = age - 0.018 - 0.041 * s;
        if (t <= 0) continue;
        const spread = (1 - exp(-t * 8)) * (0.45 + 0.83 * r) * size;
        const opacity = smoothstep(t, 0, 0.046) * (1 - smoothstep(t, 0.06, 0.43 + r * 0.17));
        if (opacity <= 0) continue;
        const scale = 0.14 + 0.34 * spread + 0.22 * t;
        origin.setXYZ(
          count,
          e.x + spread * (sin(a) + 0.39 * dx),
          0.077 + t * (0.32 + s * 0.66),
          e.z + spread * (cos(a) + 0.39 * dz),
        );
        axis.setXYZ(count, 1, s * 0.59 - 0.3, 0);
        rect.setXYZW(count, scale * 1.26, scale * 0.62, 0, 0);
        radiance.setXYZW(
          count++,
          0.18 + 0.28 * r,
          0.13 + 0.19 * r,
          0.11 + 0.11 * r,
          0.26 * opacity * min(1, strength),
        );
      }
    }

    const n = Math.round((heavy ? 175 : dry ? 98 : 121) * size);
    const pieces = Math.round((dry ? 11 : 5) * size);
    for (let i = 0; i < n + pieces && count < capacity; i++) {
      const j = (start + 173 + i * 8) & 4088;
      const r = random[j],
        s = random[j + 1],
        f = random[j + 2],
        a = random[j + 3] * 6.283;
      const chip = i < pieces;
      const t = age + 0.014 + 0.024 * s - (f > 0.65 ? 0.071 * random[j + 4] : 0);
      const span = chip ? 0.32 + 0.23 * r : 0.108 + 0.253 * r + (heavy ? 0.075 : 0);
      if (t < 0 || t > span) continue;
      const life = t / span;
      // A narrow leading fan rides the cut, a shorter counter-spray breaks
      // away behind it. Deflections reverse the spray into the shield rim.
      const focus = !chip && !block && f < 0.44;
      const scatter = focus ? 0.21 + 0.49 * s : 1.12;
      const swipe = focus ? 1 : f < 0.74 ? -0.63 : 0.16;
      const speed = (chip ? 3.7 : 13.4) * (0.43 + random[j + 5]) * size;
      const push = block ? -0.78 : 0.18;
      const vx = speed * (sin(a) * scatter + swipe * tx + dx * push);
      const vz = speed * (cos(a) * scatter + swipe * tz + dz * push);
      const vy = speed * (scatter * (random[j + 6] * 1.56 - 0.6) + swipe * lift + 0.11);
      const drag = chip ? 1.38 : 5.2;
      const decay = exp(-drag * t);
      const dist = (1 - decay) / drag;
      let height = y + vy * dist - 7.6 * t * t,
        vertical = vy * decay - 15.2 * t;
      if (height < 0.03) {
        if (chip) continue;
        // Approximate elapsed time after first contact from penetration.
        // Short, lossy bounce, then extinguish on the next floor contact.
        const bounce = (0.03 - height) / max(0.1, -vertical);
        const up = -0.26 * vertical;
        height = 0.03 + bounce * (up - 7.6 * bounce);
        if (height < 0.03) continue;
        vertical = up - 15.2 * bounce;
      }
      origin.setXYZ(count, x + vx * dist, height, z + vz * dist);
      const fade = 1 - smoothstep(life, 0.24, 1);
      if (chip) {
        const roll = a + 31 * t;
        const width = (0.017 + 0.035 * s) * size;
        const shade = (0.12 + 0.87 * random[j + 7]) * (dry ? 0.96 : 0.48);
        axis.setXYZ(count, cos(roll), sin(roll), 0.4);
        rect.setXYZW(count, 1.21 * width, width * (0.18 + 0.52 * Math.abs(cos(roll * 1.2))), 1, 0);
        radiance.setXYZW(count++, shade, shade * 0.75, shade * 0.52, fade);
      } else {
        const ax = vx * decay,
          az = vz * decay;
        const speedNow = sqrt(ax * ax + az * az + vertical * vertical);
        const length = 0.014 + speedNow * (0.002 + 0.012 * random[j + 7]) * (1 - life);
        const heat = fade * (1.21 + 4.4 * s) * (0.54 + 0.46 * size);
        axis.setXYZ(count, ax, vertical, az);
        rect.setXYZW(count, length, 0.008 + 0.012 * s, 2, 0.37 * max(0, 1 - age * 15));
        radiance.setXYZW(
          count++,
          heat * tint[0] * 2.1,
          heat * tint[1] * (1.9 - life),
          heat * tint[2] * (1.94 - life),
          1,
        );
      }
    }

    const u = age / (heavy ? 0.165 : 0.122);
    if (u >= 1 || count >= capacity) return;
    const shine = strength * (1 - smoothstep(u, 0.04, 1)) * (1 - 0.67 * u);
    const radius = (heavy ? 1.09 : 0.87) * size * (0.82 + 0.3 * smoothstep(u, 0, 0.45));
    origin.setXYZ(count, x, y, z);
    if (e.combo === 3 || e.combo === 5) axis.setXYZ(count, dx, 0.48, dz);
    else axis.setXYZ(count, tx, lift, tz);
    rect.setXYZW(count, radius, 0.48 * radius, 3, e.role === 'boss' ? 1.28 : 0.68);
    radiance.setXYZW(count++, shine * tint[0], shine * tint[1], shine * tint[2], shine);
  }
  return (game) => {
    count = 0;
    for (let i = game.effects.length - 1; i >= 0; i--) {
      const e = game.effects[i];
      if (e.kind !== 'hit' || !e.impact) continue;
      const t = game.fxTime - e.impact.start;
      if (t >= 0 && t < 0.69) burst(e, t, game.reducedMotion);
    }
    geo.instanceCount = count;
    mesh.visible = count > 0;
    if (!count) return;
    for (const a of streams) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, count * a.itemSize);
      a.needsUpdate = true;
    }
  };
}
