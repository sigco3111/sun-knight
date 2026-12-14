import { spells } from './hotbar.js';
import { combinations, specials } from './rhythm.js';
import { play } from './play.js';
import { CameraRig, movementKeys, projectCamera } from './camera.js';
import { roles, roster } from './roster.js';
import { renderer } from './renderer.js';

const canvas = document.querySelector('#view'),
  veil = document.querySelector('#veil');
const assets = document.querySelector('#assets'),
  urls = JSON.parse(assets.textContent);
assets.remove();
async function start() {
  const { camera, draw, resize, ripples, info, actor } = await renderer(canvas, urls);
  const soldier = actor.root;
  const battle = play(canvas, camera, actor);
  const galleryLabel = canvas.getAttribute('aria-label');
  let paused = false,
    redraw = true,
    t = 0,
    last = 0,
    frame = 0,
    drop = 0,
    nextRipple = 0;
  let auto = true,
    scale = 1,
    sampleTime = 0,
    samples = 0,
    goodIntervals = 0;
  function resetSample() {
    sampleTime = 0;
    samples = 0;
    goodIntervals = 0;
  }
  // Avoid reacting to a shader compile, a quick resize or a single slow frame.
  function sample(dt) {
    if (!auto || paused || frame < 70 || dt <= 0) return;
    sampleTime += dt;
    samples++;
    if (sampleTime < 2.15) return;
    const fps = samples / sampleTime;
    sampleTime = 0;
    samples = 0;
    goodIntervals = fps >= 54 ? goodIntervals + 1 : 0;
    let next = scale;
    if (fps < 35) next = Math.max(0.53, scale * 0.82);
    else if (goodIntervals >= 3) next = Math.min(1, scale + 0.08);
    if (next !== scale) {
      scale = next;
      resetSample();
      resize(scale);
      redraw = true;
    }
  }
  const rig = new CameraRig();
  let mode,
    selected = 'vesper',
    portrait = false;
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', '태양 기사와 해골 군단 도감');
  document.body.append(nav);
  const moves = document.createElement('div');
  moves.id = 'moves';
  moves.setAttribute('role', 'group');
  moves.setAttribute('aria-label', '모션 재생');
  const showcases = spells.map(([, name, key], i) => {
    const code = (i < 4 ? 'Digit' : 'Key') + key;
    return `<button class="ability" data-action="${code}" aria-label="${name}" title="${name} · ${key}" style="--icon:var(--spell-${i})"><kbd>${key}</kbd></button>`;
  });
  moves.innerHTML =
    '<button data-action="KeyJ">공격 <kbd>J</kbd></button>' +
    showcases.join('') +
    '<button data-action="KeyK">피격 <kbd>K</kbd></button><button data-action="effects" aria-label="기술 효과 표시" aria-pressed="true" title="기술 효과 표시">효과</button><button data-action="half" aria-label="0.5배속" aria-pressed="false">0.5×</button><button data-action="loop" aria-pressed="false">반복</button>';
  document.body.append(moves);
  const looping = moves.lastElementChild;
  const slow = moves.querySelector('[data-action=half]');
  const effects = moves.querySelector('[data-action=effects]');
  const icons = moves.querySelectorAll('.ability');
  const iconsByName = Object.fromEntries(spells.map(([name], i) => [name, icons[i]]));
  const byClip = new Map(combinations.slice(0, 3).map(({ clip }) => [clip, iconsByName.strike]));
  for (const [spell, index] of Object.entries(specials))
    byClip.set(combinations[index].clip, iconsByName[spell]);
  byClip.set('Evade', iconsByName.dash);
  byClip.set('Heal', iconsByName.heal);
  byClip.set('Recoil', moves.querySelector('[data-action=KeyK]'));
  const locomotion = document.createElement('div');
  locomotion.id = 'gaits';
  locomotion.innerHTML =
    '<button data-action="KeyI" title="걷기 · I">걷기</button><button data-action="KeyL" title="달리기 · L">달리기</button>';
  document.getElementById('gallery-tools').append(locomotion);
  locomotion.addEventListener('click', (event) => {
    const action = event.target.closest('button')?.dataset.action;
    if (action && !paused) manual(action);
    canvas.focus();
  });
  byClip.set('Advance', locomotion.firstElementChild);
  byClip.set('Run', locomotion.lastElementChild);
  const spar = document.createElement('button');
  spar.textContent = '타격 연습';
  spar.title = '해골 병사와 타격 연습';
  spar.onclick = () => {
    location.hash = 'impact';
  };
  locomotion.append(spar);
  let lit;
  function highlight() {
    const current = byClip.get(canvas.dataset.pose);
    if (current === lit) return;
    lit?.removeAttribute('aria-current');
    current?.setAttribute('aria-current', 'true');
    lit = current;
  }
  let halfSpeed = false;
  const melee = (id) => id === 'hero' || (roles.includes(id) && id !== 'archer');
  let repeat = false;
  function playLoop(enabled) {
    repeat = enabled;
    looping.setAttribute('aria-pressed', String(enabled));
    actor.previewMoves(enabled);
  }
  function manual(code) {
    if (repeat) playLoop(false);
    actor.command(code);
  }
  moves.addEventListener('click', (event) => {
    const action = event.target.closest('button')?.dataset.action;
    if (!action) return;
    if (action === 'effects') {
      const enabled = effects.getAttribute('aria-pressed') !== 'true';
      effects.setAttribute('aria-pressed', String(enabled));
      actor.previewEffects(enabled);
      redraw = true;
    } else if (action === 'half') {
      halfSpeed = !halfSpeed;
      slow.setAttribute('aria-pressed', String(halfSpeed));
    } else if (paused) return;
    else if (action === 'loop') {
      playLoop(!repeat);
      if (repeat) home();
    } else manual(action);
    canvas.focus();
  });
  const labels = {
    roster: '도감',
    hero: '태양 기사',
    ...Object.fromEntries(roles.map((role) => [role, roster[role].name.slice(3)])),
    boss: '최종 보스',
    horde: '전투',
  };
  for (const [id, label] of Object.entries(labels)) {
    const button = document.createElement('button');
    button.textContent = label;
    button.title =
      id === 'roster'
        ? '다섯 병종 보기 (9)'
        : id === 'hero'
          ? '태양 기사 · 기술 감상 · 다시 누르면 투구와 전신 전환'
          : id === 'horde'
            ? '성물 전투 (8)'
            : id === 'boss'
              ? '일식의 기사 등장 (0) · 다시 누르면 투구, 전신, 오른손(G), 왼손(V) 순으로 전환'
              : roster[id].name +
                ' · 다시 누르면 얼굴과 전신 전환' +
                (id === 'archer' ? ' · 화면 터치 또는 J로 발사' : '');
    button.dataset.role = id;
    button.setAttribute('aria-label', roster[id]?.name ?? label);
    button.addEventListener('click', () => {
      if (id === 'hero') show('hero', mode === 'hero' && !portrait, false, mode !== 'hero');
      else if (id === 'boss' && mode === 'boss') show('boss-face', true);
      else if (id === 'boss' && mode === 'boss-face') show('boss-body');
      else if (id === 'boss' && mode === 'boss-body') show('boss-grip');
      else if (id === 'boss' && mode === 'boss-grip') show('boss-left');
      else show(id, roles.includes(id) && (mode === id ? !portrait : portrait), true);
      canvas.focus();
    });
    nav.append(button);
  }
  function tabs() {
    nav.hidden = !soldier.visible;
    moves.hidden = nav.hidden || !melee(mode) || portrait;
    moves.classList.toggle('hero', mode === 'hero');
    locomotion.hidden = mode !== 'hero' || portrait;
    if (mode !== 'hero') {
      lit?.removeAttribute('aria-current');
      lit = undefined;
    }
    nav.classList.toggle('compact', mode === 'horde');
    for (const b of nav.children)
      b.setAttribute('aria-pressed', String(b.dataset.role === mode.split('-')[0]));
  }
  function home() {
    if (mode === 'hero') {
      rig.choose(portrait ? 6 : 18);
      return;
    }
    if (repeat && melee(mode) && !portrait) {
      rig.choose(mode === 'king' ? 16 : mode === 'guard' ? 17 : 15);
      return;
    }
    if (mode.startsWith('boss')) {
      rig.choose(
        mode === 'boss'
          ? 9
          : mode === 'boss-body'
            ? 10
            : mode === 'boss-grip'
              ? 12
              : mode === 'boss-left'
                ? 13
                : 11,
      );
      return;
    }
    if (mode === 'archer' && !portrait) {
      rig.choose(14);
      return;
    }
    rig.choose(
      mode === 'horde' ? 7 : mode === 'roster' ? 8 : mode === 'cathedral' ? 0 : portrait ? 6 : 5,
    );
  }
  function show(id, face = false, keepAngle = false, loop = keepAngle && repeat && melee(id) && !face) {
    const preserve =
      keepAngle &&
      roles.includes(mode) &&
      roles.includes(id) &&
      mode !== id &&
      loop === repeat &&
      !(loop && [id, mode].some((r) => r === 'king' || r === 'guard')) &&
      portrait === face &&
      !nav.hidden;
    portrait = face;
    if (roles.includes(id) || id === 'hero') selected = id;
    if (mode !== id || id === 'hero' || id === 'horde' || id === 'boss' || loop !== repeat)
      actor.setMode(id === 'cathedral' ? 'vesper' : id);
    playLoop(loop);
    mode = id;
    battle.galleryMusic(id);
    soldier.visible = mode !== 'cathedral';
    if (!preserve) home();
    tabs();
    redraw = true;
  }
  function openView() {
    const key = location.hash.slice(1);
    const live = ['', 'play', 'title', 'duel', 'practice', 'impact', 'trial'].includes(key);
    battle.enter(live ? key || 'title' : null);
    paused = false;
    redraw = true;
    last = 0;
    rig.clear();
    canvas.setAttribute(
      'aria-label',
      live
        ? '태양의 기사. WASD 또는 방향키로 달리기, Shift와 함께 걷기, 왼쪽 드래그로 시점 회전, 휠로 거리 조절, R 기본 시점, 1 연격, 2 화염참, 3 빛의 방벽, 4 회피, Q 태양파, E 성수, Escape 일시정지.'
        : galleryLabel,
    );
    if (live) {
      nav.hidden = moves.hidden = true;
      mode = 'game';
      return;
    }
    if (key === 'hero-walk' || key === 'hero-run') {
      show('hero');
      manual(key === 'hero-walk' ? 'KeyI' : 'KeyL');
    } else if (key.endsWith('-motion') && melee(key.slice(0, -7))) {
      show(key.slice(0, -7), false, false, true);
    } else if (key === 'archer-shot') {
      show('archer');
      actor.previewShot();
    } else if (key === 'portrait') show('vesper', true);
    else if (key === 'boss-face' || key === 'boss-body' || key === 'boss-grip' || key === 'boss-left')
      show(key, key === 'boss-face');
    else if (key === 'cathedral' || Object.hasOwn(labels, key)) show(key);
    else show('horde');
    rig.update(2);
  }
  openView();
  window.addEventListener('hashchange', openView);
  const pointers = new Map();
  let tapStart = null,
    tapTimer;
  let cameraTime = performance.now();
  function advance() {
    const now = performance.now();
    const moved = rig.update(Math.min(0.075, (now - cameraTime) * 0.001));
    cameraTime = now;
    return moved;
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (battle.active) return;
    clearTimeout(tapTimer);
    tapStart = !pointers.size && e.button === 0 && !e.shiftKey ? { x: e.clientX, y: e.clientY } : null;
    rig.interrupt();
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  canvas.addEventListener('pointermove', (e) => {
    if (battle.active) return;
    const previous = pointers.get(e.pointerId);
    if (!previous) return;
    if (tapStart && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) > 6) tapStart = null;
    const dx = e.clientX - previous.x,
      dy = e.clientY - previous.y;
    if (pointers.size === 2) {
      const other = Array.from(pointers.values()).find((p) => p !== previous);
      const before = Math.hypot(previous.x - other.x, previous.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      rig.drag(dx * 0.5, dy * 0.5, innerWidth, innerHeight);
      if (before > 5 && after > 5) rig.dolly(Math.log(before / after), true);
    } else if (pointers.size === 1) {
      if (e.buttons & 2 || e.shiftKey) rig.drag(dx, dy, innerWidth, innerHeight);
      else rig.orbit(dx, dy, innerWidth, innerHeight);
    }
    previous.x = e.clientX;
    previous.y = e.clientY;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (battle.active) return;
    if (tapStart && !paused && actor.group) {
      const x = (2 * e.clientX) / innerWidth - 1,
        y = 1 - (2 * e.clientY) / innerHeight;
      tapTimer = setTimeout(() => {
        if (!battle.active && !paused) actor.tap(x, y, camera);
      }, 190);
    }
    tapStart = null;
  });
  for (const event of ['lostpointercapture', 'pointerup', 'pointercancel'])
    canvas.addEventListener(event, (e) => pointers.delete(e.pointerId));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('dblclick', () => {
    if (battle.active) return;
    clearTimeout(tapTimer);
    home();
    tabs();
  });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (battle.active) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
      rig.dolly(Math.max(-0.18, Math.min(0.18, e.deltaY * unit * 0.00087)));
    },
    { passive: false },
  );
  function movementKey(event, pressed) {
    if (pressed && mode === 'hero' && !portrait && (event.code === 'KeyQ' || event.code === 'KeyE'))
      return false;
    if (battle.active || !movementKeys.has(event.code)) return false;
    if (!event.repeat) {
      // Integrate up to the input edge so short taps between two frames count.
      const moved = advance();
      redraw = redraw || moved;
      rig.key(event.code, pressed);
    }
    event.preventDefault();
    return true;
  }
  window.addEventListener('keyup', (e) => movementKey(e, false));
  window.addEventListener('keydown', (e) => {
    if (battle.active || e.ctrlKey || e.metaKey || e.altKey || movementKey(e, true) || e.repeat) return;
    if (e.target instanceof HTMLButtonElement && e.code === 'Space') return;
    if (
      mode === 'hero' &&
      !portrait &&
      ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyQ', 'KeyE', 'KeyI'].includes(e.code)
    ) {
      if (!paused) manual(e.code);
      e.preventDefault();
      return;
    }
    switch (e.code) {
      case 'Space':
        paused = !paused;
        resetSample();
        break;
      case 'KeyH':
        auto = !auto;
        scale = 1;
        resize(scale);
        resetSample();
        break;
      case 'KeyF':
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen?.().catch(() => {});
        break;
      case 'KeyR':
      case 'Home':
        home();
        tabs();
        break;
      case 'Digit8':
        show('horde');
        break;
      case 'KeyV':
        show('boss-left');
        break;
      case 'KeyG':
        show('boss-grip');
        break;
      case 'Digit0':
        show('boss');
        break;
      case 'Digit9':
        show('roster');
        break;
      case 'BracketLeft':
      case 'BracketRight':
        show(
          roles[
            ((selected === 'hero' ? (e.code === 'BracketLeft' ? 0 : -1) : roles.indexOf(selected)) +
              (e.code === 'BracketLeft' ? -1 : 1) +
              roles.length) %
              roles.length
          ],
          portrait,
          true,
        );
        break;
      case 'KeyX':
      case 'KeyJ':
      case 'KeyK':
      case 'KeyL':
        if (!paused) manual(e.code);
        break;
      case 'KeyB':
        soldier.visible = !soldier.visible;
        tabs();
        break;
      case 'Digit1':
      case 'Digit2':
      case 'Digit3':
      case 'Digit4':
      case 'Digit5':
      case 'Digit6':
      case 'Digit7':
        if (e.code === 'Digit6' || e.code === 'Digit7') {
          if (mode.startsWith('boss'))
            show(e.code === 'Digit7' ? 'boss-face' : 'boss-body', e.code === 'Digit7');
          else show(selected, e.code === 'Digit7');
        } else {
          rig.choose(Number(e.code.at(-1)) - 1);
          nav.hidden = true;
          moves.hidden = true;
        }
        break;
      default:
        return;
    }
    e.preventDefault();
    redraw = true;
  });
  function releaseInput() {
    tapStart = null;
    clearTimeout(tapTimer);
    pointers.clear();
    rig.clear();
    cameraTime = performance.now();
    redraw = true;
  }
  window.addEventListener('blur', releaseInput);
  const size = () => {
    resetSample();
    scale = 1;
    resize(scale);
    redraw = true;
  };
  window.addEventListener('resize', size);
  document.addEventListener('visibilitychange', () => {
    last = 0;
    releaseInput();
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  size();
  function tick(now) {
    const dt = last === 0 ? 0.016 : Math.min(0.075, (now - last) / 1000);
    last = now;
    if (document.hidden) return;
    if (battle.active) {
      const delta = battle.frame(dt);
      if (!delta && !redraw) return;
      t += delta;
    }
    const moving = !battle.active && advance();
    if (paused && !moving && !redraw) return;
    sample(dt);
    if (!paused && !battle.active) t += dt * (halfSpeed && !moves.hidden ? 0.5 : 1);
    if (t > drop) {
      const x = (Math.random() > 0.5 ? 1 : -1) * (4.65 + Math.random() * 4.5);
      ripples[nextRipple++ % 6].set(x, (Math.random() - 0.57) * 13, t, 0.123);
      drop = t + 0.4 + Math.random() * 0.94;
    }
    if (!battle.active && (moving || redraw)) projectCamera(camera, rig.pose, innerWidth / innerHeight);
    draw(t, battle.active || moving || redraw);
    if (mode === 'hero') highlight();
    redraw = false;
    if (!frame) {
      veil.remove();
      canvas.style.opacity = '1';
      canvas.dataset.ready = 'true';
      console.info(
        'Sun Knight | WebGL 2 | ' +
          canvas.width +
          ' × ' +
          canvas.height +
          ' | ' +
          info.render.triangles +
          ' triangles (all passes)',
      );
    }
    ++frame;
  }
  function animate(now) {
    try {
      tick(now);
      requestAnimationFrame(animate);
    } catch (error) {
      showFallback(error);
    }
  }
  // Paint the last loading step before the first draw compiles the shaders.
  // The offline recorder drives its own frame clock after startup.
  if (document.getElementById('entrance')) requestAnimationFrame(() => requestAnimationFrame(animate));
  else animate(performance.now());
}
function showFallback(error) {
  console.error(error);
  veil.remove();
  document.querySelector('nav')?.remove();
  document.querySelector('#game')?.remove();
  document.querySelector('#return')?.remove();
  document.querySelector('#moves')?.remove();
  const fallback = document.createElement('div');
  fallback.id = 'fallback';
  fallback.style.backgroundImage = 'url(' + urls.fallback + ')';
  fallback.innerHTML =
    '<span>정적 미리보기 · 3D를 보려면 WebGL 2와 브라우저의 그래픽 가속을 활성화해 주세요.</span>';
  document.body.append(fallback);
}
start().catch(showFallback);
