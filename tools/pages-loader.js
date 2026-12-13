async function loadGame(files, entry) {
  const splash = document.getElementById('entrance');
  const message = splash.querySelector('output');
  const meter = splash.querySelector('progress');
  const bundle = { score: {}, soldier: {}, assets: {} };
  const total = files.reduce((sum, f) => sum + f.bytes, 0);
  let received = 0,
    next = 0;
  function failed(error) {
    console.error('Unable to start the game', error);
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
      meter.value = received / total;
      message.textContent = '성당을 불러오는 중　' + Math.floor((100 * received) / total) + '%';
    }
  }
  try {
    await Promise.all(Array.from({ length: 6 }, load));
    message.textContent = '성당에 빛을 밝히는 중';
    for (const id of Object.keys(bundle)) {
      const node = document.createElement('script');
      node.type = 'application/json';
      node.id = id;
      node.textContent = JSON.stringify(bundle[id]);
      document.body.append(node);
      delete bundle[id];
    }
    const opening = new MutationObserver(() => {
      if (!document.getElementById('veil')) {
        opening.disconnect();
        splash.remove();
      }
    });
    opening.observe(document.body, { childList: true });
    const script = document.createElement('script');
    script.src = entry;
    script.onerror = failed;
    document.body.append(script);
  } catch (error) {
    abort.abort();
    failed(error);
  }
}
