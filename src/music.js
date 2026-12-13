// The source MP3s stay unmodified. Times are for the decoded stereo masters in art/music.
// Each pair marks matching phrases. Overlap the last 640 ms once, before looping.
const seams = {
  vigil: [13.96, 85.96],
  procession: [16.58, 78],
  eclipse: [13.12, 93.88],
  cinders: [57.92, 84.6],
};

// track, entry point, gain, fade-in, fade-out of the previous cue
const cues = {
  vigil: ['vigil', 0, 0.34, 0.14, 0.85],
  legion: ['procession', 0, 0.31, 0.032, 0.58],
  descent: ['eclipse', 0, 0.29, 0.04, 0.49],
  eclipse: ['cinders', 53.18, 0.3, 0.63, 0.77],
  dawn: ['vigil', 63.85, 0.27, 0.77, 0.76],
  fallen: ['vigil', 13.65, 0.24, 1.2, 0.57],
};
// These are the in-game edit points, including the second phase choir.
export const chapters = [
  ['vigil', '첫 빛의 기도', '메인 테마'],
  ['legion', '철의 행렬', '해골 군단'],
  ['descent', '일식의 기사', '보스 1단계'],
  ['eclipse', '검은 왕관의 왈츠', '보스 2단계'],
];

export function cueFor({ mode, boss, phase }) {
  if (mode === 'ending' || mode === 'victory') return 'dawn';
  if (mode === 'fallen' || mode === 'defeat') return 'fallen';
  if (mode === 'title' || mode === 'intro') return 'vigil';
  if (boss) return phase === 2 ? 'eclipse' : 'descent';
  return 'legion';
}

export function stitch(buffer, id) {
  const [a, b] = seams[id].map((t) => Math.round(t * buffer.sampleRate));
  const blend = Math.round(0.64 * buffer.sampleRate);
  if (b + blend >= buffer.length) return { buffer, start: 0, end: buffer.duration };
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const pcm = buffer.getChannelData(c);
    for (let i = 0; i < blend; i++) {
      const phase = (i / (blend - 1)) * Math.PI * 0.5;
      pcm[b + i] = pcm[b + i] * Math.cos(phase) + pcm[a + i] * Math.sin(phase);
    }
  }
  return { buffer, start: (a + blend) / buffer.sampleRate, end: (b + blend) / buffer.sampleRate };
}

export function soundtrack(ctx, output) {
  const files = JSON.parse(document.getElementById('score').textContent);
  // A fast trip through several portraits may revisit a piece while its MP3
  // is still decoding. Share that work without holding all four PCM buffers.
  const loading = new Map();
  function loadTrack(id) {
    if (!loading.has(id)) {
      const bytes = Uint8Array.fromBase64
        ? Uint8Array.fromBase64(files[id])
        : Uint8Array.from(atob(files[id]), (c) => c.charCodeAt(0));
      loading.set(
        id,
        ctx
          .decodeAudioData(bytes.buffer)
          .then((buffer) => stitch(buffer, id))
          .finally(() => loading.delete(id)),
      );
    }
    return loading.get(id);
  }
  let wanted = '',
    current = null,
    pending = 0;
  function fadeOut(channel, t, seconds) {
    if (!channel) return;
    const { source, level, start, gain, up } = channel;
    const value = gain * Math.min(1, Math.max(0, (t - start) / up));
    level.gain.cancelScheduledValues(t);
    level.gain.setValueAtTime(value, t);
    level.gain.linearRampToValueAtTime(0, t + seconds);
    source.stop(t + seconds + 0.015);
  }
  async function switchTo(name) {
    wanted = name;
    const ticket = ++pending;
    if (current?.name === name) return;
    const [id, offset, gain, up, down] = cues[name];
    try {
      // Decode only what is audible. A quick skip/retry cannot bring an older cue back.
      const track = current?.id === id ? current.track : await loadTrack(id);
      if (ticket !== pending) return;
      const source = ctx.createBufferSource(),
        level = ctx.createGain(),
        t = ctx.currentTime;
      source.buffer = track.buffer;
      source.loop = true;
      source.loopStart = track.start;
      source.loopEnd = track.end;
      source.connect(level);
      level.connect(output);
      level.gain.setValueAtTime(0, t);
      level.gain.linearRampToValueAtTime(gain, t + up);
      source.onended = () => {
        source.disconnect();
        level.disconnect();
      };
      source.start(t, offset);
      fadeOut(current, t, down);
      current = { id, name, track, source, level, start: t, gain, up };
    } catch (err) {
      // SFX and game input must survive a missing codec.
      if (ticket === pending) {
        fadeOut(current, ctx.currentTime, 0.5);
        current = null;
        console.warn('Music unavailable', id, err);
      }
    }
  }
  return (g, preview) => {
    const name = preview || cueFor(g);
    if (name !== wanted) switchTo(name);
  };
}
