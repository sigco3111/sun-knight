async function loadGame(files, entry) {
  const splash = document.getElementById('entrance');
  const message = splash.querySelector('output');
  const meter = splash.querySelector('progress');
  const percent = splash.querySelector('.percent');
  const stage = splash.querySelector('.stage');
  const canvas = document.getElementById('view');
  // Reuse the standalone game's spinner. The first draw or fallback removes it.
  const veil = document.getElementById('veil');
  veil.setAttribute('aria-hidden', 'true');
  stage.prepend(veil);
  const bundle = { score: {}, soldier: {}, assets: {} };
  const total = files.reduce((sum, f) => sum + f.bytes, 0);
  const downloadShare = 85;
  let received = 0,
    next = 0;
  function progress(value, label) {
    meter.value = value;
    percent.textContent = value + '%';
    if (label) message.textContent = label;
  }
  function failed(error) {
    console.error('Unable to start the game', error);
    splash.classList.add('failed');
    message.textContent = '불러오지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.';
    splash.querySelector('button').hidden = false;
    splash.querySelector('button').onclick = () => location.reload();
  }
  function encode(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
      reader.readAsDataURL(blob);
    });
  }
  const abort = new AbortController();
  async function load() {
    while (next < files.length) {
      const f = files[next++];
      const r = await fetch(f.name, { signal: abort.signal });
      if (!r.ok) throw Error(f.name + ' ' + r.status);
      const blob = await r.blob();
      if (blob.size !== f.bytes) throw Error('Incomplete asset ' + f.name);
      const encoded = f.prefix + (await encode(blob));
      const group = bundle[f.group];
      if (f.field) (group[f.key] ??= {})[f.field] = encoded;
      else group[f.key] = encoded;
      received += f.bytes;
      if (abort.signal.aborted) return;
      progress(Math.floor((downloadShare * received) / total));
    }
  }
  try {
    await Promise.all(Array.from({ length: 6 }, load));
    progress(downloadShare, '성당을 준비하는 중');
    for (const id of Object.keys(bundle)) {
      const node = document.createElement('script');
      node.type = 'application/json';
      node.id = id;
      node.textContent = JSON.stringify(bundle[id]);
      document.body.append(node);
      delete bundle[id];
    }
    // Reserve the last part for actual WebGL work, even on a warm cache.
    canvas.addEventListener('chapel-ready', () => progress(92, '기사와 군단을 불러오는 중'), { once: true });
    canvas.addEventListener('actors-ready', () => progress(97, '성당에 빛을 밝히는 중'), { once: true });
    const opening = new MutationObserver(() => {
      if (veil.isConnected) return;
      opening.disconnect();
      if (canvas.dataset.ready !== 'true') return splash.remove();
      progress(100, '준비 완료');
      splash.style.pointerEvents = 'none';
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return splash.remove();
      splash.animate({ opacity: [1, 0] }, 250).finished.then(() => splash.remove());
    });
    opening.observe(stage, { childList: true });
    const script = document.createElement('script');
    script.src = entry;
    script.onerror = failed;
    document.body.append(script);
  } catch (error) {
    abort.abort();
    failed(error);
  }
}
