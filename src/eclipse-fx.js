import * as T from 'three';
const blend = { transparent: true, blending: T.AdditiveBlending, depthWrite: false };
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

// Use consecutive bone transforms to construct a swept band in scene space.
// No contribution survives a seek, a mode change or a long frame gap.
export function arc(root) {
  const steps = 40;
  const g = new T.PlaneGeometry(1, 1, 1, steps - 1);
  const mat = new T.ShaderMaterial({
    ...blend,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `varying vec2 v;
 void main(){v=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v;
 void main(){
 float edge=exp(-abs(v.x-.963)*75.)+.23*exp(-abs(v.x-.87)*119.);
 float silk=pow(v.x,3.)*(.32+.17*sin(v.x*112.));
 gl_FragColor=vec4((vec3(.14,1.35,3.48)*edge+vec3(.062,.51,1.38)*silk)*v.y*v.y,1.);
 }`,
  });
  const mesh = new T.Mesh(g, mat),
    list = [];
  mesh.frustumCulled = false;
  root.add(mesh);
  function reset() {
    list.length = 0;
    mesh.visible = false;
  }
  function record(gear, t, age) {
    if (age < -0.4 || age > 0.185 || (list.length && t - list.at(-1).time > 0.09)) {
      reset();
      return;
    }
    if (age <= 0 && (!list.length || list.at(-1).time < t))
      list.push({
        time: t,
        p: vec(0, 0.32, 0).applyMatrix4(gear.matrixWorld),
        tip: vec(0, 1.42, 0).applyMatrix4(gear.matrixWorld),
      });
    while (list.length && (list[0].time < t - 0.18 || list.length > steps)) list.shift();
    mesh.visible = list.length > 1;
    if (!mesh.visible) return;
    const { position, uv } = g.attributes;
    list.forEach(({ time, p, tip }, i) => {
      const w = 1 - (t - time) / 0.18;
      position.setXYZ(i * 2, p.x, p.y, p.z);
      position.setXYZ(i * 2 + 1, tip.x, tip.y, tip.z);
      uv.setXY(i * 2, 0, w);
      uv.setXY(i * 2 + 1, 1, w);
    });
    g.setDrawRange(0, 6 * (list.length - 1));
    position.needsUpdate = uv.needsUpdate = true;
  }
  return { record, reset };
}

// Short-lived glints from the visor, and chips thrown into the air on impact.
export function embers(root, eye, clock) {
  const at = { value: vec() },
    age = { value: 0 };
  const g = new T.BufferGeometry();
  const ids = Float32Array.from({ length: 190 * 3 }, (_, i) => (i % 3 === 0 ? i / 3 : 0));
  g.setAttribute('position', new T.BufferAttribute(ids, 3));
  const mat = new T.ShaderMaterial({
    ...blend,
    uniforms: { clock, at, age },
    vertexShader: `uniform float clock,age;
 uniform vec3 at;varying float strength;
 float hash(float n){return fract(sin(n)*43758.5453);}
 void main(){
   float id=position.x,r=hash(id*4.9+14.1),h=hash(id*7.13+1.),s=hash(id+71.);
   vec3 p;
   if(id<44.){
     float v=fract(clock*(.71+.65*h)+r);
     p=at+vec3(v*(.95+s),v*(.16+h*.88)+.085*sin(17.*v+44.*r),(.36-h)*v);
     strength=sin(v*3.14159)*.79;
   }else{
     float t=max(0.,age-r*.09);
     float a=6.283*h;
     p=vec3(1.,.086,5.22)+vec3(sin(a)*(1.+r*4.8),1.1+s*5.1-7.6*t,cos(a)*(1.+r*3.7))*t;
     strength=step(0.,age)*smoothstep(0.,.041,t)*(1.-smoothstep(.09,.94,t))*step(0.,p.y);
   }
   vec4 q=viewMatrix*vec4(p,1.);
   gl_Position=projectionMatrix*q;
   gl_PointSize=clamp((1.+s*3.)*50./max(1.,-q.z),1.,46.);
 }`,
    fragmentShader: `varying float strength;
 void main(){
 vec2 p=gl_PointCoord-.5;float d=dot(p,p);
 gl_FragColor=vec4(strength*(vec3(.28,2.,4.)*exp(-d*85.)+vec3(.01,.13,.36)*exp(-d*15.)),1.);
 }`,
  });
  const points = new T.Points(g, mat);
  points.frustumCulled = false;
  points.visible = false;
  root.add(points);
  return {
    reset() {
      points.visible = false;
    },
    update(phase) {
      points.visible = true;
      at.value.setFromMatrixPosition(eye.matrixWorld);
      age.value = phase?.hit ?? -1;
    },
  };
}
