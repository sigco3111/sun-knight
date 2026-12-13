import { chromium } from "playwright-core";
import { readFile, writeFile } from "node:fs/promises";
import { film, browserOptions, temp } from "./record.mjs";
const probe = process.argv.includes("--probe");
const browser = await chromium.launch(browserOptions);
const chart =
  "data:image/webp;base64," +
  (await readFile("trailer/public/art/dial.webp")).toString("base64");
const frag = await readFile("trailer/tools/corona.frag", "utf8");
try {
  for (const vertical of [false, true]) {
    const width = vertical ? 1080 : 1920,
      height = vertical ? 1920 : 1080;
    const page = await browser.newPage({ viewport: { width, height } });
    await page.evaluate(
      async ([W, H, code, texture]) => {
        const surf = document.createElement("canvas");
        surf.width = W;
        surf.height = H;
        const gl = surf.getContext("webgl2", {
          alpha: false,
          antialias: false,
          preserveDrawingBuffer: true,
        });
        const program = gl.createProgram();
        for (const [source, type] of [
          [
            "#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}",
            gl.VERTEX_SHADER,
          ],
          [code, gl.FRAGMENT_SHADER],
        ]) {
          const s = gl.createShader(type);
          gl.shaderSource(s, source);
          gl.compileShader(s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
            throw Error(gl.getShaderInfoLog(s));
          gl.attachShader(program, s);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS))
          throw Error(gl.getProgramInfoLog(program));
        gl.useProgram(program);
        const image = new Image();
        image.src = texture;
        await image.decode();
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGB,
          gl.RGB,
          gl.UNSIGNED_BYTE,
          image,
        );
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          gl.LINEAR_MIPMAP_LINEAR,
        );
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.uniform2f(gl.getUniformLocation(program, "res"), W, H);
        const beat = gl.getUniformLocation(program, "beat");
        window.frame = (n) => {
          gl.uniform1f(beat, n);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          return surf.toDataURL("image/jpeg", 0.988).split(",")[1];
        };
      },
      [width, height, frag, chart],
    );
    const id = vertical ? "v-halo" : "halo";
    const enc = probe ? null : film("trailer/public/film/" + id + ".mp4");
    try {
      for (
        let frame = vertical ? -26 : -61;
        frame < (vertical ? 196 : 307);
        frame++
      ) {
        if (probe && ![-61, -26, -10, 0, 14, 66, 163, 290].includes(frame))
          continue;
        const buf = Buffer.from(
          await page.evaluate((n) => window.frame(n), frame),
          "base64",
        );
        if (!vertical && frame === 163)
          await writeFile("trailer/public/art/sky.jpg", buf);
        if (probe)
          await writeFile(temp + "/stills/" + id + "-" + frame + ".jpg", buf);
        else await enc.push(buf);
      }
    } finally {
      await enc?.close();
      await page.close();
    }
    console.log(id, "OK");
  }
} finally {
  await browser.close();
}
