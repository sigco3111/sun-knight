// One clock for the baked archer, preview and fixed-step encounter.
export const RELEASE = 0.876;
export const FLIGHT = 0.38;
export const LENGTH = 0.785;
export const REST = [0, 0.064, -0.282];
export const DRAWN = [-0.068, 0.064, -0.626];

export function ramp(t, a, b) {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

export function drawWeight(t) {
  if (t <= RELEASE) return ramp(t, 0.34, 0.739);
  const age = t - RELEASE;
  if (age < 0.058) return 1 - ramp(age, 0, 0.058);
  return (
    0.054 * Math.sin((age - 0.058) * 71) * Math.exp(-(age - 0.058) * 23) * (1 - ramp(age, 0.18, 0.27))
  );
}
