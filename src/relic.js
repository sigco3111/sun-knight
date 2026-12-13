import * as T from 'three';
import { random } from './geometry.js';

const glowing = {
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
};
const gold = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) });

// An armillary made from nested orbits and a faceted light source. All
// parts live in world space, including reflections in the wet floor.
export function createRelic(uniforms) {
  const root = new T.Group(),
    frame = new T.Group();
  root.add(frame);
  const core = new T.Mesh(
    new T.IcosahedronGeometry(0.133, 1),
    new T.ShaderMaterial({
      vertexShader: `
      varying float shine;
      void main(){
        shine=.5+.5*dot(normalize(normalMatrix*normal),normalize(vec3(-.4,.6,.7)));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying float shine;
      void main(){gl_FragColor=vec4(vec3(2.9,.6,.047)+vec3(6.,5.,2.3)*shine*shine,1.);}
    `,
    }),
  );
  frame.add(core);
  const brass = gold(0.98, 0.431, 0.09),
    sun = gold(4.65, 2.4, 0.44);
  const orbits = [];
  for (let i = 0; i < 3; i++) {
    const ring = new T.Group(),
      radius = 0.232 + 0.054 * i;
    const band = new T.Mesh(
      new T.TorusGeometry(radius, 0.013 - i * 0.0024, 6, 56),
      i === 1 ? sun : brass,
    );
    ring.add(band);
    if (i === 2) {
      const gem = new T.OctahedronGeometry(1, 0);
      const ornaments = new T.InstancedMesh(gem, sun, 16);
      const node = new T.Object3D();
      for (let j = 0; j < 16; j++) {
        const t = (j * Math.PI) / 8;
        node.rotation.z = t;
        node.position.set(-Math.sin(t) * radius, Math.cos(t) * radius, 0);
        node.scale.set(0.022, j % 4 === 0 ? 0.137 : j % 2 === 0 ? 0.069 : 0.034, 0.02);
        node.updateMatrix();
        ornaments.setMatrixAt(j, node.matrix);
      }
      ring.add(ornaments);
    }
    frame.add(ring);
    orbits.push(ring);
  }

  const glow = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      ...glowing,
      uniforms: { power: { value: 1 } },
      vertexShader: `
      varying vec2 q;
      void main(){
        q=position.xy;
        vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.);
        mv.xy+=position.xy*1.7;
        gl_Position=projectionMatrix*mv;
      }`,
      fragmentShader: `
      varying vec2 q;
      uniform float power;
      void main(){
        float r=length(q);
        float haze=exp(-8.*r)+exp(-24.*r)*2.;
        float star=exp(-abs(q.x)*132.-abs(q.y)*5.)+exp(-abs(q.y)*220.-abs(q.x)*4.);
        gl_FragColor=vec4((haze+star*.6)*vec3(1.,.473,.091)*power*(1.-smoothstep(.6,1.,r)),1.);
      }`,
    }),
  );
  frame.add(glow);

  const waveFront = new T.Mesh(
    new T.CylinderGeometry(1.04, 1, 1, 128, 1, true),
    new T.ShaderMaterial({
      ...glowing,
      side: T.DoubleSide,
      forceSinglePass: true,
      uniforms: { wave: uniforms.wave },
      vertexShader: `
      uniform vec4 wave;
      varying vec2 st;
      void main(){
        st=uv;
        vec3 p=position;
        p.xz*=wave.z;
        p.y=uv.y*(.76+.14*sin(uv.x*150.8)+.095*cos(uv.x*44.))*wave.w+.038;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      varying vec2 st;
      uniform vec4 wave;
      void main(){
        float arc=pow(1.-st.y,4.)+.093*pow(1.-st.y,1.4);
        float bright=1.+.42*sin(st.x*75.398+wave.z*2.);
        gl_FragColor=vec4(vec3(4.,1.85,.28)*arc*bright*wave.w,1.);
      }`,
    }),
  );
  waveFront.frustumCulled = false;
  root.add(waveFront);
  const motes = new T.BufferGeometry(),
    count = 960,
    rnd = random(194);
  const pos = new T.BufferAttribute(new Float32Array(count * 3), 3);
  const data = new T.BufferAttribute(new Float32Array(count * 4).fill(-20), 4);
  motes.setAttribute('position', pos);
  motes.setAttribute('flight', data);
  const clock = { value: 0 };
  const sparks = new T.Points(
    motes,
    new T.ShaderMaterial({
      ...glowing,
      uniforms: { clock, focal: uniforms.focal },
      vertexShader: `
      uniform float clock,focal;
      attribute vec4 flight;
      varying float fade;
      void main(){
        float age=clock-flight.w;
        if(age<0.||age>.94){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
        vec3 at=position+flight.xyz*age;
        at.y-=5.5*age*age;
        fade=pow(1.-age,2.)*smoothstep(.01,.09,at.y);
        vec4 mv=modelViewMatrix*vec4(at,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(focal*.046/max(.1,-mv.z)*(.51+fade),1.7,43.);
      }`,
      fragmentShader: `
      varying float fade;
      void main(){
        float d=length(gl_PointCoord-.5);
        gl_FragColor=vec4(vec3(7.5,2.54,.25)*fade*exp(-23.*d*d),1.);
      }`,
    }),
  );
  sparks.frustumCulled = false;
  root.add(sparks);
  let cursor = 0;
  function clear() {
    data.array.fill(-20);
    data.needsUpdate = true;
    cursor = 0;
  }
  function update(encounter) {
    const { time: t, wave, sun: target, lastHit, events } = encounter;
    const age = t - wave.birth;
    const flash = Math.exp(-9 * (t - lastHit)) + 2 * Math.exp(-6 * age);
    frame.position.set(target.x, 1.08 + 0.049 * Math.sin(t * 2.6), target.z);
    frame.scale.setScalar(1 + 0.19 * flash);
    core.rotation.set(t, -t * 1.27, 0);
    orbits[0].rotation.set(t * 1.84, 0.64, t * 1.23);
    orbits[1].rotation.set(0.69, -t * 1.8, 0);
    orbits[2].rotation.set(-0.39 + 0.22 * Math.sin(t), 0.42 * Math.sin(t * 0.97), t * 0.41, 'YXZ');
    glow.material.uniforms.power.value = 1.18 + 2.3 * flash + 0.13 * Math.sin(t * 4);
    uniforms.relic.value.set(...frame.position.toArray(), 1.19 + flash * 4.2);
    uniforms.wave.value.set(wave.x, wave.z, age * 10, 1 - T.MathUtils.smoothstep(age, 0.19, 0.61));
    waveFront.position.set(wave.x, 0, wave.z);
    waveFront.visible = age < 0.61;
    for (const event of events) {
      const nova = event.type === 'nova',
        n = nova ? 225 : event.type === 'hit' ? 74 : 19;
      for (let i = 0; i < n; i++) {
        const id = cursor++ % count,
          angle = rnd() * Math.PI * 2;
        const v = nova ? 2 + 7 * rnd() : 0.61 + 2.3 * rnd();
        pos.setXYZ(id, event.x, nova ? 0.23 : 1.2 + rnd() * 0.16, event.z);
        data.setXYZW(
          id,
          v * Math.cos(angle),
          rnd() * (nova ? 5.1 : 3.6) - 0.48,
          v * Math.sin(angle),
          event.birth,
        );
      }
    }
    if (events.length) pos.needsUpdate = data.needsUpdate = true;
    events.length = 0;
    clock.value = t;
  }
  return { root, clear, update };
}
