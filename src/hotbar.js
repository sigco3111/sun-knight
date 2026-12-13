import { combinations } from './rhythm.js';
const { max, min, ceil, round } = Math;
export const spells = [
  ['strike', '연격', '1', 'J · 왼쪽 클릭', '누르고 있으면 세 번 연속 공격합니다.'],
  ['ember', '화염참', '2', '재사용 4.6초', '앞으로 파고들며 불꽃을 일으킵니다.'],
  ['ward', '빛의 방벽', '3', '재사용 5.4초', '타격 직전에 사용하면 한 번 막고 반격합니다.'],
  ['dash', '회피', '4', 'Space', '이동 방향으로 빠르게 몸을 피합니다.'],
  ['sun', '태양파', 'Q', 'K · 오른쪽 클릭 · 빛 60', '주위의 모든 적에게 빛의 파동을 보냅니다.'],
  ['heal', '성수', 'E', '체력 56 회복', '체력이 낮을 때 한 병을 사용합니다.'],
];
export const actions = spells.map(([id]) => id);
export const shortcuts = Object.fromEntries([
  ...spells.map(([id, , key]) => [
    (key.length === 1 && key >= '0' && key <= '9' ? 'Digit' : 'Key') + key,
    id,
  ]),
  ['KeyJ', 'strike'],
  ['Space', 'dash'],
  ['KeyK', 'sun'],
]);
export const hotbar = spells
  .map(
    ([cmd, name, key, label, desc], i) =>
      '<button class="skill" data-do="' +
      cmd +
      '" aria-label="' +
      name +
      '" aria-keyshortcuts="' +
      key +
      '" style="--icon:var(--spell-' +
      i +
      ')">' +
      '<span class="picture"><i></i></span><strong></strong><kbd>' +
      key +
      '</kbd>' +
      '<span class="tooltip"><b>' +
      name +
      '</b><small>' +
      label +
      '</small>' +
      desc +
      '</span></button>',
  )
  .join('');
export const radar =
  '<div aria-hidden="true" class="radar"><div class="chart">' +
  '<i></i>'.repeat(5) +
  '<em></em></div></div>';

export function instruments(ui) {
  const map = ui.querySelector('.chart'),
    pointer = map.querySelector('em'),
    enemies = [...map.querySelectorAll('i')];
  const slots = spells.map(([cmd]) => {
    const el = ui.querySelector('[data-do=' + cmd + ']');
    return { el, pic: el.querySelector('i'), count: el.querySelector('strong') };
  });
  function update(i, cooldown, duration, value, active) {
    const { el, pic, count } = slots[i];
    const opacity = min(1, max(0, cooldown / duration));
    const fill = round(opacity * 360);
    const next = String(value ?? (cooldown > 0 ? ceil(cooldown * 10) / 10 : ''));
    if (count.textContent !== next) count.textContent = next;
    if (el.dataset.cool !== String(fill)) {
      el.dataset.cool = String(fill);
      pic.style.setProperty('--wait', fill + 'deg');
      el.classList.toggle('off', fill > 0);
    }
    el.classList.toggle('active', !!active);
  }
  function locate(node, a) {
    node.style.left = 50 + a.x * 4.52 + '%';
    node.style.top = 50 + a.z * 4.52 + '%';
  }
  return (g) => {
    const p = g.hero;
    const attack = p.attack >= 0;
    update(0, 0, 1, '', attack && p.combo < 3);
    update(1, p.emberCD, combinations[4].cd, null, attack && p.combo === 4);
    update(2, p.wardCD, combinations[5].cd, null, p.guard > 0 || p.parry > 0);
    update(3, p.cd, 0.81, '', p.dash > 0);
    update(4, max(0, 60 - p.energy), 60, '', attack && p.combo === 3);
    update(5, p.heal ? p.healCD : 1, p.heal ? 1.1 : 1, p.heal, p.healCD > 0.65);
    slots[4].el.classList.toggle('ready', p.energy >= 60);
    map.style.transform = 'rotate(' + g.view.yaw + 'rad)';
    locate(pointer, p);
    pointer.style.transform = 'translate(-50%,-50%) rotate(' + (Math.PI - p.yaw) + 'rad)';
    enemies.forEach((node, i) => {
      const a = g.enemies[i];
      node.hidden = !a?.hp;
      if (a?.hp) {
        node.classList.toggle('lord', a.role === 'boss');
        node.classList.toggle('danger', a.attack >= 0);
        locate(node, a);
      }
    });
  };
}
