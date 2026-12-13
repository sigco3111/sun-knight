import { spawnSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";
import { temp, ff, fps } from "./record.mjs";
const dst = "trailer/public";
await mkdir(dst + "/film", { recursive: true });
await mkdir(dst + "/art", { recursive: true });
for (const [name, left, top, width, height] of [
  ["seal", 10, 9, 515, 516],
  ["ornament", 28, 867, 1480, 102],
  ["needle", 1015, 15, 508, 508],
]) {
  await sharp("art/gui/gold.png")
    .extract({ left, top, width, height })
    .png()
    .toFile(dst + "/art/" + name + ".png");
}
await sharp("art/solar.png")
  .resize(1920)
  .webp({ quality: 97 })
  .toFile(dst + "/art/dial.webp");
if (process.argv.includes("--art")) process.exit();
// Keep handles for editorial trims without copying the 2 uncut 85-second masters into Studio.
for (const [name, first, last] of [
  ["counter", 466, 688],
  ["guard", 830, 1131],
  ["crescent", 1712, 2021],
  ["fissure", 3032, 3252],
  ["blackout", 3274, 3474],
  ["stars", 3572, 3835],
  ["v-guard", 883, 1108],
  ["v-crescent", 1726, 1966],
  ["v-stars", 3592, 3844],
]) {
  const source = name.startsWith("v-") ? "portrait" : "campaign";
  const result = spawnSync(
    ff,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-ss",
      (first / fps).toFixed(7),
      "-i",
      temp + "/" + source + ".mp4",
      "-frames:v",
      String(last - first),
      "-an",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-preset",
      "fast",
      "-crf",
      "13",
      "-g",
      "30",
      "-movflags",
      "+faststart",
      dst + "/film/" + name + ".mp4",
    ],
    { stdio: "inherit", windowsHide: true },
  );
  if (result.status) throw Error("Trim failed " + name);
  console.log(name, first, last - first);
}
