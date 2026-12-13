// Loopback only. Serve the screening room, downloadable masters and offline game.
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname } from "node:path";
const allowed = new Set([
  "/index.html",
  "/preview/Sun-Knight-Theater.html",
  "/preview/Sun-Knight-Short.mp4",
  "/preview/Sun-Knight-Trailer.mp4",
  "/preview/share/Sun-Knight-Short-720p.mp4",
  "/preview/share/Sun-Knight-Trailer-720p.mp4",
  "/preview/Sun-Knight-Poster.jpg",
  "/preview/Sun-Knight-Short.jpg",
  "/trailer/public/type/cinzel.woff2",
  "/trailer/public/type/serif.woff2",
  "/trailer/public/art/seal.png",
  "/trailer/public/art/sky.jpg",
]);
const mime = {
  ".mp4": "video/mp4",
  ".html": "text/html; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".woff2": "font/woff2",
};
const root = new URL("../../", import.meta.url);
const port = Number(process.env.SCREEN_PORT || 4178);
const server = createServer(async (req, res) => {
  const request = (req.url || "").split("?")[0];
  if (request === "/")
    return res
      .writeHead(302, { Location: "/preview/Sun-Knight-Theater.html" })
      .end();
  if (!["GET", "HEAD"].includes(req.method) || !allowed.has(request))
    return res.writeHead(404).end();
  const file = new URL(request.slice(1), root);
  let size;
  try {
    size = (await stat(file)).size;
  } catch {
    return res.writeHead(404).end();
  }
  const headers = {
    "Content-Type": mime[extname(request)],
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-cache",
  };
  let start = 0,
    end = size - 1,
    code = 200;
  if (req.headers.range) {
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (!range || !(range[1] || range[2]))
      return res.writeHead(416, { "Content-Range": "bytes */" + size }).end();
    start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : end;
    if (start >= size || end < start)
      return res.writeHead(416, { "Content-Range": "bytes */" + size }).end();
    headers["Content-Range"] = "bytes " + start + "-" + end + "/" + size;
    code = 206;
  }
  res.writeHead(code, { ...headers, "Content-Length": end - start + 1 });
  if (req.method === "HEAD") return res.end();
  const stream = createReadStream(file, { start, end });
  res.once("close", () => stream.destroy());
  stream.once("error", () => res.destroy());
  stream.pipe(res);
});
server.listen(port, "127.0.0.1", () =>
  console.log(
    "SUN KNIGHT  http://127.0.0.1:" + port + "/preview/Sun-Knight-Theater.html",
  ),
);
