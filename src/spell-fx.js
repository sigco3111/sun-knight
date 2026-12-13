import * as T from 'three';
import light from './glsl/light.glsl';
import { combinations } from './rhythm.js';

// These fields use the same origin, yaw and extent as the contact on the 120 Hz clock.
const field = `
  varying vec2 st;
  uniform float age, power, reach, angle, burst;
  float ring(float d,float r,float w){
    return 1.-smoothstep(w,w+max(fwidth(d),.001),abs(d-r));
  }
  float flare(float x, float k){return exp(-abs(x)*k);}
`;
const ward = `
  void main() {
    vec2 p=2.*st-1.;
    float r=length(p), a=atan(p.x,p.y);
    float warm=cos(a*8.);
    float ray=.33+.25*pow(max(0.,cos(a*16.)),1.26)+.11*max(0.,warm);
    float rays=smoothstep(.25,.31,r)*(1.-smoothstep(ray,ray+.021,r));
    float engraving=ring(r,.72,.005)+ring(r,.245,.009)+ring(r,.193,.005)
      +ring(r,.76,.01)*(.72+.28*cos(a*32.));
    float filigree=ring(r,.675+.031*sin(24.*a-3.*age),.004)*.74
      +ring(r,.675-.031*sin(24.*a-3.*age),.004)*.74;
    float arc=.78+.042*cos(8.*a);
    float edge=ring(r,arc,.01)+flare(r-arc,23.)*.74;
    float caustic=noise2(p*6.-age*2.)+.36*noise2(p*17.+age*4.);
    float glass=(.16+.81*pow(r,3.)+.19*max(0.,sin(r*18.-age*16.)))*caustic;
    vec3 c=vec3(.042,.51,1.65)*(edge*1.84+glass+filigree)
        +vec3(1.25,1.85,2.26)*engraving
        +vec3(2.6,1.58,.42)*(rays+flare(r-.17,29.)+.47*filigree)
        +vec3(.52,1.81,3.4)*flare(r-.44*burst,8.)*(.44+burst*1.46);
    gl_FragColor=vec4(c*power*(1.-smoothstep(.9,1.,r)),1.);
  }
`;
const shatter = `
  void main() {
    vec2 p=st*2.-1.;
    float r=length(p), a=atan(p.x,p.y);
    float rays=pow(.5+.5*cos(16.*a),7.);
    float shattered=burst*noise2(p*15.+age);
    float d=r-.81+.026*sin(12.*a)+.023*shattered;
    float x=(.15+.75*noise2(p*vec2(6.,8.)-age))*.3;
    float splash=flare(d,42.)*(.81+x)+flare(d+.048,131.)+ring(r,.89,.002)*.7;
    splash+=.31*flare(d,12.)+.28*ring(r,.73,.007)+.64*rays*flare(d-.05,6.);
    splash+=.38*(.63+x)*smoothstep(.51,.84,r)*(1.-smoothstep(.824,.85,r));
    vec3 hue=mix(vec3(2.9,1.36,.21),vec3(.1,.98,3.4),burst);
    gl_FragColor=vec4(hue*power*splash*(1.-smoothstep(.92,1.,r)),1.);
  }
`;
const cinders = `
  void main() {
    vec2 p=st*2.-1.;
    float r=length(p), a=abs(atan(p.x,-p.y));
    float fan=1.-smoothstep(angle-.19,angle,a);
    float tail=smoothstep(.05,.33,r)*(1.-smoothstep(.76,.95,r));
    vec2 uv=vec2(a*9.+age*3.,r*6.-age*11.);
    float v=noise2(uv)+.51*noise2(uv*2.9+11.)+.2*noise2(uv*7.);
    float d=r-.81+.065*(.7-v);
    float edge=flare(d,24.)+flare(d+.08,44.);
    float stripes=pow(max(0.,sin(28.*a+1.6*v)),2.);
    float fireball=fan*tail*(v*.4+stripes*.28+edge);
    gl_FragColor=vec4(power*(vec3(2.1,.24,.012)*fireball+vec3(3.,1.32,.092)*fan*edge*v*v),1.);
  }
`;
const furnace = `
  void main(){
    float s=st.x, h=st.y;
    float u=age*3.15;
    vec2 wind=vec2(s*19.,h*3.1-u*3.);
    float flame=noise2(wind+vec2(sin(4.*h+u)*.56,0.));
    flame+=.44*noise2(2.62*wind+flame*2.1)+.22*noise2(wind*7.7+flame);
    float taper=pow(max(0.,sin(s*3.14159)),.6);
    float heat=taper*(.9+.16*sin(s*17.-u))*(.52+flame*.33);
    float f=clamp(heat-h-abs(h)*.47+.25*(flame-.62),0.,1.);
    vec3 c=vec3(2.5,.14,.011)*pow(f,1.6)+vec3(2.9,1.2,.094)*pow(f,3.7)
       + vec3(2.78,2.,1.61)*pow(f,9.);
    gl_FragColor=vec4(power*c*(1.-smoothstep(.67,1.,h))*smoothstep(0.,.06,taper),1.);
  }
`;
const column = `
  void main(){
    float ring=st.x*6.283185;
    float strand=pow(max(0.,cos(ring*5.+st.y*8.+age*19.)),12.);
    float crackle=noise2(vec2(st.x*31.,st.y*4.+age*14.));
    float w=1.-smoothstep(.25,1.,st.y);
    float core=flare(st.y,.7)*step(-.09,age);
    vec3 c=vec3(.078,.81,2.45)*(.25+.48*crackle+strand*.51+core)+vec3(.28,1.41,2.54)*flare(st.y,8.);
    gl_FragColor=vec4(c*power*w,1.);
  }
`;
const slip = `
  void main(){
    float d=abs(st.x-.5)*2.;
    float q=1.-st.y;
    float wave=.43+.34*sin(q*2.82)+.04*sin(q*11.+age*18.);
    float wing=flare(d-wave,61.)+.52*flare(d-wave+.118,77.)+.22*flare(d-wave,12.);
    float spark=pow(max(0.,cos(q*4.41+d*12.-age*8.)),6.);
    vec3 c=vec3(2.95,1.39,.27)*wing*(.38+.62*q+.47*spark);
    gl_FragColor=vec4(c*power*smoothstep(.0,.24,q)*(1.-smoothstep(.78,1.,q)),1.);
  }
`;
function sheet(root, material, vertex, segments = 1) {
  const uniforms = {};
  for (const k of ['age', 'power', 'reach', 'angle', 'burst']) uniforms[k] = { value: 0 };
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1, segments, segments === 1 ? 1 : 10),
    new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      uniforms,
      vertexShader:
        `varying vec2 st; uniform float age,power,reach,angle,burst;
     void main(){ st=uv; vec3 p=position; ` +
        (vertex || '') +
        `
       gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
     }`,
      fragmentShader: light + field + material,
    }),
  );
  mesh.frustumCulled = false;
  mesh.layers.set(2);
  mesh.visible = false;
  root.add(mesh);
  return (e, age, power, reach, angle = 0, burst = 0) => {
    mesh.visible = power > 0;
    if (!mesh.visible) return;
    uniforms.age.value = age;
    uniforms.power.value = power;
    uniforms.angle.value = angle;
    uniforms.reach.value = reach;
    uniforms.burst.value = burst;
    mesh.position.set(e.x, 0.047, e.z);
    mesh.rotation.set(-Math.PI / 2, e.yaw || 0, 0, 'YXZ');
    mesh.scale.setScalar((reach * 2) / 0.82);
    return mesh;
  };
}
const ease = T.MathUtils.smoothstep;
export function skills(root) {
  const shield = sheet(root, ward, `p.z=-dot(position.xy,position.xy)*.49;`, 24),
    fire = sheet(
      root,
      furnace,
      `
   float a=(uv.x*2.-1.)*angle;
   float rad=reach+uv.y*(.36+.09*sin(uv.x*50.+age*17.));
   p=vec3(sin(a)*rad,uv.y*1.75,cos(a)*rad);`,
      72,
    ),
    scorch = sheet(root, cinders),
    corona = sheet(root, shatter),
    crystal = sheet(root, shatter);
  const dash = sheet(root, slip);
  const stars = Array.from({ length: 3 }, () =>
    sheet(
      root,
      column,
      `
    float a=uv.x*6.283185;
    float drop=clamp(-age/.27,0.,1.);
    float radius=.058+burst*(.18+uv.y*.23)+.067*pow(1.-uv.y,8.);
    float y=uv.y*8.+drop*drop*9.;
    p=vec3(cos(a)*radius+.05*uv.y,y,sin(a)*radius);`,
      22,
    ),
  );
  return (g) => {
    const p = g.hero,
      playing = g.mode === 'fight' || g.mode === 'next';
    let count = 0;
    for (const hit of g.hazards) {
      if (!hit.star || count >= stars.length) continue;
      const age = g.time - hit.at;
      const glow = ease(age, -0.277, -0.134) * (1 - ease(age, 0.02, 0.35));
      const pillar = stars[count++](hit, age, glow, 1, 0, ease(age, -0.044, 0.059));
      if (pillar) {
        pillar.scale.setScalar(1);
        pillar.rotation.x = 0;
      }
    }
    for (; count < stars.length; count++) stars[count](null, 0, 0);
    const start = g.effects.find((e) => e.kind === 'dash');
    const ageDash = start ? g.time - start.time : 1;
    const run = dash(start, ageDash, ease(ageDash, 0, 0.07) * (1 - ease(ageDash, 0.22, 0.391)), 1);
    if (run) {
      const dx = p.x - start.x,
        dz = p.z - start.z;
      run.scale.set(1.3, Math.hypot(dx, dz), 1);
      run.rotation.y = Math.atan2(dx, dz);
      run.position.set(start.x + dx * 0.5, 0.061, start.z + dz * 0.5);
    }
    const parry = g.effects.find((e) => e.kind === 'parry');
    const ice = parry ? g.time - parry.time : 2;
    const held = p.guard > 0,
      strike = ice < 0.27;
    const age = held ? 0.423 - p.guard : ice;
    const flare = strike ? 1 - ease(ice, 0, 0.23) : 0;
    let power = held ? (0.14 + 0.86 * ease(age, 0, 0.104)) * ease(p.guard, 0, 0.062) : 1.15 * flare;
    if (!playing) power = 0;
    const face = shield(p, age, power, 0.94 + 0.46 * flare, 0, flare);
    if (face) {
      const offset = 0.64 + flare * 0.53;
      face.position.set(p.x + Math.sin(p.yaw) * offset, 1.21, p.z + Math.cos(p.yaw) * offset);
      face.rotation.x = 0.19;
      face.scale.multiplyScalar(held ? 0.57 + 0.43 * ease(age, 0, 0.095) : 1);
    }
    crystal(
      parry,
      ice,
      playing ? 1 - ease(ice, 0.1, 0.49) : 0,
      0.57 + (combinations[5].range - 0.57) * ease(ice, -0.035, 0.32),
      0,
      1,
    );
    const flash = g.sun ? g.time - g.sun.time : 2;
    corona(
      g.sun,
      flash,
      playing ? 1 - ease(flash, 0.14, 0.68) : 0,
      0.46 + (combinations[3].range - 0.46) * ease(flash, -0.05, 0.47),
    );
    const ember = g.effects.find((e) => e.kind === 'ember');
    const dt = ember ? g.time - ember.time : 2;
    const { range, arc } = combinations[4];
    const r = 0.86 + (range - 0.86) * ease(dt, -0.056, 0.23);
    const intensity = playing ? 1 - ease(dt, 0.11, 0.511) : 0;
    scorch(ember, dt, intensity, r, arc);
    const arcMesh = fire(ember, dt, intensity * 1.42, r, arc);
    if (arcMesh) {
      arcMesh.rotation.x = 0;
      arcMesh.scale.set(1, 0.7 + 0.42 * ease(dt, 0, 0.12), 1);
    }
  };
}
