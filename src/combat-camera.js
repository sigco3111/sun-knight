// Only input changes the viewing angles. Neither combatant's facing, attack
// pattern nor the direction of a dodge should ever turn the camera.
const { sin, cos, max, min, exp, PI, hypot, tan } = Math;
const clamp = (v, lo, hi) => max(lo, min(hi, v));

export function combatView(mode = 'wave') {
  return {
    yaw: mode === 'boss' ? PI / 4 : 0,
    pitch: mode === 'wave' ? 0.548 : 0.326,
    zoom: 1,
  };
}

export function orbitView(view, dx, dy, width, height) {
  const yaw = view.yaw - (dx * 2.85) / max(width, 650);
  view.yaw = Math.atan2(sin(yaw), cos(yaw));
  view.pitch = clamp(view.pitch + (dy * 1.16) / max(height, 440), 0.055, 1.16);
}

// Round the edge of the framing margin. Walking across it should not cause
// a sudden change in the speed of the camera.
function excess(value, band) {
  if (value <= -band) return 0;
  if (value >= band) return value;
  return (value + band) ** 2 / (4 * band);
}

export function combatShot(g, dt, aspect) {
  const p = g.hero;
  const view = g.view;
  const { yaw, pitch, zoom } = view;
  const sx = sin(yaw),
    sz = cos(yaw);
  const boss = g.boss;
  const target = boss || (g.training && g.enemies[0]);
  const follow = 1 - exp(-dt * 9);
  let x, y, z, distance;
  let shift = 0;
  let fov = 40;
  if (target) {
    // Match the sparring lens and downward angle. The giant requires more
    // headroom, but we can keep the eye level through the whole exchange.
    const dx = p.x - target.x,
      dz = p.z - target.z;
    view.dx ??= dx;
    view.dz ??= dz;
    view.dx += (dx - view.dx) * follow;
    view.dz += (dz - view.dz) * follow;
    // Ease the fighters' motion before applying the user's yaw. Bias the
    // framing toward the nearer feet so they stay above the skill bar.
    const depth = view.dx * sx + view.dz * sz;
    const weight = boss ? 0.5 : 0.54;
    shift = boss
      ? excess(max(-depth * weight + 0.27, depth * (1 - weight) - 0.46), 0.64)
      : excess(max(-depth * weight, depth * (1 - weight)) - 0.86, 0.36);
    x = target.x + weight * dx;
    z = target.z + weight * dz;
    y = boss ? 2.84 : 1.03;
    const base = (boss ? 12 : 6.65) * zoom;
    if (boss) fov += 25 * clamp((1 - aspect) / 0.55, 0, 1);
    // Only pull back if the pair would spill over the sides of a narrow
    // viewport, or if they separate beyond normal sparring range.
    const width = aspect * tan((fov * PI) / 360) * 0.91;
    const separation = hypot(dx, dz);
    const fit = (separation * 0.5 + (boss ? 0.82 : 1.14)) / width;
    const spread = boss ? fit : max(fit, 3.65 + 0.76 * separation);
    distance = base + excess(spread - base, 0.42);
  } else {
    x = 0.76 * p.x;
    z = 0.73 * p.z;
    y = 0.848;
    distance = clamp(1.067 / aspect, 1, 2.16) * 11.66 * zoom;
  }

  // Dampen the anchor and wheel only. Interpolating the eye in world space
  // during an orbit cuts across the circle and causes unintended zoom.
  view.x ??= x;
  view.z ??= z;
  view.x += (x - view.x) * follow;
  view.z += (z - view.z) * follow;
  view.radius ??= distance;
  view.radius += (distance - view.radius) * (1 - exp(-dt * 7));
  x = view.x + shift * sx;
  z = view.z + shift * sz;
  const ground = view.radius * cos(pitch);
  return [
    x + ground * sx,
    y + view.radius * sin(pitch),
    z + ground * sz,
    x, y, z, fov,
  ];
}
