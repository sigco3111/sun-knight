import * as T from 'three';
import { random } from './geometry.js';
import light from './glsl/light.glsl';

function particles(scene, values, uniforms, vert, frag, layer) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      values.flatMap((a) => a.slice(0, 3)),
      3,
    ),
  );
  geometry.setAttribute(
    'size',
    new T.Float32BufferAttribute(
      values.map((a) => a[3]),
      1,
    ),
  );
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: light + vert,
    fragmentShader: light + frag,
    depthWrite: false,
    depthTest: true,
    blending: T.AdditiveBlending,
    transparent: true,
  });
  const points = new T.Points(geometry, material);
  points.layers.set(layer);
  points.name = layer === 3 ? 'Wicks' : 'Incense and dust';
  points.frustumCulled = false;
  scene.add(points);
}

export function animateAir(scene, uniforms, flames) {
  particles(
    scene,
    flames,
    uniforms,
    `
  attribute float size;
  uniform float focal;
  varying vec2 motion;
  void main(){
    if(occludesView(position,true,false)){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
    float id=hash12(position.xz+vec2(position.y));
    float t=uTime*(6.+id*4.)+id*242.;
    float flicker=sin(t)*.12+.065*sin(t*3.3)+.09*sin(t*2.23);
    motion=vec2(flicker,sin(t*.58)+.41*sin(t*1.54));
    vec4 mv=modelViewMatrix*vec4(position+vec3(0.,size*.36,0.),1.);
    gl_Position=projectionMatrix*mv;
    gl_PointSize=clamp(size*focal*4.1/-mv.z,4.,190.);
  }`,
    `
  varying vec2 motion;
  void main(){
    vec2 q=(gl_PointCoord-.5)*vec2(4.1,-4.1);
    float glow=exp(-3.25*length(q))*(1.-smoothstep(1.25,2.,length(q)));
    q.y+=.36;
    q.x-=motion.y*max(.0,q.y*q.y)*.086;
    float taper=1.+smoothstep(.21,1.1,q.y)*2.1;
    float d=length(vec2(q.x*taper*2.9,(q.y-.405-motion.x*.44)*.98));
    float wick=1.-smoothstep(.147,.47+motion.x*.37,d);
    vec3 emission=vec3(7.9,3.04,.55)*wick+vec3(3.6,3.2,1.59)*(1.-smoothstep(.08,.34,d));
    emission+=vec3(.99,.281,.036)*glow;
    gl_FragColor=vec4(emission*(1.+motion.x),1.);
  }`,
    3,
  );

  const rnd = random(244),
    motes = [];
  for (let i = 0; i < 5400; i++)
    motes.push([(rnd() - 0.5) * 21, rnd() * 9, (rnd() - 0.5) * 42, 0.005 + rnd() ** 4 * 0.028]);
  particles(
    scene,
    motes,
    uniforms,
    `
  attribute float size;
  uniform float focal;
  varying vec3 radiance;
  void main(){
    vec3 p=position;
    float a=position.x*7.+position.z;
    p.x+=.36*sin(.49*uTime+a)+.18*sin(.82*uTime+a*.54);
    p.z+=.24*cos(.3*uTime+a);
    p.y=mod(p.y+.41*sin(.35*uTime+a)+uTime*(.056+.028*cos(a)),9.);
    vec3 sun=transmission(p,4.7)*visibility(p);
    vec4 mv=modelViewMatrix*vec4(p,1.);
    float px=size*focal/max(.01,-mv.z);
    gl_Position=projectionMatrix*mv;
    gl_PointSize=clamp(px*1.58,1.14,8.);
    radiance=(sun*2.17+vec3(.157,.132,.095))*(.61+.39*sin(1.8*uTime+a))*smoothstep(.11,1.32,px)*smoothstep(1.,5.,-mv.z);
  }`,
    `
  varying vec3 radiance;
  void main(){
    float d=length(gl_PointCoord-.5);
    gl_FragColor=vec4(radiance*(1.-smoothstep(.065,.495,d)),1.);
  }`,
    4,
  );
}
