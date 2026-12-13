import { soundtrack } from './music.js';
import { impactSound } from './impact-sound.js';
// Music is dry stereo, only the shorter game effects go through the cathedral impulse.
export function score() {
  let ctx,
    bus,
    voice,
    noise,
    room,
    duck,
    impact,
    impactDip,
    musicBus,
    output,
    conduct,
    muted = false;
  const volume = { music: 75, effects: 75 };
  try {
    for (const name of Object.keys(volume)) {
      const value = Number.parseInt(localStorage.getItem('sun-knight-' + name), 10);
      if (value >= 0 && value <= 100) volume[name] = value;
    }
  } catch {
    /* file URLs and private windows can disable storage */
  }
  function setVolume(name, value) {
    if (!Object.hasOwn(volume, name)) return;
    volume[name] = Math.max(0, Math.min(100, Math.round(value)));
    if (ctx) {
      const node = name === 'music' ? musicBus : bus;
      node.gain.setTargetAtTime(level(name), ctx.currentTime, 0.02);
    }
    try {
      localStorage.setItem('sun-knight-' + name, String(volume[name]));
    } catch {}
  }
  const level = (name) => (name === 'music' ? 1 : 0.39) * (volume[name] / 75) ** 1.6;
  function start() {
    if (!window.AudioContext) return;
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    ctx = new AudioContext();
    const master = ctx.createDynamicsCompressor();
    master.threshold.value = -11;
    master.knee.value = 9;
    master.ratio.value = 5;
    master.attack.value = 0.002;
    master.release.value = 0.14;
    output = ctx.createGain();
    output.gain.value = muted ? 0 : 0.87;
    master.connect(output);
    output.connect(ctx.destination);
    musicBus = ctx.createGain();
    musicBus.gain.value = level('music');
    musicBus.connect(master);
    duck = ctx.createGain();
    impactDip = ctx.createGain();
    duck.connect(impactDip).connect(musicBus);
    conduct = soundtrack(ctx, duck);
    bus = ctx.createGain();
    bus.gain.value = level('effects');
    bus.connect(master);
    impact = impactSound(ctx);
    const buffer = (length) => ctx.createBuffer(1, Math.floor(ctx.sampleRate * length), ctx.sampleRate);
    noise = buffer(1);
    const n = noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    const response = ctx.createBuffer(2, Math.round(2.8 * ctx.sampleRate), ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const r = response.getChannelData(channel);
      for (let i = 0; i < r.length; i++) {
        const age = i / ctx.sampleRate,
          onset = Math.min(1, Math.max(0, (age - 0.026) * 18));
        r[i] = (Math.random() * 2 - 1) * onset * (1 - i / r.length) ** 4;
      }
    }
    room = ctx.createConvolver();
    room.buffer = response;
    const wet = ctx.createGain();
    wet.gain.value = 0.52;
    bus.connect(room);
    room.connect(wet);
    wet.connect(master);
  }
  function note(hz, end, dur, vol, type = 'sine', rise = 0.009, offset = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + offset,
      env = ctx.createGain(),
      air = type === 'air';
    const osc = air ? ctx.createBufferSource() : ctx.createOscillator();
    let freq = osc.frequency;
    if (air) {
      osc.buffer = noise;
      osc.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.92;
      freq = filter.frequency;
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.type = type;
      osc.connect(env);
    }
    freq.setValueAtTime(hz, t);
    freq.exponentialRampToValueAtTime(end, t + dur * 0.77);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + rise);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    env.connect(voice);
    if (air) osc.start(t, Math.random() * 0.86);
    else osc.start(t);
    osc.stop(t + dur + 0.04);
  }
  function chime(f, level) {
    [1, 1.996, 2.397, 2.991, 4.058, 5.06, 6.79].forEach((r, i) =>
      note(
        r * f,
        r * f - 0.56,
        4.66 - i * 0.54,
        level * [0.49, 0.56, 0.17, 0.29, 0.15, 0.07, 0.045][i],
        'sine',
        0.014 + i * 0.003,
      ),
    );
  }
  function dip(amount, seconds) {
    const t = ctx.currentTime;
    const gain = duck.gain;
    gain.cancelScheduledValues(t);
    gain.setTargetAtTime(amount, t, 0.028);
    gain.setTargetAtTime(1, t + seconds, 0.24);
  }
  // Charge one full impact per instant. Secondary contacts get staggered fragments.
  const last = new Map();
  function cue(e, pan = 0, viewYaw = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime,
      recent = t - (last.get(e.kind) ?? -1) < 0.052;
    last.set(e.kind, t);
    const shift = 0.9 + Math.random() * 0.2;
    voice = bus;
    // Only pan effects. Keep the stereo music bed and the shared room
    // independent from a moving character. One panner per moving source.
    const trail = (e.impact?.screenX ?? 0) * 0.24;
    if (ctx.createStereoPanner && (Math.abs(pan) > 0.035 || e.kind === 'swing' || trail)) {
      voice = ctx.createStereoPanner();
      voice.connect(bus);
      const center = pan * 0.68;
      const sweep =
        e.kind === 'swing' && e.value < 2
          ? (e.value === 0 ? -1 : 1) * Math.cos((e.yaw || 0) - viewYaw) * 0.32
          : 0;
      voice.pan.setValueAtTime(center + sweep, t);
      if (sweep) voice.pan.linearRampToValueAtTime(center - sweep, t + 0.14);
      if (trail) {
        voice.pan.setValueAtTime(center, t + 0.016);
        voice.pan.linearRampToValueAtTime(center + trail, t + 0.125);
      }
    }
    if (recent && ['ash', 'cut', 'quake'].includes(e.kind)) return;
    switch (e.kind) {
      case 'bell':
        chime(146.83, 0.14);
        break;
      case 'change':
      case 'dawn':
        dip(0.84, 0.25);
        chime(146.83, 0.22);
        note(78, 36, 1.26, 0.33, 'sine', 0.061);
        note(1200, 260, 1.38, 0.43, 'air', 0.11);
        break;
      case 'step': {
        const intensity = 0.49 + 0.51 * Math.min(1, e.value / 4.18);
        const boot = e.variant === 'left' ? 0.95 : 1.04;
        note(140 * shift * boot, 54, 0.16, 0.157 * intensity, 'sine');
        note(1100 * shift, 375, 0.17, 0.19 * intensity, 'air');
        note(5600 * shift, 3000, 0.086, 0.066 * intensity, 'air', 0.006, 0.024);
        break;
      }
      case 'spawn':
        if (recent) break;
        note(81, 43, 0.77, 0.24, 'sine', 0.06);
        note(255, 1500, 0.81, 0.31, 'air', 0.25);
        for (let i = 0; i < 4; i++)
          note(2400 * shift, 395, 0.13, 0.13, 'air', 0.004, 0.08 + i * 0.076 * shift);
        break;
      case 'warn':
        dip(0.65, 0.33);
        note(66, 116, 0.78, 0.29, 'triangle', 0.41);
        note(296, 293, 0.87, 0.109);
        note(384, 2070, 0.58, 0.35, 'air', 0.41);
        break;
      case 'echo':
        dip(0.66, 0.27);
        note(127, 232, 0.43, 0.18, 'triangle', 0.09);
        note(882, 889, 0.355, 0.098);
        note(2300, 550, 0.22, 0.25, 'air', 0.022);
        break;
      case 'open':
        note(677, 348, 0.53, 0.18, 'air');
        break;
      case 'dash':
        note(1130, 95, 0.49, 0.52, 'air', 0.085);
        note(3280, 435, 0.34, 0.14, 'air', 0.063);
        break;
      case 'swing': {
        impact.swing(voice, t, e.value);
        const [low, top, length, peak, body] = [
          [795, 2340, 0.272, 0.061, 0.375],
          [1440, 5010, 0.206, 0.052, 0.28],
          [566, 1660, 0.436, 0.085, 0.57],
          [923, 3540, 0.455, 0.075, 0.43],
          [565, 2680, 0.36, 0.071, 0.48],
        ][e.value];
        note(low * shift, 105, length, body, 'air', peak);
        note(top * shift, 463, length * 0.72, 0.156, 'air', peak * 0.88);
        if (e.value === 1) note(660 * shift, 1580, 0.159, 0.065, 'air', 0.041, 0.05);
        if (e.value >= 2) note(191, 57, 0.27, 0.192, 'sine', 0.09);
        break;
      }
      case 'bow':
        note(220, 146, 0.172, 0.133, 'triangle', 0.004);
        note(2710, 435, 0.34, 0.32, 'air', 0.012);
        break;
      case 'evade':
        chime(740, 0.117);
        note(1630, 4780, 0.48, 0.091, 'air', 0.112);
        break;
      case 'heal':
        chime(550, 0.135);
        note(824, 826, 0.9, 0.082, 'sine', 0.04, 0.105);
        note(1100, 1103, 1.08, 0.056, 'sine', 0.056, 0.225);
        break;
      case 'ward':
        note(587, 588, 0.44, 0.13, 'sine', 0.04);
        note(1175, 1174, 0.51, 0.1, 'sine', 0.035);
        note(820, 3500, 0.39, 0.16, 'air', 0.132);
        break;
      case 'parry':
        dip(0.58, 0.26);
        note(5100, 1200, 0.26, 0.68, 'air', 0.004);
        note(167, 57, 0.52, 0.56, 'triangle');
        chime(587.33, 0.31);
        break;
      case 'ember':
        dip(0.77, 0.15);
        note(160, 45, 0.58, 0.42, 'triangle', 0.02);
        note(374, 1800, 0.54, 0.61, 'air', 0.107);
        note(4600, 340, 0.45, 0.31, 'air', 0.02, 0.13);
        break;
      case 'sun':
        chime(440, 0.22);
        note(2100, 209, 0.75, 0.6, 'air');
        note(97, 34, 0.93, 0.375, 'sine', 0.025);
        note(540, 3100, 0.81, 0.18, 'air', 0.16, 0.11);
        break;
      case 'cut':
        note(860, 109, 0.29, 0.36, 'air');
        break;
      case 'ash':
        note(139 * shift, 45, 0.29, 0.235, 'triangle', 0.005);
        note(420 * shift, 134, 0.19, 0.29, 'air', 0.009);
        note(390, 2800, 0.48, 0.31, 'air', 0.11, 0.039);
        for (let i = 0; i < 4; i++)
          note(2530 + i * 350, 1730, 0.177, 0.142, 'air', 0.003, 0.078 + 0.05 * i * shift);
        break;
      case 'quake':
        note(92, 33, 1.05, 0.61, 'sine', 0.014);
        note(610, 89, 1.34, 0.72, 'air', 0.024);
        note(3200, 570, 0.41, 0.35, 'air');
        break;
      case 'hurt':
        note(119, 40, 0.57, 0.49, 'triangle');
        note(1720, 156, 0.58, 0.62, 'air');
        note(202, 116, 0.22, 0.3, 'triangle', 0.005, 0.04);
        break;
      case 'hit': {
        const primary = e.primary ?? !recent;
        impact.hit(voice, t, e, primary);
        if (primary && volume.effects > 0) {
          // Preserve any boss warning dip on the other gain stage.
          const weight = Math.min(1, ((e.impact?.power ?? 1) * level('effects')) / 0.52);
          const gain = impactDip.gain;
          gain.cancelScheduledValues(t);
          gain.setTargetAtTime(1 - 0.34 * weight, t, 0.008);
          gain.setTargetAtTime(1, t + 0.04 + 0.033 * weight, 0.084);
        }
        break;
      }
    }
  }
  function play(g, preview) {
    if (ctx) conduct(g, preview);
  }
  return {
    start,
    play,
    cue,
    volume,
    setVolume,
    get muted() {
      return muted;
    },
    mute() {
      muted = !muted;
      start();
      if (ctx) output.gain.setTargetAtTime(muted ? 0 : 0.87, ctx.currentTime, 0.024);
    },
    pause(flag) {
      if (!ctx) return;
      if (flag) ctx.suspend().catch(() => {});
      else ctx.resume().catch(() => {});
    },
  };
}
