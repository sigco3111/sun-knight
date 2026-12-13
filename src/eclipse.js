// Timeline in seconds shared by the baked pose, sword and arena effects.
export const cycle = 8;
export const impactTime = 2.58;
const ramp = (t, a, b) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
export function eclipse(t) {
  const charge = ramp(t, 1.45, 2.15) * (1 - ramp(t, 2.15, 2.56));
  const strike = ramp(t, 2.14, impactTime) * (1 - ramp(t, 2.88, 4.75));
  const kneel = 1 - ramp(t, 2.83, 4.85) + ramp(t, 6, 7.85);
  return {
    kneel,
    charge,
    strike,
    raise: ramp(t, 6.04, 7.68) + 1 - ramp(t, 2.14, 2.59),
    warn: 1 - ramp(t, 2.58, 2.9) + ramp(t, 6.38, 7.94),
    hit: t - impactTime,
  };
}
