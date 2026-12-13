import { MathUtils } from 'three';

const { clamp, lerp, degToRad, radToDeg } = MathUtils;
const tau = Math.PI * 2;
const shortest = (angle) => MathUtils.euclideanModulo(angle + Math.PI, tau) - Math.PI;

// Explicit lenses for the scene compositions. Only a change of shot
// changes focal length. Orbit, pan and dolly all operate in metres.
export const shots = [
  { x: 0, y: 0, z: 0, yaw: 0.212, pitch: 0.393, radius: 21.5, lens: 1, shift: 1 },
  { x: 0, y: 0.82, z: -9.3, yaw: -0.19, pitch: 0.177908, radius: 15.33386, lens: 1, shift: 6.5 / 12 },
  {
    x: -0.15,
    y: 2.63,
    z: -3.4,
    yaw: 1.103,
    pitch: -0.044602,
    radius: 9.96997,
    lens: 0.546171,
    shift: 9.67 / 12,
  },
  { x: 0, y: 0, z: 0, yaw: 0.04, pitch: 1.18, radius: 14.49266, lens: 0.616709, shift: 1 },
  {
    x: 0,
    y: 3.17,
    z: -0.65,
    yaw: Math.PI - 0.123,
    pitch: -0.065612,
    radius: 15.9243,
    lens: 0.742204,
    shift: 1,
  },
  { x: 0, y: 0.933, z: 0, yaw: 0.33, pitch: 0.072, radius: 5.04, lens: 1, shift: 0 },
  { x: 0, y: 1.608, z: 0.08, yaw: -0.245, pitch: 0.008, radius: 3.65, lens: 2.01, shift: 0 },
  { x: 0, y: 0.52, z: 0, yaw: 0.23, pitch: 0.628, radius: 19.9, lens: 1, shift: 0.36 },
  { x: 0, y: 1.21, z: 0, yaw: 0, pitch: 0.078, radius: 10.92, lens: 1, shift: 0 },
  { x: 0, y: 2.59, z: 0.21, yaw: 0.209, pitch: 0.117, radius: 15.65, lens: 1, shift: 0 },
  { x: 0, y: 2.62, z: 0, yaw: -0.117, pitch: 0.085, radius: 15.55, lens: 1, shift: 0 },
  { x: 0, y: 4.52, z: 0.13, yaw: -0.19, pitch: -0.024, radius: 9.36, lens: 1.91, shift: 0 },
  { x: -1.46, y: 4.005, z: 0.2, yaw: -0.19, pitch: 0.386, radius: 3.98, lens: 2.25, shift: 0 },
  { x: 1.077, y: 0.258, z: 0.984, yaw: 0.916, pitch: 0.198, radius: 4.21, lens: 2.09, shift: 0 },
  { x: 0, y: 1.0, z: 0.11, yaw: -0.84, pitch: 0.068, radius: 5.12, lens: 1, shift: 0 },
  { x: 0, y: 1.065, z: 0.32, yaw: 0.62, pitch: 0.105, radius: 6.38, lens: 1, shift: 0 },
  { x: 0, y: 1.305, z: 0.35, yaw: 0.72, pitch: 0.085, radius: 7.64, lens: 1, shift: 0 },
  { x: 0, y: 1.16, z: 0.28, yaw: -0.73, pitch: 0.102, radius: 6.98, lens: 1, shift: 0 },
  // Include both ends of the overhead Ember follow-through, even on a tall phone.
  { x: 0, y: 1.317, z: 0.28, yaw: -0.73, pitch: 0.164, radius: 8.26, lens: 1, shift: 0 },
];
for (const [i, shot] of shots.entries())
  shot.gallery =
    i === 8 ? 1 : i === 9 || i === 13 ? 0.5 : i === 10 || i === 12 ? 0.55 : i >= 15 ? 0.44 : 0;
const fields = Object.keys(shots[0]);
shots[18].gallery = 0.64;
export const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE']);

// A rounded limit has a continuous first derivative where a clear orbit
// starts following the walls, including the corners of the nave.
function stopAt(a, b, band) {
  const overlap = Math.max(0, band - Math.abs(a - b));
  return Math.min(a, b) - (overlap * overlap) / (4 * band);
}

// The eye can move outside the shell. A wall between the eye and the
// interior is cut away in the material shader. Limit the boom only when a
// corner ray would miss the playable room altogether.
const bounds = [
  [-11.06, 11.06],
  [0, 13.8],
  [-16.64, 21.43],
];
function clearance(v, aspect = v.aspect ?? 16 / 9) {
  const cp = Math.cos(v.pitch),
    sp = Math.sin(v.pitch);
  const sy = Math.sin(v.yaw),
    cy = Math.cos(v.yaw);
  const boom = [cp * sy, sp, cp * cy],
    center = [v.x, v.y, v.z];
  const half = 0.5 / focal(v, aspect);
  const sx = 0.04 * v.shift * clamp((aspect - 0.59) * 1.76, 0, 1);
  const syOff = 0.239 * v.shift * Math.min(1, aspect / 1.47);
  let limit = 100;
  const ray = [0, 0, 0];
  for (const u of [-1, 1]) {
    const h = half * aspect * (u + sx);
    for (const w of [-1, 1]) {
      const k = half * (w + syOff);
      ray[0] = h * cy - sy * (cp + k * sp);
      ray[1] = k * cp - sp;
      ray[2] = -h * sy - cy * (cp + k * sp);
      // Slab intersection in terms of the unknown boom length d:
      // center + d * boom + t * ray must reach each entry before any exit.
      for (let i = 0; i < 3; i++) {
        const b = Math.abs(boom[i]);
        const margin = Math.abs(bounds[i][Number(boom[i] > 0)] - center[i]);
        if (b * limit <= margin) continue;
        const entry = -Math.sign(boom[i]) * ray[i];
        if (entry <= 0) {
          limit = margin / b;
          continue;
        }
        for (let j = 0; j < 3; j++) {
          if (j === i) continue;
          const exit = Math.abs(ray[j]);
          const slope = b * exit + Math.sign(ray[j]) * boom[j] * entry;
          if (slope <= 0) continue;
          const edge = Math.abs(bounds[j][Number(ray[j] > 0)] - center[j]);
          limit = Math.min(limit, (margin * exit + edge * entry) / slope);
        }
      }
    }
  }
  return limit;
}

function distance(v) {
  const limit = clearance(v);
  return stopAt(v.radius, limit, Math.min(1.95, 0.15 * limit));
}

function focal(v, aspect) {
  const wide = Math.min(1.012, 0.72 + (0.28 * aspect) / (16 / 9), aspect * 0.876);
  const fit = lerp(
    lerp(Math.min(1, aspect * 1.77), wide, clamp(v.shift * 2, 0, 1)),
    Math.min(1, aspect * 0.59),
    v.gallery ?? 0,
  );
  return Math.max(0.5 / Math.tan(degToRad(44.5)), 2.012 * v.lens * fit);
}

export function projectCamera(camera, v, aspect) {
  v.aspect = aspect;
  const d = distance(v),
    ground = d * Math.cos(v.pitch);
  camera.position.set(
    v.x + ground * Math.sin(v.yaw),
    Math.max(0.44, v.y + d * Math.sin(v.pitch)),
    v.z + ground * Math.cos(v.yaw),
  );
  camera.lookAt(v.x, v.y, v.z);
  camera.aspect = aspect;
  camera.fov = radToDeg(2 * Math.atan(0.5 / focal(v, aspect)));
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8] = 0.04 * v.shift * clamp((aspect - 0.59) * 1.76, 0, 1);
  camera.projectionMatrix.elements[9] = 0.239 * v.shift * Math.min(1, aspect / 1.47);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld();
}

// Exact integration of a first-order velocity response for a fixed key state.
// The distance travelled does not depend on OS key repeat or the refresh rate.
function integrate(velocity, axis, wanted, dt) {
  const speed = velocity[axis];
  const time = wanted === 0 ? 0.034 : 0.069;
  const difference = speed - wanted;
  const response = -Math.expm1(-dt / time);
  let next = speed - difference * response;
  if (wanted === 0 && Math.abs(next) < 0.0005) next = 0;
  velocity[axis] = next;
  return wanted * dt + difference * time * response;
}

export class CameraRig {
  constructor() {
    this.pose = { ...shots[0] };
    this.keys = new Set();
    this.velocity = { right: 0, forward: 0, lift: 0 };
    this.zoom = 0;
    this.transition = null;
    this.changed = true;
  }

  interrupt() {
    this.transition = null;
    this.zoom = 0;
    this.changed = true;
  }

  clear() {
    this.keys.clear();
    this.velocity.right = this.velocity.forward = this.velocity.lift = 0;
    this.interrupt();
  }

  choose(index) {
    if (!shots[index]) return;
    this.clear();
    const from = { ...this.pose },
      to = { ...shots[index] };
    const arc = shortest(to.yaw - from.yaw);
    to.yaw = from.yaw + arc;
    const displacement = Math.hypot(
      from.x - to.x,
      from.y - to.y,
      from.z - to.z,
      from.radius - to.radius,
    );
    const length = Math.max(Math.hypot(arc, to.pitch - from.pitch) / Math.PI, displacement / 18);
    this.transition = { from, to, elapsed: 0, duration: 0.43 + 0.78 * Math.sqrt(Math.min(1, length)) };
  }

  key(code, pressed) {
    if (!movementKeys.has(code)) return false;
    if (pressed) {
      if (this.transition) this.interrupt();
      this.keys.add(code);
    } else this.keys.delete(code);
    return true;
  }

  orbit(dx, dy, width, height) {
    this.interrupt();
    const v = this.pose;
    const scale = clamp(v.radius / 16, 0.61, 1);
    v.yaw = shortest(v.yaw - (dx * scale * 2.85) / Math.max(width, 590));
    // Positive drag reveals more of the ground. Below the horizon the eye
    // must stay above the slabs, even when pivoting from a raised shot.
    const bottom = Math.max(-0.63, Math.asin(clamp((0.5 - v.y) / v.radius, -1, 1)));
    v.pitch = clamp(v.pitch + (dy * scale * 1.29) / Math.max(height, 410), bottom, 1.36);
  }

  pan(right, forward) {
    const v = this.pose;
    const c = Math.cos(v.yaw),
      s = Math.sin(v.yaw);
    v.x = clamp(v.x + c * right - s * forward, -5.8, 5.8);
    v.z = clamp(v.z - s * right - c * forward, -12.9, 11.4);
    this.changed = true;
  }

  drag(dx, dy, width, height) {
    this.interrupt();
    const v = this.pose;
    const metres = distance(v) / (height * focal(v, width / height));
    // Cap the depth multiplier near the horizon to keep panning controllable.
    this.pan(-dx * metres, (dy * metres) / Math.max(0.38, Math.sin(v.pitch)));
  }

  dolly(logStep, instant = false) {
    if (this.transition) this.interrupt();
    // A trackpad can produce many deltas within one displayed frame.
    this.zoom = clamp(this.zoom + logStep, -0.48, 0.48);
    if (instant) this.stepZoom(1);
  }

  stepZoom(blend) {
    const v = this.pose;
    const step = blend * this.zoom;
    this.zoom -= step;
    if (Math.abs(this.zoom) < 0.00001) this.zoom = 0;
    const limit = clearance(v);
    // Start zooming in from the visible point even after a wall shortened the boom.
    const start = Math.min(v.radius, limit + Math.min(1.95, 0.15 * limit));
    v.radius = clamp(start * Math.exp(step), 3.6, 26);
    this.changed = true;
  }

  update(dt) {
    const v = this.pose;
    if (this.transition) {
      const t = this.transition;
      t.elapsed += dt;
      const s = clamp(t.elapsed / t.duration, 0, 1);
      const eased = s * s * s * (10 + s * (6 * s - 15));
      for (const name of fields) v[name] = lerp(t.from[name], t.to[name], eased);
      if (s >= 1) {
        this.transition = null;
        v.yaw = shortest(v.yaw);
      }
      this.changed = true;
    }
    if (this.zoom) this.stepZoom(-Math.expm1(-dt / 0.056));
    const vel = this.velocity;
    if (this.keys.size || vel.right || vel.forward || vel.lift) {
      const key = (code) => Number(this.keys.has(code));
      const x = key('KeyD') - key('KeyA'),
        z = key('KeyW') - key('KeyS');
      const speed = clamp((distance(v) * 0.231) / v.lens, 1.3, 6.8) / Math.max(1, Math.hypot(x, z));
      const right = integrate(vel, 'right', x * speed, dt);
      const forward = integrate(vel, 'forward', z * speed, dt);
      const lift = integrate(vel, 'lift', (key('KeyE') - key('KeyQ')) * 3.5, dt);
      if (right || forward) this.pan(right, forward);
      if (lift) {
        const eyeHeight = v.y + v.radius * Math.sin(v.pitch);
        const run = v.radius * Math.cos(v.pitch);
        v.y = clamp(v.y + lift, 0, 7);
        v.pitch = clamp(Math.atan2(eyeHeight - v.y, run), -0.63, 1.36);
        v.radius = Math.hypot(eyeHeight - v.y, run);
        this.changed = true;
      }
    }
    const changed = this.changed;
    this.changed = false;
    return changed;
  }
}
