// Can a covered card number be read back? `npm run build && node research/read-back.mjs [numbers]`
//
// Random card numbers are drawn as an app would show them, covered, and then worked back: for every place, each digit is
// drawn, covered the same way and compared with the covered picture. The attacker is taken to know the font and its size
// (the rest of a screenshot shows both) and to find the place within 3 pixels each way, and never sees the number.
// What came out on 24 December 2026, and what it means: https://snapapp.im/blog/read-back-a-pixelated-card-number
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), count = Number(process.argv[2]) || 30;
const server = createServer((request, response) => {
  if (request.url === "/") { response.writeHead(200, { "content-type": "text/html" }); response.end("<!doctype html><meta charset=utf-8><body>"); return; }
  response.writeHead(200, { "content-type": "text/javascript" });
  response.end(readFileSync(join(root, "dist", request.url.split("/").pop())));
}).listen(0);

const covers = [
  { name: "mosaic, squares of 8 px", kind: "mosaic", size: 8 },
  { name: "mosaic, squares of 12 px", kind: "mosaic", size: 12 },
  { name: "mosaic, squares of 16 px", kind: "mosaic", size: 16 },
  { name: "mosaic, squares of 16 px, saved as JPEG", kind: "mosaic", size: 16, jpeg: true },
  { name: "blur, radius 6 px", kind: "blur", size: 6 },
  { name: "blur, radius 10 px", kind: "blur", size: 10 },
  { name: "blur, radius 10 px, saved as JPEG", kind: "blur", size: 10, jpeg: true },
  { name: "SnapApp Annotate, mosaic", kind: "annotate", style: "mosaic" },
  { name: "SnapApp Annotate, blur", kind: "annotate", style: "blur" },
];

const browser = await chromium.launch();
async function measure(cover) {
  const page = await browser.newPage();
  await page.goto(`http://localhost:${server.address().port}/`);
  const result = await page.evaluate(async ({ cover, count }) => {
    const W = 400, H = 60, FONT = "500 30px Arial, Helvetica, sans-serif", X = 14, Y = 41;
    const sheet = (w = W, h = H) => { const canvas = new OffscreenCanvas(w, h); return [canvas, canvas.getContext("2d", { willReadFrequently: true })]; };
    const [text, t] = sheet(), [small, s] = sheet(), [out, o] = sheet();
    const write = (words, dx, dy) => { t.fillStyle = "#fff"; t.fillRect(0, 0, W, H); t.fillStyle = "#1c2733"; t.font = FONT; t.fillText(words, X + dx, Y + dy); };
    // The two ordinary covers, as an editor in a web page makes them with a canvas.
    const pixels = (kind, size) => {
      if (kind === "mosaic") { const w = Math.ceil(W / size), h = Math.ceil(H / size); s.imageSmoothingEnabled = true; s.imageSmoothingQuality = "high"; s.clearRect(0, 0, W, H); s.drawImage(text, 0, 0, W, H, 0, 0, w, h); return s.getImageData(0, 0, w, h).data; }
      o.filter = `blur(${size}px)`; o.fillStyle = "#fff"; o.fillRect(0, 0, W, H); o.drawImage(text, 0, 0); o.filter = "none";
      return o.getImageData(0, 0, W, H).data;
    };
    const model = cover.kind === "blur" || cover.style === "blur" ? { kind: "blur", size: cover.size ?? 10 } : { kind: "mosaic", size: cover.size ?? 12 };
    const cell = model.kind === "mosaic" ? model.size : 1, cols = model.kind === "mosaic" ? Math.ceil(W / cell) : W, rows = model.kind === "mosaic" ? Math.ceil(H / cell) : H, step = model.kind === "mosaic" ? 1 : 3;
    const grid = (words) => words.replace(/(\d{4})(?=\d)/g, "$1 ");
    const digits = () => [...crypto.getRandomValues(new Uint32Array(16))].map((n) => n % 10).join("");

    // What the attacker holds: the covered picture, read as the squares or pixels of the same grid.
    async function covered(secret, dx, dy) {
      write(grid(secret), dx, dy);
      let picture;
      if (cover.kind === "annotate") {
        const { createAnnotator } = window.kit ??= await import("/index.js");
        const host = document.createElement("div"); host.style.cssText = "width:600px;height:300px"; document.body.append(host);
        const image = document.createElement("canvas"); image.width = W; image.height = H; image.getContext("2d").drawImage(text, 0, 0);
        const editor = createAnnotator(host), state = { version: 1, width: W, height: H, crop: null, shapes: [{ id: "r" + Math.random(), kind: "redact", style: cover.style, x: 0, y: 0, w: W, h: H, color: "#000", size: 4 }] };
        await editor.load(image, state); picture = await createImageBitmap(await editor.toBlob()); editor.destroy(); host.remove();
      } else {
        const canvas = new OffscreenCanvas(W, H), c = canvas.getContext("2d"), data = pixels(cover.kind, cover.size);
        if (cover.kind === "mosaic") { for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) { const i = (y * cols + x) * 4; c.fillStyle = `rgb(${data[i]} ${data[i + 1]} ${data[i + 2]})`; c.fillRect(x * cell, y * cell, cell, cell); } }
        else c.putImageData(new ImageData(new Uint8ClampedArray(data), W, H), 0, 0);
        picture = await createImageBitmap(await canvas.convertToBlob(cover.jpeg ? { type: "image/jpeg", quality: 0.85 } : { type: "image/png" }));
      }
      const [, c] = sheet(); c.drawImage(picture, 0, 0);
      const all = c.getImageData(0, 0, W, H).data;
      if (model.kind === "blur") return all;
      const seen = new Uint8ClampedArray(cols * rows * 4);
      for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) for (let k = 0; k < 3; k += 1) seen[(y * cols + x) * 4 + k] = all[(Math.min(H - 1, y * cell + (cell >> 1)) * W + Math.min(W - 1, x * cell + (cell >> 1))) * 4 + k];
      return seen;
    }
    const error = (seen, words, dx, dy, until) => {
      write(words, dx, dy);
      const mine = pixels(model.kind, model.size), last = Math.min(cols, Math.floor(until / cell));
      let sum = 0;
      for (let y = 0; y < rows; y += step) for (let x = 0; x < last; x += step) { const i = (y * cols + x) * 4, d = seen[i] - mine[i]; sum += d * d; }
      return sum;
    };
    // Left to right: the best few beginnings are kept, each is tried with ten next digits.
    function read(seen, dx, dy, places, keep) {
      let best = [{ digits: "", error: 0 }];
      for (let place = 0; place < places; place += 1) {
        const tried = [];
        for (const { digits: begun } of best) for (let d = 0; d < 10; d += 1) {
          const words = grid(begun + d); t.font = FONT;
          const end = place === 15 ? W : X + dx + t.measureText(words).width - (model.kind === "blur" ? model.size * 1.4 : 0);
          tried.push({ digits: begun + d, error: error(seen, words, dx, dy, end) });
        }
        best = tried.sort((a, b) => a.error - b.error).slice(0, keep);
      }
      return best[0];
    }
    // Then every two neighbours are tried together against the whole picture, until nothing fits better: a wide blur mixes
    // a digit with the next one, so the first pass cannot always tell.
    function settle(seen, dx, dy, begun) {
      let best = { digits: begun, error: error(seen, grid(begun), dx, dy, W) };
      for (let better = true; better;) {
        better = false;
        for (let place = 0; place < 15; place += 1) for (let pair = 0; pair < 100; pair += 1) {
          const tried = best.digits.slice(0, place) + String(pair).padStart(2, "0") + best.digits.slice(place + 2), e = error(seen, grid(tried), dx, dy, W);
          if (e < best.error) { best = { digits: tried, error: e }; better = true; }
        }
      }
      return best;
    }
    let whole = 0, right = 0;
    for (let n = 0; n < count; n += 1) {
      const secret = digits(), at = () => (crypto.getRandomValues(new Uint8Array(1))[0] % 7) - 3, dx = at(), dy = at(), seen = await covered(secret, dx, dy);
      const places = [];
      for (let x = -3; x <= 3; x += 1) for (let y = -3; y <= 3; y += 1) places.push({ x, y, error: read(seen, x, y, 3, 4).error });
      const found = places.sort((a, b) => a.error - b.error).slice(0, 4).map(({ x, y }) => settle(seen, x, y, read(seen, x, y, 16, 24).digits)).sort((a, b) => a.error - b.error)[0].digits;
      if (found === secret) whole += 1;
      right += [...found].filter((d, i) => d === secret[i]).length;
    }
    return { whole, right: Math.round((right / (count * 16)) * 100) };
  }, { cover, count });
  await page.close();
  return { cover: cover.name, "numbers read back whole": `${result.whole} of ${count}`, "digits right": `${result.right}%` };
}
const started = Date.now(), results = [], waiting = [...covers];
await Promise.all([1, 2, 3].map(async () => { for (let cover; (cover = waiting.shift());) results.push([covers.indexOf(cover), await measure(cover)]); }));
console.table(results.sort((a, b) => a[0] - b[0]).map(([, row]) => row));
console.log(`${Math.round((Date.now() - started) / 1000)} s. A guess gets 10% of the digits right.`);
await browser.close();
server.close();
