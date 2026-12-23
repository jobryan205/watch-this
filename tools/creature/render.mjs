// Renders the creature film to ../../scare.mp4 and a still from it to ../../scare.jpg.
//   cd tools/creature && npm install puppeteer-core mp4-muxer && node render.mjs
// Options: --samples 16 (quality)  --scale 1 (0.5 is a quick half-size test)  --at 0.6 (one still, saved as still.png)
// Needs Google Chrome, and really wants a graphics card. Without one, expect a very long wait.
import puppeteer from "puppeteer-core";
import { createServer } from "http";
import { readFile, writeFile } from "fs/promises";
import { dirname, join, basename } from "path";
import { fileURLToPath } from "url";

const here = dirname(fileURLToPath(import.meta.url)), site = join(here, "../..");
const option = (name, otherwise) => { const i = process.argv.indexOf("--" + name); return i < 0 ? otherwise : Number(process.argv[i + 1]); };
const samples = option("samples", 16), scale = option("scale", 1), at = option("at", null);
const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript" };
const server = createServer(async (req, res) => {
  const name = basename(req.url.split("?")[0]);
  const file = name === "muxer.mjs" ? join(here, "node_modules/mp4-muxer/build/mp4-muxer.mjs") : join(here, name);
  try { const body = await readFile(file); res.writeHead(200, { "content-type": types[name.slice(name.lastIndexOf("."))] || "text/plain" }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, protocolTimeout: 0, args: ["--use-angle=" + (process.platform === "darwin" ? "metal" : "default"), "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
page.on("pageerror", (e) => { console.error(e.message); process.exit(1); });
await page.goto(`http://127.0.0.1:${server.address().port}/render.html`);
const movie = await page.evaluate(async (scale) => { MOVIE.width *= scale; MOVIE.height *= scale; await setup(MOVIE.width, MOVIE.height); return MOVIE; }, scale);
const drawAt = (t, type) => page.evaluate((t, n, type) => {
  draw((s) => creatureAt(t + (s - 0.5) * 0.5 / MOVIE.fps), n, t * 50 + 1);
  return document.getElementById("c").toDataURL(type, 0.9).split(",")[1];
}, t, samples, type);

if (at !== null) {
  await writeFile(join(here, "still.png"), Buffer.from(await drawAt(at, "image/png"), "base64"));
} else {
  await page.evaluate(async () => {
    const { Muxer, ArrayBufferTarget } = await import("/muxer.mjs");
    window.muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: "avc", width: MOVIE.width, height: MOVIE.height }, fastStart: "in-memory" });
    window.encoder = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { throw e; } });
    encoder.configure({ codec: "avc1.640028", width: MOVIE.width, height: MOVIE.height, bitrate: 7_000_000, framerate: MOVIE.fps, latencyMode: "quality" });
  });
  const total = Math.round(movie.seconds * movie.fps);
  for (let i = 0; i < total; i++) {
    const jpg = await drawAt(i / movie.fps, "image/jpeg");
    if (i === Math.round(0.6 * movie.fps)) await writeFile(join(site, "scare.jpg"), Buffer.from(jpg, "base64")); // the app's backup picture
    await page.evaluate((i) => {
      const f = new VideoFrame(document.getElementById("c"), { timestamp: i * 1e6 / MOVIE.fps, duration: 1e6 / MOVIE.fps });
      encoder.encode(f, { keyFrame: i % 15 === 0 }); f.close();
    }, i);
    console.log(`${i + 1} of ${total}`);
  }
  const mp4 = await page.evaluate(async () => {
    await encoder.flush(); muxer.finalize();
    const b = new Uint8Array(muxer.target.buffer); let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s);
  });
  await writeFile(join(site, "scare.mp4"), Buffer.from(mp4, "base64"));
}
await browser.close(); server.close();
