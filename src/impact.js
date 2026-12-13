// The simulation owns hit confirmation. Camera, sound, character pose and
// particles all use the same snapshot, even if the target dies on this tick.
const profiles = [
  // sweep, vertical tangent, strength, number of 120 Hz ticks to hold
  [0.92, -0.39, 0.78, 5],
  [-0.94, 0.36, 0.69, 4],
  [0.35, -0.98, 1.22, 10],
  [0, 0.38, 1.26, 8],
  [0.39, 0.94, 1.12, 8],
  [0, 0.46, 0.98, 7],
];

// Displacement is purely visual. Share the landing with the particle
// system and sound so fragments follow the body to the floor.
export function flight(a) {
  const h = a.impact;
  const force = Math.min(1.38, Math.max(0.5, h.power / a.scale));
  const scatter = Math.sin(h.seed * 24.71);
  const hang = 0.269 + 0.076 * force + 0.052 * h.lift + 0.023 * scatter;
  const range = (h.combo >= 2 ? 1.08 : 0.72) * force * (1 + 0.17 * h.lift + 0.09 * scatter);
  const side = h.side * 0.77;
  const scale = range / Math.hypot(1, side);
  return {
    hang,
    scatter,
    x: (h.dx + h.dz * side) * scale,
    z: (h.dz - h.dx * side) * scale,
  };
}

export function contact(g, a, e, combo, block, weak) {
  const p = g.hero;
  const [side, lift, force, ticks] = profiles[combo];
  const kill = a.hp === 0;
  const angle = Math.atan2(a.x - p.x, a.z - p.z);
  // The particle simulation is world-space. Project the same impulse into
  // the current view for camera kick, damage labels and the stereo tail.
  const view = angle - g.view.yaw;
  const dx = Math.sin(angle),
    dz = Math.cos(angle);
  const radius = a.r * (block ? 1.14 : 0.82);
  const power = Math.min(
    1.5,
    force * (block ? 0.74 : weak ? 1.23 : a.role === 'boss' ? 0.9 : 1) + (kill ? 0.2 : 0),
  );
  const h = {
    x: a.x - dx * radius,
    z: a.z - dz * radius,
    y: Math.min(a.scale * (1.18 + 0.095 * lift), 1.58),
    dx,
    dz,
    screenX: Math.cos(view) * side + 0.36 * Math.sin(view),
    screenY: lift * 0.82 - 0.36 * Math.cos(view),
    side,
    lift,
    power,
    kill,
    block,
    weak,
    combo,
    heavy: combo >= 2 || weak || kill,
    start: g.fxTime,
    seed: ++g.contactCount,
  };
  a.impact = e.impact = h;
  if (kill && a.role !== 'boss') h.flight = flight(a);
  // A group hit has a single lead sound and camera impulse. Never add
  // several stops or several shakes just because a sweep caught a crowd.
  const previous = g.contact;
  const sameTick = previous?.impact.start === h.start;
  e.primary = !sameTick || previous.impact.power < power;
  if (e.primary) {
    if (sameTick) previous.primary = false;
    g.contact = e;
  }
  const hold = (block ? 3 : ticks) + (kill || weak ? 2 : 0);
  g.freeze = Math.max(g.freeze, hold / 120);
}

// The camera moves on the presentation clock during the pose hold. Use
// camera-local translations after lookAt so the aim point doesn't cancel them.
export function accent(camera, g) {
  const h = g.contact?.impact;
  if (!h || g.reducedMotion || g.scene) return;
  const t = g.fxTime - h.start;
  if (t < 0 || t >= 0.34) return;
  const { screenX: x, screenY: y } = h;
  const strength = h.power * (g.boss ? 0.18 : g.training ? 0.4 : 0.56) * Math.min(1, camera.aspect);
  const impulse = Math.exp(-t * 17) * strength;
  const kick = impulse * Math.sin(65 * t + 0.56);
  const ring = impulse * Math.sin(109 * t + 0.4);
  camera.translateX(-0.15 * x * kick + 0.024 * ring);
  camera.translateY(-0.128 * y * kick - 0.045 * ring);
}
