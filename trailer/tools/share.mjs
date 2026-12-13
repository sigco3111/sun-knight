// Local distribution cuts: two-pass AVC with the original 48 kHz stereo stream.
import { spawnSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../../", import.meta.url)));
const run = (args) => {
  const r = spawnSync(
    process.env.FFMPEG || "ffmpeg",
    ["-hide_banner", "-loglevel", "error", "-y", ...args],
    { windowsHide: true, stdio: "inherit" },
  );
  if (r.status !== 0) throw Error("FFmpeg failed: " + (r.error || r.status));
};
mkdirSync(".checks/film", { recursive: true });
mkdirSync("preview/share", { recursive: true });
for (const [name, dim] of [
  ["Trailer", "1280:720"],
  ["Short", "720:1280"],
]) {
  if (process.argv[2] && name !== process.argv[2]) continue;
  const input = "preview/Sun-Knight-" + name + ".mp4";
  const output = "preview/share/Sun-Knight-" + name + "-720p.mp4";
  const opts = [
    "-i",
    input,
    "-vf",
    "scale=" +
      dim +
      ":flags=lanczos:in_color_matrix=bt709:out_color_matrix=bt709,format=yuv420p",
    "-c:v",
    "libx264",
    "-threads",
    "8",
    "-preset",
    "slow",
    "-b:v",
    "7080k",
    "-maxrate",
    "12300k",
    "-bufsize",
    "19100k",
    "-g",
    "120",
    "-color_primaries",
    "bt709",
    "-colorspace",
    "bt709",
    "-color_trc",
    "bt709",
    "-passlogfile",
    ".checks/film/pass-" + name,
  ];
  run([...opts, "-pass", "1", "-an", "-f", "null", "-"]);
  run([
    ...opts,
    "-pass",
    "2",
    "-c:a",
    "copy",
    "-movflags",
    "+faststart",
    output,
  ]);
  const bytes = statSync(output).size;
  console.log(output, bytes);
  if (bytes >= 50e6) throw Error("Oversize " + name);
  if (name === "Short")
    run([
      "-ss",
      "0.35",
      "-i",
      input,
      "-frames:v",
      "1",
      "-q:v",
      "1",
      "-update",
      "1",
      "preview/Sun-Knight-Short.jpg",
    ]);
}
