import * as T from 'three';
import { drape } from './shroud.js';
import light from './glsl/light.glsl';
import { arc, embers } from './eclipse-fx.js';
const { sin, cos, PI } = Math;
const soft = {
  transparent: true,
  blending: T.AdditiveBlending,
  depthWrite: false,
  side: T.DoubleSide,
  forceSinglePass: true,
};
const vertex = `varying vec2 st;
void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

// Sheared trails of blue fire, attached to the actual animated visor.
// The core, forks and halo have different scales and motion.
function witchfire(time) {
  const flame = new T.Mesh(
    new T.PlaneGeometry(0.63, 0.42, 42, 10),
    new T.ShaderMaterial({
      ...soft,
      uniforms: { uTime: time },
      vertexShader: `uniform float uTime;
 varying vec2 st;
 void main(){
   st=uv;
   vec3 p=position;
   float u=uv.x;
   p.x+=.274;
   p.y+=u*u*.197+.018*sin(u*14.-uTime*4.)*u;
   p.z-=.14*u*u;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }`,
      fragmentShader:
        light +
        `
 varying vec2 st;
 void main(){
   float x=st.x,y=st.y-.5;
   vec2 p=vec2(x*9.-uTime*3.8,y*13.);
   float v=noise2(p)*.55+noise2(2.17*p+uTime*.8)*.29+noise2(5.33*p)*.16;
   float warp=(v-.5)*(.15+.66*x);
   float d=abs(y+warp);
   float fade=smoothstep(.012,.081,x)*pow(1.-x,1.27)*(1.-smoothstep(.31,.49,abs(y)));
   float core=exp(-d*42.)+exp(-d*16.)*.43;
   float fork=exp(-abs(y-warp-.17*x)*83.)*v+exp(-abs(y+warp+.12*x)*122.);
   vec3 c=vec3(.09,1.9,5.7)*(core+.61*fork)+vec3(.022,.164,.586)*exp(-abs(y)*10.);
   gl_FragColor=vec4(c*fade*.84,1.);
 }`,
    }),
  );
  return flame;
}

function warning(time) {
  const mesh = new T.Mesh(
    new T.PlaneGeometry(11, 11),
    new T.ShaderMaterial({
      ...soft,
      uniforms: { uTime: time, warning: { value: 0 }, age: { value: 0 } },
      vertexShader: vertex,
      fragmentShader:
        light +
        `varying vec2 st;
   uniform float warning,age;
   void main(){
    vec2 q=st-.5;
    float r=length(q)*11.;
    float a=atan(q.y,q.x);
    float d=abs(r-3.52);
    float ring=exp(-d*44.)+exp(-d*6.)*.26+exp(-abs(r-3.38)*109.)*.43;
    float glyph=pow(abs(cos(a*16.+uTime*.18)),48.)*exp(-abs(r-3.45)*8.);
    float glow=(.021+.063*smoothstep(1.,3.5,r))*(1.-smoothstep(3.5,3.54,r));
    vec3 red=vec3(1.21,.023,.037)*(ring+.58*glyph+glow)*warning;
    float wave=exp(-abs(r-6.4*age)*6.)*2.5+.21*exp(-age*4.)*(1.-smoothstep(3.4,4.,r));
    vec3 c=red+vec3(.13,1.04,3.15)*wave*step(0.,age)*(1.-smoothstep(.39,.8,age));
    gl_FragColor=vec4(c,1.);
   }`,
    }),
  );
  mesh.rotation.x = -PI / 2;
  mesh.position.y = 0.038;
  mesh.layers.set(2);
  return mesh;
}

export function bossEffects(unit, root) {
  const { avatar, gear } = unit;
  const clock = { value: 0 };
  const cloth = avatar.getObjectByName('Shroud');
  cloth.layers.enable(5);
  cloth.frustumCulled = false;
  cloth.material = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `varying vec3 n,p;varying vec2 st;
 void main(){st=uv;n=mat3(modelMatrix)*normal;p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:
      light +
      `varying vec3 n,p;varying vec2 st;
 void main(){
   vec3 norm=normalize(n)*(gl_FrontFacing?1.:-1.);
   float edge=pow(1.-abs(dot(norm,normalize(cameraPosition-p))),3.);
   float sheen=dot(norm,normalize(vec3(-.4,.8,.4)))*.4+.5;
   float fray=smoothstep(.62,1.,st.y)*noise2(st*68.);
   vec3 albedo=mix(vec3(.007,.014,.042),vec3(.034,.066,.173),sheen*sheen);
   albedo=mix(albedo,vec3(.072,.044,.024),fray*.88);
   gl_FragColor=vec4((albedo*(.73+.36*noise2(st*490.))+vec3(.04,.095,.19)*edge)*smoothstep(.01,.57,p.y),1.);
 }`,
  });
  const head = avatar.getObjectByName('Head');
  const left = avatar.getObjectByName('EyeL');
  const flame = witchfire(clock);
  flame.position.copy(left.position);
  flame.position.z += 0.009;
  head.add(flame);
  const ring = warning(clock);
  root.add(ring);
  const sparks = embers(root, left, clock),
    sweep = arc(root);
  function clear() {
    ring.visible = false;
    sweep.reset();
    sparks.reset();
    ring.position.set(0, 0.038, 0);
  }
  function update(t, phase, strike, state) {
    clock.value = t;
    const k = phase?.kneel ?? 0;
    drape(cloth.geometry, t, k);
    sweep.record(gear, t, phase?.hit ?? strike - 0.59);
    sparks.update(phase);
    ring.visible = !!phase && !state;
    if (state) ring.position.set(state.x, 0.038, state.z);
    const intensity = phase?.charge ?? Math.exp(-(((strike - 0.48) * 5) ** 2));
    flame.scale.setScalar(1 + 0.31 * intensity);
    gear.material.uniforms.charge.value = intensity;
    if (phase) {
      ring.material.uniforms.warning.value = phase.warn * (0.63 + 0.2 * sin(5 * t) + 0.4 * intensity);
      ring.material.uniforms.age.value = Math.max(-0.1, phase.hit);
    }
  }
  return { clear, update };
}
