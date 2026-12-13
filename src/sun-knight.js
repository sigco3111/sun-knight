import { runWeight } from './footwork.js';
import * as T from 'three';
import light from './glsl/light.glsl';

const { sin, cos, exp, max, min, atan2 } = Math;
const V = (...a) => new T.Vector3(...a);
// Render only hidden fragments, preserving the character silhouette if
// the giant briefly passes between the hero and the camera.
function radiance(avatar) {
  const parts = [];
  for (const name of ['Vesper', 'Insignia']) {
    const source = avatar.getObjectByName(name);
    const mat = new T.MeshBasicMaterial({
      color: new T.Color(1.35, 0.659, 0.124),
      depthWrite: false,
      depthFunc: T.GreaterDepth,
      opacity: 0.44,
      transparent: true,
    });
    const xray = source.isSkinnedMesh
      ? new T.SkinnedMesh(source.geometry, mat)
      : new T.Mesh(source.geometry, mat);
    if (source.isSkinnedMesh) xray.bind(source.skeleton, source.bindMatrix);
    source.add(xray);
    xray.layers.set(2);
    xray.frustumCulled = false;
    xray.renderOrder = 9;
    parts.push(xray);
  }
  return (p, b, camera) => {
    // Compare depths along the current viewing axis, including rear rolls.
    let amount = 0;
    if (b && b.hp > 0) {
      const m = camera.matrixWorld.elements,
        dx = b.x - p.x,
        dz = b.z - p.z;
      if (dx * m[8] + dz * m[10] > 0)
        amount = 1 - T.MathUtils.smoothstep(Math.abs(dx * m[0] + dz * m[2]), 0.58, 1.86);
    }
    for (const mesh of parts) {
      mesh.visible = amount > 0;
      mesh.material.opacity = 0.44 * amount;
    }
  };
}
function mantle(avatar, uniforms) {
  const outline = radiance(avatar);
  const rows = 48,
    columns = 56;
  const g = new T.PlaneGeometry(1, 1, columns, rows);
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms,
      vertexShader: `varying vec2 st;varying vec3 n,p;
  void main(){st=vec2(uv.x,1.-uv.y);p=(modelMatrix*vec4(position,1.)).xyz;n=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader:
        light +
        `
  varying vec2 st;varying vec3 n,p;
  uniform sampler2D brocade;
  void main(){
    vec3 normal=normalize(n)*(gl_FrontFacing?1.:-1.);
    vec3 view=normalize(cameraPosition-p);
    float selvedge=min(st.x,1.-st.x);
    // Sample the cathedral's woven sun separately so its round face
    // stays in proportion on the short, flared mantle.
    vec2 q=vec2((st.x-.5)*.451,(.47-st.y)*1.105);
    vec2 emblem=vec2(.16666,.621)+q;
    vec3 thread=texture2D(brocade,vec2((.009+st.x*.976)/3.,.262-.25*st.y)).rgb;
    vec3 medal=texture2D(brocade,clamp(emblem,vec2(.037,.39),vec2(.296,.861))).rgb;
    float outer=1.-smoothstep(.069,.099,selvedge);
    float mask=1.-smoothstep(.114,.128,abs(q.x));
    mask*=1.-smoothstep(.2,.23,abs(q.y));
    float filigree=smoothstep(.17,.48,mix(0.,thread.g,outer));
    float sun=smoothstep(.13,.39,medal.g)*mask;
    float edge=abs(st.y-.956);
    float hem=1.-smoothstep(.002,.002+max(fwidth(edge),.004),min(abs(edge-.018),abs(edge-.031)));
    float dots=smoothstep(.7,1.,cos(160.*st.x))*(1.-smoothstep(.005,.014,edge));
    float metal=max(sun,max(filigree,max(hem,.76*dots)));
    float weave=.93+.17*noise2(st*vec2(532.,790.));
    vec3 lit=normalize(vec3(-.61,.72,-.55));
    float side=.57+.45*dot(normal,lit);
    float rim=pow(max(0.,1.-abs(dot(normal,view))),3.);
    float shine=pow(max(0.,dot(normal,normalize(lit+view))),14.);
    float pattern=.69+.91*thread.r;
    vec3 base=vec3(.53,.009,.018)*side*pattern+vec3(.23,.023,.018)*(rim+.23*shine);
    float relief=mix(.62+.6*thread.g,.25+1.17*medal.r,sun);
    vec3 gold=vec3(1.66,.77,.146)*(.28+1.55*side*side)*relief+vec3(1.02,.78,.34)*shine;
    float contact=mix(.38,1.,smoothstep(.0,.34,p.y));
    gl_FragColor=vec4(mix(base,gold,metal)*weave*contact,1.);
  }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.layers.enable(5);
  mesh.name = 'Aurora';
  avatar.add(mesh);
  const chest = avatar.getObjectByName('Chest'),
    p = V(),
    inv = new T.Matrix4(),
    local = new T.Matrix4();
  // Integrate a hanging strip from the shoulders. The weight travels down
  // the folds with a delay. The hem can swing out without stretching the
  // length as the actor accelerates or turns in place.
  const shoulder = V(),
    cross = V();
  const weight = Array.from({ length: 9 }, () => ({ bend: 0, sweep: 0 }));
  let old = null,
    yaw = 0,
    torso = 0;
  const clamp = T.MathUtils.clamp;
  return (a, t, dt, boss, camera) => {
    outline(a, boss, camera);
    inv.copy(avatar.matrixWorld).invert();
    local.multiplyMatrices(inv, chest.matrixWorld);
    const m = local.elements;
    const twist = atan2(m[8], m[10]);
    if (old !== a || dt > 0.25) {
      old = a;
      yaw = a.yaw;
      torso = twist;
      for (const link of weight) link.sweep = link.bend = 0;
    }
    const turn = a.yaw - yaw + 0.51 * (twist - torso);
    const speed = dt > 0 ? clamp(atan2(sin(turn), cos(turn)) / dt, -11, 11) : 0;
    yaw = a.yaw;
    torso = twist;
    const motion = a.strike < 0 ? 0 : exp(-(((a.strike - 0.61) * 3.95) ** 2));
    const lunge = a.dash > 0 ? sin((1 - a.dash / 0.365) * Math.PI) : 0;
    const swing = [1, -1, 0.48, -0.73, 0.86, 0.31][a.combo] ?? 0;
    const sweep = clamp(
      speed * 0.105 + motion * swing * 0.94 - lunge * sin(a.direction - a.yaw || 0) * 1.06,
      -1.37,
      1.37,
    );
    const bend = min(
      1.24,
      (0.29 + 0.43 * runWeight(a.pace)) * a.walk +
        0.74 * lunge +
        motion * 0.94 +
        Math.abs(speed) * 0.038,
    );
    const steps = max(1, Math.ceil(dt * 100));
    for (let step = 0; step < steps; step++) {
      for (let j = weight.length - 1; j >= 0; j--) {
        const link = weight[j];
        const alpha = 1 - exp((-(j ? 36 : 16) * dt) / steps);
        link.bend += ((j ? weight[j - 1].bend : bend) - link.bend) * alpha;
        link.sweep += ((j ? weight[j - 1].sweep : sweep) - link.sweep) * alpha;
      }
    }
    const { position } = g.attributes;
    shoulder.set(0, 0.247, -0.141).applyMatrix4(local);
    p.copy(shoulder);
    const len = 1.565 / rows;
    const floorAngle = Math.acos(clamp((shoulder.y - 0.097) / 1.565, 0, 1));
    for (let j = 0; j <= rows; j++) {
      const v = j / rows,
        q = v * v,
        loc = v * (weight.length - 1);
      const k = min(weight.length - 2, Math.floor(loc));
      const breeze = T.MathUtils.lerp(weight[k].bend, weight[k + 1].bend, loc - k);
      const pull = T.MathUtils.lerp(weight[k].sweep, weight[k + 1].sweep, loc - k);
      const wave = sin(t * 4.85 - v * 6.7 + 1.13 * pull);
      const spread = 0.238 + 0.198 * v + 0.122 * breeze * v + 0.054 * sin(Math.PI * v);
      const fall =
        max(0.303 + 0.23 * v + 0.089 * wave, floorAngle - 0.084 + 0.21 * v) +
        breeze * (0.32 + 0.52 * sin(v * 1.91)) +
        0.1 * q * wave;
      const direction = clamp(
        -twist * (1 - v) * 0.67 -
          0.27 +
          0.19 * wave +
          0.12 * sin(t * 1.6 - v * 2.1) +
          pull * (0.72 + v * 0.51),
        -1.32,
        1.32,
      );
      if (j) {
        const dist = sin(fall) * len;
        p.x += dist * sin(direction);
        p.y = max(0.075, p.y - len * cos(fall));
        p.z -= dist * cos(direction);
      }
      const rotation = direction * 0.61 + 0.13 * wave;
      cross
        .set(m[0], m[1], m[2])
        .lerp(
          shoulder.set(cos(rotation), pull * -0.26 + 0.105 * wave, sin(rotation)),
          T.MathUtils.smoothstep(v, 0, 0.68),
        )
        .normalize();
      for (let i = 0; i <= columns; i++) {
        const x = (i * 2) / columns - 1;
        const swirl = sin(4.71 * t - 6.18 * v + x * 2.68);
        const fold =
          (0.031 * sin(16.35 * x - 2.07 * v + 0.64 * swirl) + 0.014 * sin(30 * x + 0.96 * wave)) *
          (0.51 + 1.03 * v);
        const hem = (0.033 * sin(14.2 * x + wave) + 0.022 * sin(23.46 * x) + 0.091 * swirl) * q;
        const width = spread * x;
        position.setXYZ(
          j * (columns + 1) + i,
          p.x + width * cross.x - fold * cross.z,
          max(0.054, p.y + width * cross.y - 0.062 * x * x * (1 - v) + hem),
          p.z + width * cross.z + fold * cross.x + 0.064 * x * x * v,
        );
      }
    }
    position.needsUpdate = true;
    g.computeVertexNormals();
  };
}

export function makeSunKnight(u) {
  u.body.material.defines.AUREATE = 1;
  u.weapon.material.defines.AUREATE = 1;
  u.cloak = mantle(u.avatar, u.body.material.uniforms);
}
