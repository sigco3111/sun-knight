// Contact, release and recovery are separate from the simulation clock.
// Strictly monotone cubic Hermite. The derivative grows through the pose
// changes, peaks at contact and eases to zero when the weight comes home.
const hit = 0.59,
  end = 1.46;
export const specials = { ember: 4, ward: 5, sun: 3 };
export const combinations = [
  {
    clip: 'Rake',
    contact: 0.238,
    end: 0.54,
    link: 0.41,
    damage: 19,
    range: 2.05,
    arc: 1.39,
    advance: 0.43,
  },
  {
    clip: 'Return',
    contact: 0.252,
    end: 0.573,
    link: 0.443,
    damage: 23,
    range: 2.03,
    arc: 1.66,
    advance: 0.37,
  },
  {
    clip: 'Zenith',
    contact: 0.35,
    end: 0.736,
    link: 0.65,
    damage: 35,
    range: 2.29,
    arc: 1.32,
    advance: 0.6,
  },
  {
    clip: 'Corona',
    contact: 0.423,
    end: 0.88,
    link: 0.81,
    damage: 85,
    range: 4.85,
    arc: Math.PI,
    advance: 0.1,
    cost: 60,
  },
  {
    clip: 'Ember',
    contact: 0.36,
    end: 0.752,
    link: 0.66,
    damage: 49,
    range: 3.36,
    arc: 0.92,
    advance: 1.47,
    cd: 4.6,
  },
  {
    clip: 'Aegis',
    contact: 0.23,
    end: 0.695,
    link: 0.54,
    damage: 42,
    range: 3.75,
    arc: Math.PI,
    advance: 0,
    cd: 5.4,
  },
];
export const rhythms = {
  vesper: [0.449, 0.957],
  guard: [0.603, 1.192],
  knight: [0.496, 1.015],
  king: [0.676, 1.316],
  boss: [0.739, 1.37],
};
function curve(a, b, v0, v1, t) {
  return a + (b - a) * t * t * (3 - 2 * t) + t * (1 - t) * (v0 * (1 - t) - v1 * t);
}
export function clipTime(elapsed, contact, duration, tempo = 1) {
  const tail = duration - contact;
  const spike =
    Math.min(Math.max((hit / contact) * 1.76, 1.26 / tail), ((end - hit) / tail) * 1.92) * tempo;
  if (elapsed <= contact) {
    const n = Math.max(0, elapsed / contact);
    // Ease into the wind-up, briefly hold the silhouette, accelerate
    // through the strike without a flat spot where the effects fire.
    return n < 0.56
      ? curve(0, 0.318, 0, 0.125, n / 0.56)
      : curve(0.318, hit, (0.125 * 0.44) / 0.56, spike * contact * 0.44, (n - 0.56) / 0.44);
  }
  const n = Math.min(1, (elapsed - contact) / tail);
  return n < 0.34
    ? curve(hit, 0.881, spike * tail * 0.34, 0.193, n / 0.34)
    : curve(0.881, end, (0.193 * 0.66) / 0.34, 0, (n - 0.34) / 0.66);
}
export function sampleEnemy(role, t) {
  if (!rhythms[role] || t < 0) return t;
  return clipTime(t, ...rhythms[role]);
}
export const bossClips = {
  cleave: 'Rake',
  cross: 'Rift',
  stars: 'Summon',
  halo: 'Halo',
  burst: 'EclipseWave',
};
export function bossClock(b) {
  const { attack: t, wind, last, pattern } = b;
  if (t < 0) return -1;
  const follow = last - wind;
  if (t < wind) {
    // Never stretch the fast contact into a long hold for a slow warning.
    const gather = pattern === 'stars' ? 0.26 : 0.302;
    if (t < wind - gather) return curve(0, 0.357, 0.08, 0.18, t / (wind - gather));
    return curve(0.357, hit, (0.18 * gather) / (wind - gather), 0.58, (t - wind + gather) / gather);
  }
  if (t < last - 0.0001) {
    const repeats = Math.round(follow / 0.85),
      cycle = follow / repeats;
    const q = ((t - wind) % cycle) / cycle;
    // A recoil and second casting pulse for each delayed shock wave.
    if (q < 0.24) return curve(hit, 0.79, cycle * 0.24 * 1.86, 0, q / 0.24);
    if (q < 0.71) return curve(0.79, 0.445, 0, 0, (q - 0.24) / 0.47);
    return curve(0.445, hit, 0, 0.29 * cycle * 1.86, (q - 0.71) / 0.29);
  }
  const n = Math.min(1, (t - last) / 0.59);
  return curve(hit, end, 1.11, 0, n);
}
