import { actions, shortcuts, spells, hotbar, radar, instruments } from './hotbar.js';
import * as T from 'three';
import { Battle, stages, patterns, drills, trialRounds, trialTimeGoal, readTrialRecord, saveTrialRecord } from './battle.js';
import { accent } from './impact.js';
import { combatShot, combatView, orbitView } from './combat-camera.js';
import { roster } from './roster.js';
import { score } from './score.js';
import { chapters } from './music.js';
import css from './game.css';
const { sin, cos, PI, exp, min, max, hypot } = Math;
const ease = T.MathUtils.smoothstep;
const clock = (seconds) => {
  const ticks = Math.round(seconds * 10);
  return Math.floor(ticks / 600) + ':' + String(Math.floor(ticks / 10) % 60).padStart(2, '0') + '.' + ticks % 10;
};
const storage = { getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value) };
const svg = (body, view = '0 0 64 64') =>
  '<svg aria-hidden="true" viewBox="' + view + '">' + body + '</svg>';
const seal = '<div class="insignia" aria-hidden="true"></div>';
const theater = document.querySelector('link[rel="alternate"][type="text/html"]')?.href;
const button = (name, text, extra = '') =>
  '<button data-do="' + name + '" ' + extra + '>' + text + '</button>';
const meter = (cls) => '<div class="meter ' + cls + '"><em></em><i></i></div>';
const guide = spells
  .map(([, name, key], index) => {
    const [input, description] = [
      ['J · 왼쪽 클릭', '길게 누르면 세 번 공격합니다. 이동 방향에 있는 적을 우선합니다.'],
      ['4.6초', '앞으로 파고들며 전방에 불길을 일으킵니다.'],
      ['5.4초', '0.42초 안에 한 번 막고 반격합니다. 성공하면 빛 18을 얻습니다.'],
      ['Space', '방향을 놓으면 적에게서 멀어집니다. 완벽 회피 시 빛과 공격력이 오릅니다.'],
      ['K · 오른쪽 클릭', '빛 60을 사용해 주변을 휩씁니다. 푸른 게이지의 금색 눈금을 확인하세요.'],
      ['회복', '한 병으로 체력 56을 회복합니다. 보스전에서 두 병이 채워집니다.'],
    ][index];
    return `<div style="--icon:var(--spell-${index})"><dt><i>${key}</i>${name}<small>${input}</small></dt><dd>${description}</dd></div>`;
  })
  .join('');
const jukebox = chapters
  .map(
    ([id, title, scene], i) =>
      `<button data-track="${id}" aria-pressed="false" style="--pos:${(i * 100) / 3}%"><span class="cover"></span><span><b>${title}</b><small>${scene}</small></span><i aria-hidden="true"></i></button>`,
  )
  .join('');
const markup = `
<div class="burn"></div>
<div class="menu"><section><div class="crest">${seal}</div>
<div class="korean-title">태양의 기사</div><h1 lang="en">SUN KNIGHT</h1><div class="rule">일식의 성당</div>
<div class="options">${button('start', '성당 진입')}${button('boss', '보스 결투')}${button('gallery', '군단 도감')}</div>
<div class="options fork-modes">${button('trial', '일식의 시련')}${button('counterPractice', '반격 훈련')}</div><p class="trial-best" hidden></p></section>
<footer>${button('help', '조작법')}${button('mix', '소리 설정')}${button('hero', '기술 감상')}${button('demo', '전투 시연')}${theater ? button('film', '예고편') : ''}</footer></div>
<div class="hud">
<div class="stats">${meter('health')}${meter('energy')}<b></b><small></small>${seal}</div>${radar}
<div class="objective"></div>
<div class="boss"><b></b>${meter('life')}<div class="pattern"></div>
<div class="drill-panel" hidden><div><strong></strong>${button('drillHints', '도움말 켜짐', 'aria-pressed="true"')}</div><p role="status" aria-live="polite"></p></div>
<div class="choose" hidden>${button('previous', svg('<path d="M16 4L8 12L16 20"/>', '0 0 24 24'), 'aria-label="이전 패턴" title="이전 패턴 ["')}${button('next', svg('<path d="M8 4L16 12L8 20"/>', '0 0 24 24'), 'aria-label="다음 패턴" title="다음 패턴 ]"')}</div></div>
<div class="foes">${'<div class="foe"><em></em><i></i></div>'.repeat(5)}</div>
<div class="numbers"></div>
<div class="skills">${hotbar}</div>
<div class="tip"><span></span></div><div class="banner"></div>
<div class="pad"><i></i></div></div>
<div class="bars"><div class="caption"></div></div>
<div class="modal"><section><div class="latin"></div><h2></h2><p></p><div class="options"></div></section></div>
<div class="tools">
${button('skip', '건너뛰기', 'title="건너뛰기 · Enter"')}
${button('audio', '', 'aria-label="소리 끄기"')}
${button('full', svg('<path d="M2 9V3H9M15 3H22V9M22 15V21H15M9 21H2V15"/>', '0 0 24 24'), 'aria-label="전체 화면"')}
${button('pause', svg('<path stroke-width="4" d="M8 3V21M16 3V21"/>', '0 0 24 24'), 'aria-label="일시정지"')}</div>
<div class="book" hidden><section class="guide"><div class="latin">FIELD GUIDE</div><h2>전투 조작</h2>
<div class="keys"><span><b>WASD · 방향키</b> 화면 기준 이동　<b>Shift</b> 걷기</span><span><b>왼쪽 드래그</b> 시점 회전</span><span><b>휠</b> 거리 조절　<b>R</b> 기본 시점</span><span><b>Esc · P</b> 일시정지</span><span><b>Enter</b> 컷씬 넘기기</span></div>
<dl>${guide}</dl>
<p>보라색 점선은 후속타 범위입니다. 붉게 찰 때 피하세요. <br>보스가 금빛으로 빛나면 반격할 기회입니다.</p>
${button('practice', '보스 패턴 연습')}
${button('close', '돌아가기')}</section>
<section class="mixer" hidden><div class="latin">SOUND</div><h2>소리 설정</h2>
<div class="levels"><label>배경 음악<input type="range" min="0" max="100" data-volume="music"><output></output></label>
<label>효과음<input type="range" min="0" max="100" data-volume="effects"><output></output></label></div>
<div class="jukebox" role="group" aria-label="배경 음악 감상">${jukebox}</div>
<button class="silence"></button>${button('close', '돌아가기')}</section></div>`;

function direct(camera, g, dt) {
  const aspect = innerWidth / innerHeight,
    p = g.hero,
    t = g.elapsed,
    vertical = aspect < 0.8;
  let shot;
  g.depth = 0;
  const place = (x, y, z, u, v, w, f, d = 0) => {
    shot = [x, y, z, u, v, w, f];
    g.depth = d;
  };
  if (g.mode === 'title') {
    const drift = 0.12 * sin(0.32 * t);
    if (vertical) place(0.58 + drift, 1.46, 3.69, 0, 0.91, 0, 37, 3.2);
    else place(0.39 + drift, 1.51, 3.52 + 0.083 * cos(0.28 * t), -0.337 * aspect, 1.442, 0, 25.6, 3.39);
  } else if (g.mode === 'intro') {
    if (t < 3.55) place(-1.36 + t * 0.21, 1.22 + 0.39 * t, p.z + 3.63, 0, 1.31, p.z - 2.11, 41, 4.73);
    else if (t < 5.12) place(-1.21, 1.58, 1.61 + (t - 3.55) * 0.46, -0.17, 1.21, -1.12, 36, 3.54);
    else place(-1.42 + (t - 5.12) * 0.31, 1.61, p.z - 2.51, 0, 1.507, p.z, 32, 2.64);
  } else if (g.mode === 'arrival') {
    const b = g.boss;
    if (t < 2.16)
      place(-1.82 + 0.56 * t, 2.29 + t * 0.46, b.z + 6.87 - t * 0.98, 0, 2.95, b.z, 38, 5.47 - t * 0.82);
    else if (t < 3.53) place(6.3, 1.81, 7.86, -0.38, 2.07, b.z + 0.88, 36);
    else place(-3.18 + t * 0.32, 2.36 + (t - 3.53) * 0.45, 9.19, 0, 2.83, b.z, 42);
  } else if (g.mode === 'ending' && t < 3.73) {
    const b = g.boss;
    const q = b.yaw + 0.87 - 0.13 * t;
    place(b.x + 9.77 * sin(q), 2.16 + t * 0.52, b.z + 9.77 * cos(q), b.x, 2.41 - 0.23 * t, b.z, 37);
  } else if (g.mode === 'victory' || g.mode === 'ending') {
    const q = p.yaw + 0.34;
    place(p.x + sin(q) * 3.86, 1.52, p.z + cos(q) * 3.86, p.x, 1.433, p.z, 30, 3.81);
  } else {
    shot = combatShot(g, dt, aspect);
    if (g.boss) g.depth = hypot(shot[0] - g.boss.x, shot[2] - g.boss.z) + 3.2;
  }
  if (g.scene && vertical) shot[6] += 15;
  const [x, y, z, u, v, w, f] = shot;
  const shake = g.reducedMotion ? 0 : g.shake * (g.scene ? 1 : g.boss ? 0.1 : 0.28);
  camera.position.set(x, y, z);
  camera.lookAt(u, v, w);
  camera.translateX(shake * sin(g.time * 119));
  camera.translateY(shake * 0.66 * sin(g.time * 162));
  camera.aspect = aspect;
  camera.fov = f;
  accent(camera, g);
  camera.updateProjectionMatrix();
  if (vertical && g.mode === 'title') {
    camera.projectionMatrix.elements[9] = 0.39;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  camera.updateMatrixWorld();
}
export function play(canvas, camera, actor) {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  const ui = document.createElement('div');
  ui.id = 'game';
  ui.innerHTML = markup;
  document.body.append(ui);
  const back = document.createElement('button');
  back.id = 'return';
  back.textContent = '게임으로';
  const galleryTools = document.createElement('div');
  galleryTools.id = 'gallery-tools';
  const speaker = document.createElement('button');
  speaker.id = 'gallery-sound';
  speaker.setAttribute('aria-keyshortcuts', 'M');
  galleryTools.append(back, speaker);
  document.body.append(galleryTools);
  const get = (sel) => ui.querySelector(sel),
    btn = (name) => get('.tools [data-do=' + name + ']');
  const updateHud = instruments(ui);
  const g = new Battle(),
    audio = score(),
    key = new Set(),
    labels = new Map();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const v = new T.Vector3();
  let active = false,
    paused = false,
    manual = false,
    holding = false,
    pointer = null,
    padX = 0,
    padZ = 0,
    modal = '',
    hints = true,
    lastTrial = null,
    trialRecord = readTrialRecord(storage),
    titleHint = 0;
  const pad = get('.pad'),
    stick = get('.pad i');
  const playlist = get('.jukebox');
  let audition;
  function selectTrack(id) {
    audition = id;
    for (const song of playlist.children)
      song.setAttribute('aria-pressed', String(song.dataset.track === id));
  }
  playlist.addEventListener('click', (e) => {
    const song = e.target.closest('button');
    if (!song) return;
    audio.start();
    selectTrack(song.dataset.track);
    audio.play(g, audition);
  });
  get('.silence').onclick = () => present('audio');
  function reset() {
    cancelPointer();
    key.clear();
    holding = false;
    padX = padZ = 0;
    stick.style.transform = '';
  }
  function sound() {
    const text = audio.muted ? '소리 켜기' : '소리 끄기';
    get('.silence').textContent = text + '　 M';
    playlist.classList.toggle('silent', audio.muted);
    btn('audio').setAttribute('aria-label', text);
    btn('audio').title = text;
    btn('audio').innerHTML = svg(
      '<path d="M2 9H6L12 4V20L6 15H2Z"/>' +
        (audio.muted
          ? '<path d="M16 8L23 16M16 16L23 8"/>'
          : '<path d="M15 8Q20 12 15 16M18 4Q26 12 18 20"/>'),
      '0 0 24 24',
    );
    speaker.innerHTML = btn('audio').innerHTML;
    speaker.title = text + ' (M)';
    speaker.setAttribute('aria-label', text);
  }
  sound();
  for (const slider of ui.querySelectorAll('[data-volume]')) {
    const name = slider.dataset.volume;
    const output = slider.nextElementSibling;
    slider.value = output.value = audio.volume[name];
    slider.oninput = () => {
      output.value = slider.value;
      audio.setVolume(name, slider.valueAsNumber);
    };
    if (name === 'effects') slider.onchange = () => audio.cue({ kind: 'heal' });
  }
  // The gallery shares the game's audio context, so returning to the same
  // piece or changing the angle of a portrait never restarts the music.
  let exhibit = 'vigil';
  function galleryMusic(id) {
    exhibit = id.startsWith('boss')
      ? 'descent'
      : id === 'hero' || id === 'cathedral'
        ? 'vigil'
        : 'legion';
    if (!active) audio.play(g, exhibit);
  }
  function unlockGallery() {
    audio.start();
    audio.play(g, exhibit);
  }
  speaker.onclick = () => {
    audio.mute();
    audio.play(g, exhibit);
    sound();
    canvas.focus();
  };
  window.addEventListener('pointerdown', (event) => {
    if (!event.isTrusted || document.hidden) return;
    if (!active) {
      if (!speaker.contains(event.target)) unlockGallery();
    } else if (!paused && !manual && (g.mode === 'title' || g.scene)) audio.start();
  });
  function clearLabels() {
    labels.clear();
    get('.numbers').replaceChildren();
  }
  function enter(id) {
    reset();
    paused = manual = false;
    active = !!id;
    ui.hidden = !active;
    galleryTools.hidden = active;
    modal = '';
    clearLabels();
    audio.pause(document.hidden);
    if (!active) return;
    titleHint = 0;
    g.title();
    if (id === 'play' || id === 'duel') g.start(id === 'duel');
    if (id === 'practice') g.practice();
    if (id === 'trial') { lastTrial = null; g.startTrial(); }
    if (id === 'impact') g.spar();
    actor.setMode('game', g);
  }
  function present(cmd) {
    if (cmd === 'film' && theater) {
      location.assign(theater);
      return;
    }
    if (cmd === 'hero') {
      audio.start();
      location.hash = 'hero-motion';
      return;
    }
    if (cmd === 'gallery' || cmd === 'demo') {
      audio.start();
      location.hash = cmd === 'gallery' ? 'roster' : 'horde';
      return;
    }
    if (cmd === 'full') {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else document.documentElement.requestFullscreen?.().catch(() => {});
      return;
    }
    audio.start();
    if (cmd === 'drillHints') {
      hints = !hints;
      canvas.focus();
      return;
    }
    if (['counterPractice', 'practice', 'repeatPattern', 'previous', 'next'].includes(cmd)) {
      const failed = drills.findIndex((d) => d.name === g.boss?.pattern && d.phase === g.phase);
      const index = g.drill && ['previous', 'next'].includes(cmd)
        ? g.drill.index + (cmd === 'previous' ? -1 : 1) : Math.max(0, failed);
      paused = manual = false;
      titleHint = 0;
      reset();
      clearLabels();
      g.practice(index);
      actor.setMode('game', g);
      audio.pause(false);
      canvas.focus();
      return;
    }
    if (cmd === 'realDuel') cmd = 'boss';
    if (cmd === 'audio') {
      audio.mute();
      sound();
      if (manual !== 'mix' && (paused || manual)) audio.pause(true);
      return;
    }
    if (cmd === 'skip') {
      g.skip();
      canvas.focus();
      return;
    }
    if (cmd === 'help' || cmd === 'mix') {
      manual = cmd;
      playlist.hidden = g.mode !== 'title';
      selectTrack(manual === 'mix' && !playlist.hidden ? 'vigil' : null);
      get('.book').scrollTop = 0;
      get('.guide').hidden = manual !== 'help';
      get('[data-do=practice]').hidden = g.mode !== 'title';
      get('.mixer').hidden = manual !== 'mix';
      reset();
    }
    if (cmd === 'close') {
      audition = null;
      manual = false;
      reset();
    }
    if (cmd === 'pause') {
      paused = !paused;
      reset();
    }
    if (['start', 'boss', 'retry', 'menu', 'trial'].includes(cmd)) {
      paused = manual = false;
      reset();
      clearLabels();
      titleHint = 0;
      if (cmd === 'menu') g.title();
      else if (cmd === 'trial' || (cmd === 'retry' && g.trial)) { lastTrial = null; g.startTrial(); }
      else g.start(cmd === 'boss' || (cmd === 'retry' && g.stage === 2));
    }
    audio.pause(manual !== 'mix' && (paused || manual));
    if (actions.includes(cmd)) g.input(cmd);
    canvas.focus();
  }
  back.onclick = () => {
    location.hash = 'title';
  };
  ui.addEventListener('click', (e) => {
    const cmd = e.target.closest('button')?.dataset.do;
    if (cmd && (!actions.includes(cmd) || (e.detail === 0 && !paused && !manual))) present(cmd);
  });
  const inFight = () => active && !paused && !manual && g.mode === 'fight';
  function cancelPointer() {
    if (!pointer) return;
    const { id } = pointer;
    pointer = null;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  function doDown(e) {
    if (!inFight()) return;
    if (e.target === canvas && e.button === 0) {
      e.preventDefault();
      if (pointer) return;
      audio.start();
      // Commit on release or a stationary long press. A drag must not
      // enqueue a strike when it starts, crosses the hotbar or ends.
      pointer = {
        id: e.pointerId, x: e.clientX, y: e.clientY,
        start: performance.now(), dragging: false, attacking: false,
      };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    const cmd = e.target === canvas
      ? (e.button === 2 ? 'sun' : null)
      : e.target.closest('button')?.dataset.do;
    if (actions.includes(cmd)) {
      e.preventDefault();
      audio.start();
      g.input(cmd);
      if (cmd === 'strike') holding = e.pointerId;
    }
  }
  function movePointer(e) {
    if (pointer?.id !== e.pointerId || !inFight()) return;
    const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y;
    if (!pointer.dragging) {
      if (hypot(dx, dy) < 6) return;
      pointer.dragging = true;
      pointer.attacking = false;
    }
    orbitView(g.view, dx, dy, innerWidth, innerHeight);
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  }
  canvas.addEventListener('pointermove', movePointer);
  canvas.addEventListener('pointerup', (e) => {
    if (pointer?.id !== e.pointerId) return;
    movePointer(e);
    if (inFight() && !pointer.dragging && !pointer.attacking) g.input('strike');
    cancelPointer();
  });
  for (const event of ['pointercancel', 'lostpointercapture'])
    canvas.addEventListener(event, (e) => {
      if (pointer?.id === e.pointerId) cancelPointer();
    });
  canvas.addEventListener(
    'wheel',
    (event) => {
      if (!inFight() || event.ctrlKey) return;
      const step = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
      const change = T.MathUtils.clamp(event.deltaY * step * 0.00087, -0.14, 0.14);
      g.view.zoom = T.MathUtils.clamp(g.view.zoom * exp(change), 0.84, 1.34);
    },
    { passive: true },
  );
  canvas.addEventListener('pointerdown', doDown);
  ui.addEventListener('pointerdown', doDown);
  for (const event of ['pointerup', 'pointercancel'])
    window.addEventListener(event, (e) => {
      if (holding === e.pointerId) holding = false;
    });
  function joystick(e) {
    const { left, top, width } = pad.getBoundingClientRect();
    const x = e.clientX - left - width * 0.5,
      z = e.clientY - top - width * 0.5,
      s = max(width * 0.36, hypot(x, z));
    padX = x / s;
    padZ = z / s;
    stick.style.transform = 'translate(' + padX * 80 + '%,' + padZ * 80 + '%)';
  }
  pad.onpointerdown = (e) => {
    pad.setPointerCapture(e.pointerId);
    joystick(e);
  };
  pad.onpointermove = (e) => {
    if (pad.hasPointerCapture(e.pointerId)) joystick(e);
  };
  pad.onlostpointercapture = () => {
    padX = padZ = 0;
    stick.style.transform = '';
  };
  function keyboard(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.code;
    if (!active) {
      if (e.type === 'keydown' && !e.repeat && !document.hidden) {
        if (k === 'KeyM') {
          e.preventDefault();
          speaker.click();
        } else if (e.isTrusted) unlockGallery();
      }
      return;
    }
    if (
      ![
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'KeyA',
        'KeyD',
        'KeyW',
        'KeyS',
        ...Object.keys(shortcuts),
        'KeyP',
        'ShiftLeft',
        'ShiftRight',
        'KeyF',
        'Space',
        'Escape',
        'Enter',
        'KeyM',
        'KeyR',
        'Home',
        'BracketLeft',
        'BracketRight',
      ].includes(k)
    )
      return;
    if (e.target instanceof HTMLInputElement && k.startsWith('Arrow')) return;
    if (
      (k === 'Enter' || k === 'Space') &&
      e.target instanceof HTMLButtonElement &&
      !e.target.hidden &&
      e.target.offsetWidth
    )
      return;
    e.preventDefault();
    if (e.type === 'keyup') {
      key.delete(k);
      return;
    }
    if (e.repeat) return;
    if (k === 'KeyF') return present('full');
    if (k === 'KeyM') return present('audio');
    if (manual) {
      if (k === 'Escape' || k === 'Enter') present('close');
      return;
    }
    if (k === 'Escape' || k === 'KeyP') {
      if (!g.finished && g.mode !== 'title') present('pause');
      return;
    }
    if (k === 'Enter') {
      if (paused) return present('pause');
      if (g.mode === 'title') return present('start');
      if (g.scene) return present('skip');
      if (g.finished) return present(g.mode === 'victory' ? 'menu' : 'retry');
    }
    if (paused || g.mode !== 'fight') return;
    if (k === 'KeyR' || k === 'Home') {
      cancelPointer();
      g.view = combatView(g.boss ? 'boss' : g.training ? 'spar' : 'wave');
      return;
    }
    if (g.drill && (k === 'BracketLeft' || k === 'BracketRight'))
      return present(k === 'BracketLeft' ? 'previous' : 'next');
    audio.start();
    key.add(k);
    const cmd = shortcuts[k];
    if (cmd) g.input(cmd);
  }
  window.addEventListener('keydown', keyboard);
  window.addEventListener('keyup', keyboard);
  function away() {
    reset();
    if (active && !g.finished && g.mode !== 'title' && !paused) {
      paused = true;
      audio.pause(true);
    }
  }
  window.addEventListener('blur', away);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      away();
      audio.pause(true);
    } else if (!active || (!paused && !manual) || manual === 'mix') audio.pause(false);
  });
  const put = (el, s) => {
    if (el.textContent !== s) el.textContent = s;
  };
  const rich = (el, s) => {
    if (el.saved !== s) {
      el.saved = s;
      el.innerHTML = s;
    }
  };
  function bar(cls, n) {
    for (const bar of ui.querySelectorAll('.' + cls + ' i,.' + cls + ' em'))
      bar.style.transform = 'scaleX(' + n + ')';
  }
  function anchor(el, a, y) {
    v.set(a.x, y, a.z).project(camera);
    const on = v.z < 1 && Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.02;
    el.hidden = !on;
    if (on) {
      el.style.left = 50 + 50 * v.x + '%';
      el.style.top = 50 - 50 * v.y + '%';
    }
  }
  function textEvents() {
    for (const e of g.events) {
      // Use the same camera as the hit labels. Screen position matters
      // when the camera follows the hero or switches to a cutscene.
      const pan = v.set(e.x, e.y, e.z).project(camera).x;
      audio.cue(e, Number.isFinite(pan) ? max(-1, min(1, pan)) : 0, g.view.yaw);
      if (e.kind === 'change') titleHint = g.time + 1.54;
      if (!['hit', 'heal', 'hurt', 'evade', 'parry'].includes(e.kind)) continue;
      const el = document.createElement('div');
      el.className = 'damage';
      el.dataset.type = e.variant || e.kind;
      el.textContent =
        e.kind === 'parry'
          ? '방벽 반격'
          : e.kind === 'evade'
            ? '완벽 회피'
            : (e.kind === 'heal' ? '+' : e.kind === 'hurt' ? '−' : '') + e.value;
      get('.numbers').append(el);
      labels.set(e, el);
    }
    g.events.length = 0;
    for (const [e, el] of labels) {
      const h = e.impact;
      const age = h ? g.fxTime - h.start : g.time - e.time;
      if (age > 0.79) {
        labels.delete(e);
        el.remove();
        continue;
      }
      if (h) {
        const t = 1 - exp(-age * 8.6);
        const dir = h.screenX;
        const rise = (g.reducedMotion ? 0.22 : 0.62) * t;
        const scale =
          (h.heavy ? 1.27 : h.block ? 0.9 : 1) *
          (g.reducedMotion ? 1 : 1 + 0.43 * exp(-age * 15) * cos(26 * age));
        const height = min(1.69 * e.y, 3.22);
        anchor(el, e, height + rise + 0.13 - 0.48 * age * age);
        const shift = g.reducedMotion ? 0 : dir * (1.15 + t * 0.94);
        el.style.transform = 'translate(calc(-50% + ' + shift + 'em),-100%) scale(' + scale + ')';
        el.dataset.weight = h.heavy ? 'heavy' : 'normal';
      } else anchor(el, e, Math.min(e.y * 1.67, 3.48) + 0.51 + age * 1.17);
      el.style.opacity = 1 - ease(age, h ? 0.26 : 0.39, h ? 0.61 : 0.78);
    }
  }
  function hud() {
    const p = g.hero,
      b = g.boss,
      t = g.elapsed;
    const overlay = paused ? 'paused' : g.finished ? g.mode : '';
    if (modal !== overlay) {
      modal = overlay;
      const win = modal === 'victory',
        dead = modal === 'defeat';
      if (win && g.trial && lastTrial !== g.trial) {
        lastTrial = g.trial;
        const record = saveTrialRecord(storage, g.statsTime, g.trial.hits);
        trialRecord = readTrialRecord(storage);
        Object.assign(g.trial, { record });
      }
      put(get('.modal .latin'), g.trial ? 'ECLIPSE TRIAL' : win ? 'VICTORY' : dead ? 'FALLEN' : 'PAUSED');
      put(get('.modal h2'), win ? (g.trial ? '일식의 시련 돌파' : '새벽의 귀환') : dead ? '꺼져 가는 빛' : '일시정지');
      put(
        get('.modal p'),
        g.trial
          ? (win || dead ? '전투 ' + clock(g.statsTime) + ' · 피격 ' + g.trial.hits + '회' +
              (win ? ' · 돌파 메달' + (g.trial.hits === 0 ? ' · 무피격 메달' : '') +
                (g.statsTime <= trialTimeGoal ? ' · 속도 메달' : '') +
                (!g.trial.record.saved ? ' · 기록 저장 불가' : g.trial.record.best ? ' · 신기록' : '') : '')
            : (g.stage + 1) + '/3 ' + trialRounds[g.stage])
          : win || dead
          ? '처치 ' +
              g.kills +
              '   ·   완벽 회피 ' +
              g.evades +
              '   ·   전투 ' +
              Math.round(g.statsTime) +
              '초'
          : g.drill
            ? '패턴 연습　·　무피격 ' + g.drill.clean + ' / ' + g.drill.attempts
            : g.training
              ? '타격 연습'
              : stages[g.stage],
      );
      rich(
        get('.modal .options'),
        (win
          ? button(g.trial ? 'trial' : 'start', g.trial ? '시련 다시 도전' : '다시 시작')
          : dead
            ? button('retry', g.trial ? '시련 처음부터' : b ? '보스 재도전' : '다시 도전')
            : button('pause', '계속하기')) +
          (dead && b && !g.trial ? button('repeatPattern', '이 패턴 연습') : '') +
          (paused && g.drill ? button('realDuel', '실전 결투') : '') +
          (paused && g.training ? button('hero', '기술 감상') : '') +
          (!win ? button('help', '조작법') : '') +
          (!win && !dead ? button('mix', '소리 설정') : '') +
          button('menu', '메인 화면'),
      );
    }
    get('.modal').hidden = !overlay;
    ui.dataset.scene = g.mode;
    get('.menu').hidden = g.mode !== 'title';
    if (g.mode === 'title') {
      const best = get('.trial-best');
      best.hidden = !trialRecord.best;
      if (trialRecord.best) put(best, '시련 최고 ' + clock(trialRecord.best / 1000) +
        (trialRecord.flawless ? ' · 무피격 최고 ' + clock(trialRecord.flawless / 1000) : ''));
    }
    get('.book').hidden = !manual;
    get('.menu').inert = !!manual;
    get('.tools').inert = !!manual;
    get('.modal').inert = !!manual;
    get('.hud').inert = !!manual || paused;
    get('.bars').hidden = !g.scene;
    btn('skip').hidden = !g.scene || paused;
    btn('pause').hidden = g.finished || paused || g.mode === 'title';
    get('.burn').style.opacity = g.red * 0.89;
    const story =
      g.mode === 'intro'
        ? t < 3.55
          ? '성당의 마지막 종이 울렸다.'
          : t < 5.12
            ? '죽은 자들이 제단을 지킨다.'
            : '해가 지기 전에, 이 저주를 끝낸다.'
        : g.mode === 'arrival'
          ? t < 2.17
            ? '너도 한때는 빛을 섬겼을 텐데.'
            : t < 3.53
              ? ''
              : '내가 바로 그 빛의 그림자다.'
          : t < 3.73
            ? '마침내 긴 밤이 끝났다.'
            : '첫 햇살이 다시 성당을 비춘다.';
    if (g.scene)
      rich(
        get('.caption'),
        story
          ? '<small>' +
              (g.mode === 'arrival' && t > 3.53
                ? '일식의 기사'
                : g.mode === 'arrival' || (g.mode === 'intro' && t >= 5.12)
                  ? '태양의 기사'
                  : '') +
              '</small>' +
              story
          : '',
      );
    get('.hud').hidden = !(g.mode === 'fight' || g.mode === 'next');
    if (get('.hud').hidden) return;
    bar('health', p.hp / p.max);
    bar('energy', p.energy / 100);
    put(get('.stats b'), p.hp + ' / ' + p.max);
    put(get('.stats small'), '빛 ' + Math.floor(p.energy));
    get('.objective').hidden = !!b;
    get('.boss').hidden = !b;
    get('.drill-panel').hidden = !g.drill;
    if (b) {
      bar('life', b.hp / b.max);
      get('.choose').hidden = !g.drill;
      put(
        get('.boss b'),
        (g.drill ? '훈련 · ' + patterns[g.drill.name].name : g.trial ? '3 / 3 · ' + trialRounds[2] : '일식의 기사') +
          '  ' +
          (g.phase === 1 ? 'Ⅰ' : 'Ⅱ'),
      );
      const spec = patterns[b.pattern],
        warn = get('.pattern');
      warn.style.color = b.rest > 0 ? '#ffdf78' : '#ffcab4';
      put(
        warn,
        b.rest > 0
          ? '반격 기회' + (g.drill && hints ? ' · ' + (Math.ceil(b.rest * 10) / 10).toFixed(1) + '초' : '')
          : b.attack < 0 || b.attack > b.last
            ? ''
            : spec.name +
              '  ·  ' +
              (b.attack > b.wind && b.last > b.wind
                ? b.pattern === 'cross'
                  ? '측면 균열'
                  : b.pattern === 'cleave'
                    ? '뒤쪽 반월'
                    : '연속 낙성'
                : spec.cue),
      );
      warn.hidden = !warn.textContent;
      if (g.drill) {
        const d = g.drill;
        const toggle = get('[data-do=drillHints]');
        put(get('.drill-panel strong'), d.goal ? '목표 달성 · 3회 연속 반격' : '연속 반격 ' + d.streak + '/3');
        put(toggle, hints ? '도움말 켜짐' : '도움말 꺼짐');
        toggle.setAttribute('aria-pressed', String(hints));
        put(get('.drill-panel p'), hints ? d.advice || d.last || '피격 없이 버티고, 금빛 반격 기회에 공격하세요.' : '');
      }
    } else
      rich(
        get('.objective'),
        g.training
          ? '타격 연습<small>' + roster[g.enemies[0].role].name + '</small>'
          : (g.trial ? (g.stage + 1) + ' / 3 · ' + trialRounds[g.stage] : stages[g.stage]) + '<small>남은 적　' + g.enemies.filter((a) => a.hp > 0).length + '</small>',
      );
    [...get('.foes').children].forEach((el, i) => {
      const a = g.enemies[i];
      el.hidden = !a || !a.hp || !!b;
      if (!el.hidden) {
        anchor(el, a, 2.09 * a.scale + 0.09);
        for (const fill of el.children) fill.style.transform = 'scaleX(' + a.hp / a.max + ')';
      }
    });
    updateHud(g);
    const tip = g.trial ? '시련 ' + clock(g.statsTime) + '　·　피격 ' + g.trial.hits + '회' : g.training
      ? g.kills
        ? ''
        : matchMedia('(pointer:coarse)').matches
          ? '연격을 길게 눌러 세 번 공격하세요'
          : '왼쪽 드래그로 시점 조절　·　클릭 또는 J로 연격'
      : g.drill
        ? '무피격 ' +
          g.drill.clean +
          ' / ' +
          g.drill.attempts +
          '　·　' +
          (b.rest > 0
            ? g.drill.hits
              ? '피격 ' + g.drill.hits + '회'
              : '방어 성공'
            : '패턴 ' + (g.drill.index + 1) + ' / ' + drills.length)
        : g.stage === 0 && t < 7.2
          ? matchMedia('(pointer:coarse)').matches
            ? '왼쪽 스틱으로 이동 · 연격을 길게 누르세요'
            : 'WASD 이동　·　J 연격　·　2 화염참　·　3 방벽　·　Space 회피'
          : p.hp < 66 && p.heal
            ? '성수로 체력을 회복하세요'
            : p.boost > 0
              ? '공격력 증가'
              : '';
    get('.tip').style.opacity = tip ? 1 : 0;
    if (tip) put(get('.tip span'), tip);
    const banner =
      g.mode === 'next'
        ? g.trial ? trialRounds[g.stage] + ' 돌파' : g.stage === 0
          ? '근위대 출현'
          : '제단의 봉인 해제'
        : titleHint > g.time
          ? '개기일식'
          : '';
    get('.banner').hidden = !banner;
    put(get('.banner'), banner);
  }
  function frame(dt) {
    if (pointer && !pointer.dragging && !pointer.attacking && performance.now() - pointer.start >= 260) {
      pointer.attacking = true;
      g.input('strike');
    }
    const held = (a, b) => Number(key.has(a) || key.has(b));
    const input = {
      x: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft') + padX,
      z: held('KeyS', 'ArrowDown') - held('KeyW', 'ArrowUp') + padZ,
      walk: !!held('ShiftLeft', 'ShiftRight'),
      hold: holding !== false || pointer?.attacking || key.has('KeyJ') || key.has('Digit1'),
    };
    const before = g.time,
      beforeFX = g.fxTime;
    g.reducedMotion = reduce.matches;
    if (!paused && !manual) {
      g.advance(dt, input);
    }
    if (pointer && !inFight()) cancelPointer();
    if ((!paused && !manual) || manual === 'mix') audio.play(g, manual === 'mix' ? audition : null);
    direct(camera, g, g.time - before);
    textEvents();
    hud();
    return g.fxTime - beforeFX;
  }
  return {
    enter,
    frame,
    galleryMusic,
    get active() {
      return active;
    },
    get paused() {
      return paused || !!manual;
    },
  };
}
