import { record } from "../../tools/campaign-input.mjs";
import { shortcuts } from "../../src/hotbar.js";
import { Battle } from "../../src/battle.js";
import { writeFile, mkdir } from "node:fs/promises";
const g = new Battle();
const { frames } = record({ rate: 60, showcase: true });
g.start(false);
const held = new Set(),
  action = [];
const I = (a) => Math.round(a * 100) / 100;
const pos = (a) => [a.role, I(a.x), I(a.z), I(a.yaw)];
for (const [i, f] of frames.entries()) {
  for (const code of f.up) held.delete(code);
  for (const code of f.down) {
    held.add(code);
    if (shortcuts[code]) g.input(shortcuts[code]);
  }
  g.advance(1 / 60, {
    x: Number(held.has("KeyD")) - Number(held.has("KeyA")),
    z: Number(held.has("KeyS")) - Number(held.has("KeyW")),
    hold: held.has("KeyJ"),
  });
  const ev = g.events.map((e) => e.kind + (e.variant ? "/" + e.variant : ""));
  action.push({
    p: pos(g.hero).slice(1),
    e: g.enemies.filter((a) => a.hp > 0).map(pos),
    ev,
    move: g.hero.strike,
    mode: g.mode,
  });
  g.events.length = 0;
}
await mkdir(".checks/film", { recursive: true });
await writeFile(".checks/film/beats.json", JSON.stringify(action));
const [start, end] = process.argv.slice(2).map(Number);
action.forEach((a, i) => {
  if (i < (start || 0) || i > (end || 5100) || (!a.ev.length && i % 30)) return;
  console.log(
    i,
    a.p.join(" "),
    a.e.map(([r, x, z]) => r[0] + ":" + x + "," + z).join(" "),
    a.ev.join(" "),
  );
});
