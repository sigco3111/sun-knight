// Synthesize short, dry layers once. One source per layer at contact keeps
// the attack samples aligned, including when several enemies are hit together.
export function impactSound(ctx) {
  const { sin, exp, PI, tanh, min } = Math;
  const rate = 44100,
    turn = PI * 2;
  let seed = 29371;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function layer(seconds, fill) {
    const buffer = ctx.createBuffer(1, Math.ceil(seconds * rate), rate);
    const data = buffer.getChannelData(0);
    // Excite several resonances with slightly different attack and decay
    // times. Late arrivals give metal and fragments a physical size.
    function mode(delay, hz, decay, amp, drop = 0) {
      let phase = random() * turn;
      const step = (turn * hz) / rate,
        release = exp(-1 / (decay * rate)),
        fall = exp(-1 / (rate * 0.012));
      for (let i = Math.floor(delay * rate); i < min(data.length, (delay + decay * 6) * rate); i++) {
        data[i] += amp * sin(phase);
        phase += step * (1 + drop);
        drop *= fall;
        amp *= release;
      }
    }
    fill(data, mode);
    // Remove DC after soft saturation, with a short taper on both cuts.
    let dc = 0;
    for (let i = 0; i < data.length; i++) {
      const v = tanh(data[i]);
      dc += 0.004 * (v - dc);
      data[i] = (v - dc) * min(1, i / 10, (data.length - i) / 570);
    }
    return buffer;
  }
  const body = layer(0.32, (data, mode) => {
    mode(0.001, 83, 0.056, 1.46, 1.94);
    mode(0.003, 138, 0.042, 0.81, 0.36);
    mode(0, 273, 0.025, 0.76, 0.48);
    let lo = 0,
      mid = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate,
        n = random() * 2 - 1;
      mid += (n - mid) * 0.15;
      lo += (mid - lo) * 0.032;
      data[i] += 12 * lo * exp(-t * 19) + 5 * mid * exp(-t * 44);
    }
  });
  const crack = layer(0.174, (data, mode) => {
    for (const dt of [0, 0.004, 0.012, 0.032]) {
      const a = exp(-dt * 52);
      mode(dt, 360 + random() * 410, 0.012, a, 0.29);
      let f = 0;
      for (let i = Math.floor(dt * rate); i < data.length; i++) {
        const t = i / rate - dt,
          n = random() * 2 - 1;
        f += (0.25 + 0.61 * exp(-t * 126)) * (n - f);
        data[i] += f * a * (1.96 * exp(-t * 96) + 0.4 * exp(-t * 22));
      }
    }
  });
  function clatter(metal, guard) {
    return layer(metal ? 0.63 : 0.32, (data, mode) => {
      const pitch = guard ? 1.34 : metal ? 0.91 : 1;
      for (const [i, f] of [346, 511, 897, 1409, 1941, 3127, 3653, 4777, 5201].entries()) {
        // A shield rings freely, while fitted plate damps the resonance.
        const decay = guard ? 0.05 + random() * 0.058 : metal ? 0.02 + random() * 0.035 : 0.016;
        mode(random() * 0.005, f * pitch, decay, 0.3 / (1 + i * 0.19));
        if (metal) mode(random() * 0.008, f * pitch * (1.02 + random() * 0.045), decay * 0.8, 0.116);
      }
      for (let i = 0; i < 13; i++) {
        const delay = 0.011 + i * i * 0.00106 + random() * 0.015;
        const vol = (metal ? 0.61 : 0.83) * exp(-delay * (metal ? 12 : 8.5));
        const f = (metal ? 1240 : 510) + random() * 1400;
        mode(delay, f, metal ? 0.021 : 0.007, vol * 0.58);
        mode(delay, f * 2.19, 0.006, vol * 0.36);
        for (let j = 0; j < 510; j++)
          data[Math.floor(delay * rate) + j] += (random() * 2 - 1) * vol * exp(-j / 125);
      }
    });
  }
  const bone = clatter(false, false),
    plate = clatter(true, false),
    shield = clatter(true, true);
  const rush = layer(0.26, (data) => {
    let low = 0,
      mid = 0,
      high = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate,
        n = random() * 2 - 1;
      const near = exp(-((t - 0.063) ** 2) / 0.00072),
        tail = exp(-((t - 0.08) ** 2) / 0.004);
      low += (n - low) * 0.044;
      mid += (n - mid) * (0.05 + 0.17 * near);
      high += (n - high) * (0.24 + 0.34 * near);
      data[i] = low * tail * 4 + (mid - low) * near * 2.4 + (high - mid) * near * 0.65;
    }
  });
  function play(dest, t, sample, pitch, amp) {
    const src = ctx.createBufferSource(),
      gain = ctx.createGain();
    src.buffer = sample;
    src.playbackRate.value = pitch;
    gain.gain.value = amp;
    src.connect(gain).connect(dest);
    src.start(t);
  }
  return {
    swing(dest, t, combo) {
      const pitch = [1.04, 1.27, 0.84, 0.94, 0.91][combo];
      play(dest, t, rush, pitch * (0.963 + 0.074 * random()), combo < 2 ? 0.4 : 0.57);
    },
    hit(dest, t, e, primary) {
      const { power = 1, kill, combo = e.combo, heavy = combo >= 2, block, weak } = e.impact ?? {};
      const dry = e.role === 'vesper' || e.role === 'archer';
      const material = block ? shield : dry ? bone : plate;
      const rateScale = 0.92 + 0.16 * random();
      if (!primary) {
        play(dest, t + 0.012 + 0.04 * random(), material, rateScale * 1.29, 0.32);
        return;
      }
      const pitch = rateScale * (combo === 1 ? 1.21 : heavy ? 0.83 : 1);
      const force = (0.6 + 0.27 * power) * (combo >= 3 ? 0.82 : 1);
      play(dest, t, crack, pitch, force * (dry ? 1.12 : 0.93));
      play(dest, t + 0.001, body, pitch, force * (block ? 0.51 : heavy ? 1.14 : 0.91));
      play(
        dest,
        t + 0.003,
        material,
        rateScale * (weak ? 1.27 : combo === 1 ? 1.16 : combo === 2 ? 0.82 : 1),
        force * (dry ? 0.89 : block ? 0.95 : 0.61),
      );
      if (heavy || kill) play(dest, t + 0.034, crack, 0.46 * rateScale, 0.48 * force);
      if (weak) play(dest, t + 0.045, shield, 1.46 * rateScale, 0.32);
      if (kill) {
        // Falling debris arrives in two waves after the initial break.
        play(dest, t + 0.077, bone, 0.81 * rateScale, 0.62);
        play(dest, t + 0.155 + random() * 0.06, bone, 1.23 * rateScale, 0.46);
      }
    },
  };
}
