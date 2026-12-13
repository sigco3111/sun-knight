// From the game root: node trailer/tools/record.mjs
// The browser owns the scene, animation and HUD. Step its clock at 60 Hz, feed
// the project's recorded input stream, and require a frame-accurate match.
import { record } from "../../tools/campaign-input.mjs";
import { chromium } from "playwright-core";
import { writeFile, mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { pathToFileURL } from "node:url";
import path from "node:path";
export const temp = ".checks/film";
export const fps = 60;
export const ff = process.env.FFMPEG || "ffmpeg";
export const browserOptions = {
  channel: "chrome",
  headless: true,
  args: [
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
  ],
};
export function film(file) {
  const enc = spawn(
    ff,
    [
      "-loglevel",
      "error",
      "-y",
      "-f",
      "image2pipe",
      "-vcodec",
      "mjpeg",
      "-framerate",
      String(fps),
      "-i",
      "-",
      "-an",
      "-vf",
      "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
      "-color_primaries",
      "bt709",
      "-colorspace",
      "bt709",
      "-color_trc",
      "bt709",
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "13",
      "-g",
      "30",
      "-movflags",
      "+faststart",
      file,
    ],
    { stdio: ["pipe", "ignore", "inherit"], windowsHide: true },
  );
  const done = once(enc, "close");
  return {
    push: async (buf) => {
      if (!enc.stdin.write(buf)) await once(enc.stdin, "drain");
    },
    close: async () => {
      enc.stdin.end();
      if ((await done)[0]) throw Error("Failed to encode " + file);
    },
  };
}
export async function prepare(
  browser,
  {
    width = 1920,
    height = 1080,
    url = "index.html",
    hash = "",
    duration = 95,
    hide = false,
    sound = true,
  } = {},
) {
  const p = await browser.newPage({ viewport: { width, height } });
  p.on("pageerror", (e) => console.error(e));
  p.on("console", (m) => {
    if (m.type() === "error" || m.text().startsWith("Sun Knight"))
      console.log(m.text().slice(0, 260));
  });
  await p.addInitScript(
    ({ duration, sound }) => {
      let clock = 1000,
        q = [];
      localStorage.setItem("sun-knight-music", "0");
      localStorage.setItem("sun-knight-effects", "75");
      window.requestAnimationFrame = (fn) => q.push(fn);
      performance.now = () => clock;
      if (sound)
        window.AudioContext = class extends OfflineAudioContext {
          constructor() {
            super(2, 48000 * duration, 48000);
            window.rec = this;
          }
          get currentTime() {
            return (clock - 1000) / 1000;
          }
          suspend() {
            return Promise.resolve();
          }
          resume() {
            return Promise.resolve();
          }
        };
      else window.AudioContext = undefined;
      window.present = (f, ms = 1000 / 60) => {
        if (f) {
          for (const [type, keys] of [
            ["keyup", f.up],
            ["keydown", f.down],
          ])
            for (const code of keys)
              window.dispatchEvent(new KeyboardEvent(type, { code }));
        }
        clock += ms;
        q.splice(0).forEach((fn) => fn(clock));
        const { state, hp, foes } = document.getElementById("view").dataset;
        if (f?.state && (f.state !== state || f.hp !== +hp || f.foes !== foes))
          throw Error(
            "Replay drift at " +
              clock +
              " " +
              JSON.stringify({ state, hp, foes, f }),
          );
        if (document.querySelector("#fallback")) throw Error("Render failed");
      };
    },
    { duration, sound },
  );
  await p.goto(pathToFileURL(url).href + hash);
  await p
    .locator("#view[data-ready]")
    .waitFor({ state: "attached", timeout: 90000 });
  // Keep the combat HUD, hide hints and browser utility buttons. The cinematic camera is clean.
  await p.addStyleTag({
    content: hide
      ? "#game,nav,#gallery-tools,#moves{visibility:hidden!important}"
      : "#game .tools,#game .tip{visibility:hidden!important}",
  });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(1020);
  return p;
}
export async function getSound(p, file) {
  const audio = await p.evaluate(async () => {
    const data = await window.rec.startRendering(),
      pcm = new Int16Array(data.length * 2);
    for (let i = 0; i < 2; i++) {
      const channel = data.getChannelData(i);
      for (let j = 0; j < data.length; j++)
        pcm[2 * j + i] = Math.max(-32767, Math.min(32767, channel[j] * 32767));
    }
    const bytes = new Uint8Array(pcm.buffer);
    const pieces = [];
    for (let i = 0; i < bytes.length; i += 24576)
      pieces.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))));
    return pieces;
  });
  await writeFile(file, Buffer.from(audio.join(""), "base64"));
}
export const grab = (p) =>
  p.screenshot({ type: "jpeg", quality: 98, timeout: 60000 });
export async function campaign({ portrait = false, sound = !portrait } = {}) {
  await mkdir(temp, { recursive: true });
  const { frames } = record({ rate: fps, showcase: true });
  const id = portrait ? "portrait" : "campaign";
  await writeFile(temp + "/input.json", JSON.stringify(frames));
  const browser = await chromium.launch(browserOptions);
  try {
    const p = await prepare(
      browser,
      portrait ? { width: 1080, height: 1920, sound } : { sound },
    );
    await p.mouse.click(6, 6);
    await p.click("[data-do=start]");
    await p.mouse.move(2, 2);
    const enc = film(temp + "/" + id + ".mp4");
    const start = Date.now();
    try {
      for (const [i, f] of frames.entries()) {
        if (portrait && [412, 417, 1701, 1706].includes(i))
          await p.evaluate(() =>
            document
              .querySelector("#view")
              .dispatchEvent(new WheelEvent("wheel", { deltaY: -135 })),
          );
        await p.evaluate((f) => window.present(f), f);
        const frame = await grab(p);
        await enc.push(frame);
        if (i % 120 === 0) {
          console.log(
            id,
            i,
            f.state,
            f.stage,
            ((Date.now() - start) / 1000).toFixed(2),
          );
          await writeFile(temp + "/" + id + "-" + i + ".jpg", frame);
        }
      }
    } finally {
      await enc.close();
    }
    if (sound) await getSound(p, temp + "/" + id + ".raw");
    console.log("OK", id, frames.length);
  } finally {
    await browser.close();
  }
}
if (import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href)
  await campaign({ portrait: process.argv.includes("--portrait") });
