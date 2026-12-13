// In-engine dolly, focus pull and shutter. Same shaders and inline assets.
// Build in a temporary directory; never change the playable index.html.
import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { chromium } from "playwright-core";
import { prepare, grab, film, temp, browserOptions } from "./record.mjs";
import { record } from "../../tools/campaign-input.mjs";
import { shots } from "./takes.mjs";
const buildURL = temp + "/camera.html";
export async function setup() {
  await mkdir(temp + "/stills", { recursive: true });
  await mkdir("trailer/public/film", { recursive: true });
  const engine = await readFile("src/renderer.js", "utf8");
  const before = "const focal = camera.projectionMatrix.elements[5] * 0.5;";
  const after = "actor.update(time, camera);";
  if (!engine.includes(before) || !engine.includes(after))
    throw Error("Renderer changed");
  const contents = engine
    .replace(
      before,
      `
   const c=window.lens;
   if(c){
     const [x,y,z,u,v,w,f,d,b=0.78,roll=0]=c;
     camera.position.set(x,y,z); camera.lookAt(u,v,w);
     camera.rotateZ(roll); camera.fov=f; camera.aspect=innerWidth/innerHeight;
     camera.updateProjectionMatrix(); camera.updateMatrixWorld();
     moving=true;
   }
 ` + before,
    )
    .replace(
      after,
      after +
        `
   if(window.gate===false)return;
   if(c)uniforms.focus.value.set(c[7]||0,c[8]??0.78);
 `,
    );
  const res = await build({
    entryPoints: ["src/main.js"],
    write: false,
    minify: true,
    bundle: true,
    format: "iife",
    target: "es2022",
    loader: {
      ".css": "text",
      ".glsl": "text",
      ".vert": "text",
      ".frag": "text",
    },
    plugins: [
      {
        name: "dolly",
        setup(b) {
          b.onLoad({ filter: /[\\/]src[\\/]renderer\.js$/ }, ({ path: p }) => ({
            contents,
            resolveDir: path.dirname(p),
          }));
        },
      },
    ],
  });
  const page = await readFile("index.html", "utf8");
  const idx = page.lastIndexOf("<script>");
  if (idx < 0) throw Error("Unexpected index");
  await writeFile(
    buildURL,
    page.slice(0, idx + 8) +
      res.outputFiles[0].text.replaceAll("</script", "<\\/script") +
      "</script></body></html>",
  );
}
function lens(shot, i, vertical) {
  const { len, a, b = a, va, vb = va, curve = 0 } = shot;
  const k = i / (len - 1),
    u = k + curve * (k * k * (3 - 2 * k) - k);
  const from = vertical && va ? va : a,
    to = vertical && vb ? vb : b;
  if (!from) return undefined;
  return from.map((x, j) => x + (to[j] - x) * u);
}
export async function shoot({
  names = [],
  vertical = false,
  probe = false,
  poster = false,
} = {}) {
  await setup();
  const list = shots.filter((s) => !names.length || names.includes(s.name));
  if (!list.length) throw Error("No matching takes");
  const browser = await chromium.launch(browserOptions);
  const scale = probe ? 0.5 : poster ? 2 : 1;
  const { frames } = record({ rate: 60, showcase: true });
  try {
    for (const mode of new Set(list.map((s) => s.mode))) {
      const group = list
        .filter((s) => s.mode === mode)
        .sort((a, b) => a.start - b.start);
      const live = mode === "campaign";
      const p = await prepare(browser, {
        width: scale * (vertical ? 1080 : 1920),
        height: scale * (vertical ? 1920 : 1080),
        url: buildURL,
        hash: live ? "" : "#" + mode,
        hide: true,
        sound: false,
      });
      try {
        if (live)
          await p.evaluate(() =>
            document.querySelector("[data-do=start]").click(),
          );
        const takes = group.map((s) => ({
          ...s,
          id: (vertical ? "v-" : "") + s.name,
        }));
        let end = Math.max(...takes.map((s) => s.start + s.len));
        for (let i = 0; i < end; i++) {
          const options = takes.filter(
            (s) => s.start <= i && i < s.start + s.len,
          );
          if (options.length > 1) throw Error("Overlapping takes in " + mode);
          const s = options[0],
            j = s ? i - s.start : 0;
          const shootFrame =
            s &&
            (!(probe || poster) ||
              (s.picks || [0, Math.floor(s.len / 2), s.len - 1]).includes(j));
          const active = s && lens(s, j, vertical);
          if (s && j === 0) {
            console.log("Take", s.id, s.start, s.len);
            if (!probe && !poster)
              s.encoder = film("trailer/public/film/" + s.id + ".mp4");
          }
          await p.evaluate(
            ([f, lens, gate, rate]) => {
              window.gate = gate;
              window.lens = lens;
              window.present(f, 1000 / (rate || 60));
            },
            [live ? frames[i] : null, active, Boolean(shootFrame), s?.rate],
          );
          if (shootFrame) {
            const buf = await grab(p);
            if (poster && !vertical && s.name === "portrait" && j === 0)
              await writeFile("trailer/public/art/knight.jpg", buf);
            if (poster && !vertical && s.name === "shadow" && j === s.len - 1)
              await writeFile("trailer/public/art/eclipse.jpg", buf);
            if (probe || poster)
              await writeFile(
                temp +
                  "/stills/" +
                  (poster ? "print-" : "") +
                  s.id +
                  "-" +
                  j +
                  ".jpg",
                buf,
              );
            else await s.encoder.push(buf);
          }
          if (s && j === s.len - 1 && s.encoder) await s.encoder.close();
        }
      } finally {
        await p.close();
      }
    }
  } finally {
    await browser.close();
  }
}
if (import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  await shoot({
    names: args.filter((a) => !a.startsWith("-")),
    vertical: args.includes("--vertical"),
    probe: args.includes("--probe"),
    poster: args.includes("--poster"),
  });
}
