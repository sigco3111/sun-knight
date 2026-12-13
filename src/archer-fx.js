import * as T from 'three';
import { RELEASE, FLIGHT, LENGTH, ramp } from './archery.js';

const vec = (...p) => new T.Vector3(...p);
const forward = vec(0, 0, 1);
const glow = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };

// A faceted apparition. Intensity varies around the shaft to keep the
// silhouette legible at the scale of the full encounter.
function arrowGeometry() {
  const points = [],
    colors = [];
  function face(a, b, c, light) {
    for (const p of [a, b, c]) {
      points.push(...p);
      colors.push(0.12 * light * light, 2.4 * light, 1.39 * light);
    }
  }
  function ring(t, r, a) {
    return [r * Math.cos(a), r * Math.sin(a), t];
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      b = a + Math.PI / 4;
    const sections = [
      [0, 0.003],
      [0.016, 0.009],
      [0.12, 0.006],
      [0.63, 0.006],
      [0.644, 0.012],
      [0.657, 0.007],
      [0.69, 0.007],
      [0.704, 0.016],
      [0.715, 0.012],
    ];
    for (let k = 1; k < sections.length; k++) {
      const u = sections[k - 1],
        w = sections[k];
      const p = ring(...u, a),
        q = ring(...u, b),
        r = ring(...w, b),
        s = ring(...w, a);
      const color = (i % 2 ? 1.8 : 0.58) * (k === 3 ? 0.64 : 1.3);
      face(p, q, r, color);
      face(r, s, p, color);
    }
    if (i % 2 === 0) {
      const tip = [0, 0, LENGTH],
        back = [0, 0, 0.684];
      const blade = ring(0.669, i % 4 === 0 ? 0.041 : 0.024, a),
        edge = ring(0.717, 0.013, a + Math.PI / 4);
      const next = ring(0.674, i % 4 === 0 ? 0.024 : 0.041, a + Math.PI / 2);
      face(tip, blade, edge, 1.82);
      face(tip, edge, next, 0.47);
      face(edge, blade, back, 0.33);
      face(edge, back, next, 1.13);
      for (let j = 0; j < 3; j++) {
        const z = j * 0.034;
        const a1 = ring(0.024 + z, 0.006, a),
          a2 = ring(0.057 + z, 0.006, a);
        const outer = ring(0.004 + z, 0.027 - j * 0.003, a + 0.21);
        face(a1, outer, a2, 0.77);
        face(outer, ring(0.033 + z, 0.022 - j * 0.004, a + 0.16), a2, 1.19);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  return g;
}

export function archerEffects(root, gear, body) {
  const nock = gear.getObjectByName('Nock');
  const string = gear.getObjectByName('Binding');
  const arrow = new T.Group();
  const light = { value: 0 },
    flight = { value: 0 };
  const model = new T.Mesh(
    arrowGeometry(),
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      transparent: true,
      forceSinglePass: true,
    }),
  );
  arrow.add(model);
  // The core is real geometry. Only the diffuse spill faces the camera.
  const haze = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      ...glow,
      side: T.DoubleSide,
      forceSinglePass: true,
      uniforms: { light, flight, len: { value: LENGTH } },
      vertexShader: `uniform float flight,len;varying vec2 st;
  void main(){
    vec4 a=modelViewMatrix*vec4(0.,0.,0.,1.),b=modelViewMatrix*vec4(0.,0.,len,1.);
    vec2 dir=normalize(b.xy/max(.05,-b.z)-a.xy/max(.05,-a.z)+vec2(.00001));
    float x=mix(-.12-flight*1.65,1.14,uv.x);
    vec4 p=mix(a,b,x);
    p.xy+=vec2(-dir.y,dir.x)*position.y*.145*length(modelViewMatrix[0].xyz);
    st=vec2(x,position.y);
    gl_Position=projectionMatrix*p;
  }`,
      fragmentShader: `uniform float light,flight;varying vec2 st;
  void main(){
    float x=st.x,y=abs(st.y),d=length(vec2((x-.926)*5.2,y));
    float fade=smoothstep(-.12-flight*1.65,.1,x)*(1.-smoothstep(.94,1.14,x));
    float tail=flight*(1.-smoothstep(-.25,.92,x));
    float beam=(.092+.26*tail)*exp(-y*7.4)+(.09+.72*tail)*exp(-y*30.);
    float flare=.43*exp(-d*7.)+.13*exp(-d*3.4);
    gl_FragColor=vec4(vec3(.074,1.54,.83)*light*(beam*fade+flare)*(1.-smoothstep(.73,1.,y)),1.);
  }`,
    }),
  );
  haze.frustumCulled = false;
  arrow.add(haze);
  const glints = new T.BufferGeometry();
  const dots = Array.from({ length: 42 }, (_, i) => [i / 42, Math.sin(i * 14.1), Math.cos(i * 34.8)]);
  glints.setAttribute('position', new T.Float32BufferAttribute(dots.flat(), 3));
  const particles = new T.Points(
    glints,
    new T.ShaderMaterial({
      ...glow,
      uniforms: { light, flight, clock: body.material.uniforms.uTime },
      vertexShader: `uniform float light,flight,clock;varying float spark;
   void main(){
    float k=fract(position.x-clock*.66);
    float a=position.x*97.+clock*7.;
    float r=.02+k*(.128+.15*flight);
    vec3 point=vec3(vec2(cos(a),sin(a))*r*position.yz,.73-k*(.74+1.03*flight));
    vec4 eye=modelViewMatrix*vec4(point,1.);
    spark=sin(k*3.14159)*light;
    gl_Position=projectionMatrix*eye;
    gl_PointSize=clamp((1.3+spark*3.5)*5.3/max(.1,-eye.z),1.,14.);
   }`,
      fragmentShader: `varying float spark;void main(){vec2 q=gl_PointCoord-.5;gl_FragColor=vec4(vec3(.35,3.1,1.63)*spark*exp(-dot(q,q)*25.),1.);}`,
    }),
  );
  particles.frustumCulled = false;
  arrow.add(particles);
  root.add(arrow);
  const dir = vec(),
    origin = vec(),
    tip = vec(),
    end = vec(),
    launchDir = vec();
  let launched = false,
    scale = 1;
  const stringColor = string.material.color;
  function reset() {
    arrow.visible = false;
    launched = false;
  }
  function update(unit, state, encounter) {
    const t = state.strike;
    const bolt = encounter?.bolts.find((b) => b.source === state.i);
    const charged = ramp(t, 0.27, 0.745) * (1 - ramp(t, RELEASE, RELEASE + 0.18));
    gear.material.uniforms.charge.value = charged;
    stringColor.setRGB(0.17 + 0.14 * charged, 0.2 + 0.91 * charged, 0.15 + 0.54 * charged);
    const age = encounter ? (bolt ? encounter.time - bolt.birth : -1) : t - RELEASE;
    const flying = age >= 0 && age < FLIGHT;
    const forming = t >= 0.275 && t < RELEASE;
    if (!forming && !flying) {
      reset();
      return;
    }
    arrow.visible = true;
    scale = state.scale;
    flight.value = 0;
    if (forming || !launched) {
      origin.setFromMatrixPosition(nock.matrixWorld);
      launchDir.set(-0.069, 0.064, 0).applyMatrix4(gear.matrixWorld).sub(origin).normalize();
      if (flying) {
        // A skipped frame may already show the string on its return. Use the
        // fully drawn marker, still in the archer's own coordinate system.
        origin.copy(unit.shot.releaseOrigin).applyMatrix4(unit.avatar.matrixWorld);
        launchDir.copy(unit.shot.releaseDir).transformDirection(unit.avatar.matrixWorld);
      }
      if (bolt) end.set(bolt.target.x, 1.1, bolt.target.z);
      else end.copy(origin).addScaledVector(launchDir, 4.35 * scale);
      launched = flying;
    }
    const appear = ramp(t, 0.275, 0.448);
    const opacity = forming ? appear : 1 - ramp(age, 0.328, 0.38);
    light.value = opacity * (0.42 + 0.72 * charged);
    model.material.opacity = opacity;
    arrow.scale.setScalar(scale);
    if (forming) {
      arrow.position.copy(origin);
      dir.copy(launchDir);
      arrow.scale.z *= 0.04 + 0.96 * appear;
    } else {
      const f = age / FLIGHT;
      // The leading end meets the relic on the very same simulation step.
      tip.copy(origin).addScaledVector(launchDir, LENGTH * scale);
      dir.subVectors(end, tip);
      arrow.position.lerpVectors(tip, end, f);
      arrow.position.y += 0.069 * Math.sin(f * Math.PI);
      dir.y += 0.069 * Math.PI * Math.cos(f * Math.PI);
      dir
        .normalize()
        .lerp(launchDir, 1 - ramp(f, 0, 0.18))
        .normalize();
      arrow.position.addScaledVector(dir, -LENGTH * scale);
      flight.value = ramp(age, 0, 0.067);
      light.value = opacity * 1.15;
    }
    arrow.quaternion.setFromUnitVectors(forward, dir);
  }
  reset();
  return { update, reset };
}
