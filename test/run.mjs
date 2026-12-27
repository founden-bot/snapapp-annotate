// Runs the editor in the three browser engines: `npm test`, or `npm test -- webkit`. SHOTS=folder keeps pictures of it.
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { build } from "esbuild";
import * as playwright from "playwright";

const here = join(dirname(fileURLToPath(import.meta.url)), ".."), shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

// Node opens both modules without a browser, as a server that renders the page first does.
for (const file of ["index.js", "element.js", "vue.js"]) await import(join(here, "dist", file));

const bundled = async (file, name, loader) => (await build({ stdin: { contents: readFileSync(join(here, "test", file), "utf8"), resolveDir: here, loader }, bundle: true, format: "esm", write: false, jsx: "automatic", define: { "process.env.NODE_ENV": '"development"', __VUE_OPTIONS_API__: "true", __VUE_PROD_DEVTOOLS__: "false", __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: "false" }, alias: { [`snapapp-annotate/${name}`]: join(here, `dist/${name}.js`) } })).outputFiles[0].text;
const components = { "/react.js": await bundled("react.jsx", "react", "jsx"), "/vue.js": await bundled("vue.js", "vue", "js") };
const kinds = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css" };
// The strictest policy a page can have: no inline style, no inline script, no eval, no HTML from text, nothing from elsewhere.
const policy = "default-src 'none'; script-src 'self'; style-src 'self'; img-src blob: data:; connect-src 'none'; require-trusted-types-for 'script'";
const server = createServer((request, response) => {
  const path = new URL(request.url, "http://x").pathname, file = join(here, path === "/" ? "test/page.html" : path);
  if (components[path]) { response.writeHead(200, { "content-type": "text/javascript" }); response.end(components[path]); return; }
  if (path.includes("..") || !existsSync(file)) { response.writeHead(404); response.end(); return; }
  response.writeHead(200, { "content-type": kinds[extname(file)] ?? "application/octet-stream", ...(path === "/" ? { "content-security-policy": policy } : {}) });
  response.end(readFileSync(file));
}).listen(0);
const address = `http://localhost:${server.address().port}/`;

const wanted = process.argv.slice(2), engines = ["chromium", "firefox", "webkit"].filter((name) => !wanted.length || wanted.includes(name));
let failed = 0;

async function engineRun(name) {
  const browser = await playwright[name].launch(), lines = [];
  const test = async (title, work, context = {}) => {
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 }, ...context }), wrong = [], asked = [];
    // WebKit takes its pictures with a stylesheet of its own, which the page's policy refuses: said only with SHOTS.
    page.on("pageerror", (error) => wrong.push(String(error)));
    page.on("console", (message) => { if (message.type() === "error" && !(shots && /apply a stylesheet/.test(message.text())) && !/favicon/.test(message.text() + message.location().url)) wrong.push(message.text()); });
    page.on("request", (request) => { if (!/^(blob|data):/.test(request.url())) asked.push(request.url()); });
    const started = Date.now();
    try {
      await page.goto(address);
      await page.waitForFunction(() => window.ready);
      asked.length = 0;
      await work(page, { shot: (label) => shots && page.screenshot({ path: join(shots, `${name}-${label}.png`) }), asked });
      assert.deepEqual(wrong, [], "the page reported an error");
      lines.push(`  ok   ${title} (${Date.now() - started} ms)`);
    } catch (error) { failed += 1; lines.push(`  FAIL ${title}\n       ${String(error.message ?? error).split("\n").slice(0, 8).join("\n       ")} (line ${/run\.mjs:(\d+)(?!.*run\.mjs:\1)/.exec(String(error.stack).split("\n").filter((l) => l.includes("run.mjs")).at(-2) ?? "")?.[1] ?? "?"})${wrong.length ? `\n       page: ${wrong.slice(0, 3).join(" | ")}` : ""}`); }
    await page.close();
  };
  const open = (page, options = {}, secret) => page.evaluate(async ([options, secret]) => { window.editor?.destroy(); window.saved = null; window.editor = new kit.Annotator(document.querySelector("#box"), { ...options, onSave: (result) => { window.saved = result; } }); await editor.load(picture(secret)); }, [options, secret]);
  const tool = (page, name) => page.locator(`#box button[aria-label="${name}"]`).click();
  /** A place in the picture as a place on the screen. */
  const at = (page, x, y) => page.evaluate(([x, y]) => { const { scale, x: ox, y: oy } = editor.view, box = editor.stage.getBoundingClientRect(); return [box.left + ox + x * scale, box.top + oy + y * scale]; }, [x, y]);
  const draw = async (page, ...points) => {
    const places = []; for (const [x, y] of points) places.push(await at(page, x, y));
    await page.mouse.move(...places[0]); await page.mouse.down();
    for (const place of places.slice(1)) await page.mouse.move(...place, { steps: 4 });
    await page.mouse.up();
  };
  const state = (page) => page.evaluate(() => editor.getState());
  const pixels = (page, x, y, w, h, options) => page.evaluate(async ([x, y, w, h, options]) => (await read(await editor.toBlob(options))).area(x, y, w, h), [x, y, w, h, options]);
  const tests = [
    ["every tool draws", async (page, { shot }) => {
      await open(page);
      await tool(page, "Arrow"); await draw(page, [900, 480], [860, 322]);
      await tool(page, "Box"); await draw(page, [610, 210], [1090, 320]);
      await tool(page, "Ellipse"); await draw(page, [80, 545], [340, 635]);
      await tool(page, "Line"); await draw(page, [100, 195], [360, 195]);
      await tool(page, "Pen"); await draw(page, [900, 60], [950, 40], [1000, 60], [1050, 40]);
      await tool(page, "Highlight"); await draw(page, [100, 402], [420, 402]);
      await tool(page, "Step number"); await draw(page, [80, 240], [80, 240]); await draw(page, [80, 360], [80, 360]);
      await tool(page, "Redact"); await draw(page, [92, 262], [390, 304]);
      await tool(page, "Text"); const place = await at(page, 700, 520); await page.mouse.click(...place); await page.keyboard.type("Please check\nthis card");
      await shot("typing");
      await page.keyboard.press("Escape");
      await shot("tools");
      const now = await state(page);
      assert.deepEqual(now.shapes.map((shape) => shape.kind), ["arrow", "box", "ellipse", "line", "pen", "highlight", "step", "step", "redact", "text"]);
      assert.equal(now.shapes.at(-1).text, "Please check\nthis card");
      const red = (rgba) => { let n = 0; for (let i = 0; i < rgba.length; i += 4) if (rgba[i] > 200 && rgba[i + 1] < 90 && rgba[i + 2] < 90) n += 1; return n; };
      assert.ok(red(await pixels(page, 600, 200, 500, 20)) > 500, "the box is in the finished picture");
      assert.ok(red(await pixels(page, 700, 505, 260, 70)) > 200, "the words are in the finished picture");
    }],
    ["a redaction holds nothing of what it covers", async (page, { shot }) => {
      // The same numbers from the random source, two different secrets: the covered area comes out the same, pixel for pixel.
      await page.evaluate(() => { let n = 7; const real = crypto.getRandomValues.bind(crypto); window.real = real; Object.defineProperty(crypto, "getRandomValues", { value: (array) => { for (let i = 0; i < array.length; i += 1) array[i] = (n = (n * 73 + 41) % 65521) & 255; return array; }, configurable: true }); window.again = () => { n = 7; }; });
      for (const style of ["Solid", "Mosaic", "Blur"]) {
        const covered = [];
        for (const secret of ["4242 4242 4242 4242", "4000 0566 5566 5556"]) {
          await open(page, {}, secret); await page.evaluate(() => again());
          await tool(page, "Redact"); await tool(page, style); await draw(page, [92, 262], [430, 304]);
          covered.push(await pixels(page, 93, 263, 336, 40));
          assert.notDeepEqual(await pixels(page, 93, 263, 336, 40), await page.evaluate(async () => { const c = picture(); return [...c.getContext("2d").getImageData(93, 263, 336, 40).data]; }));
        }
        assert.deepEqual(covered[0], covered[1], `${style}: the two secrets look different`);
        await shot(`redact-${style.toLowerCase()}`);
        // Every pixel under it is opaque, up to its edge.
        assert.ok(covered[0].every((v, i) => i % 4 !== 3 || v === 255), `${style} is see-through`);
      }
      // With the real random source the same place never looks the same twice.
      const looks = [];
      await page.evaluate(() => Object.defineProperty(crypto, "getRandomValues", { value: real, configurable: true }));
      for (let i = 0; i < 2; i += 1) { await open(page, { redactStyle: "mosaic", tool: "redact" }); await draw(page, [92, 262], [430, 304]); looks.push(await pixels(page, 93, 263, 336, 40)); }
      assert.notDeepEqual(looks[0], looks[1]);
    }],
    ["a line of text dragged along is covered whole, not struck through", async (page, { shot }) => {
      const covered = [];
      await page.evaluate(() => { let n = 7; Object.defineProperty(crypto, "getRandomValues", { value: (array) => { for (let i = 0; i < array.length; i += 1) array[i] = (n = (n * 73 + 41) % 65521) & 255; return array; }, configurable: true }); window.again = () => { n = 7; }; });
      for (const secret of ["4242 4242 4242 4242", "4000 0566 5566 5556"]) {
        await open(page, { redactStyle: "mosaic", tool: "redact" }, secret); await page.evaluate(() => again());
        // The number stands from 272 to 292: one drag along its middle, a pixel off level.
        await draw(page, [90, 282], [440, 283]);
        covered.push(await pixels(page, 98, 271, 330, 22));
      }
      assert.deepEqual(covered[0], covered[1], "part of the number still shows");
      await shot("redact-along");
      // A press that slips by a pixel is still a press: it covers nothing.
      await open(page, { tool: "redact" }); await draw(page, [600, 400], [601, 401]);
      assert.equal(await page.evaluate(() => editor.getState().shapes.length), 0);
    }],
    ["a redaction at a crooked place leaves no half-covered pixel", async (page) => {
      await open(page);
      const edges = await page.evaluate(async () => {
        editor.setState({ version: 1, width: 1200, height: 760, crop: null, shapes: [{ id: "r", kind: "redact", style: "solid", color: "#000000", size: 4, x: 100.4, y: 262.7, w: 200.3, h: 30.1 }] });
        const p = await read(await editor.toBlob()); return [p.area(100, 262, 1, 1), p.area(300, 292, 1, 1)];
      });
      assert.deepEqual(edges, [[0, 0, 0, 255], [0, 0, 0, 255]]);
    }],
    ["undo, redo, delete, duplicate and the numbers of steps", async (page) => {
      await open(page);
      await page.keyboard.press("Tab");
      await tool(page, "Step number");
      for (const y of [150, 250, 350]) await draw(page, [80, y], [80, y]);
      const kinds = async () => (await state(page)).shapes.length;
      assert.equal(await kinds(), 3);
      await page.locator("#box button[aria-label='Undo']").click(); assert.equal(await kinds(), 2);
      await page.locator("#box button[aria-label='Redo']").click(); assert.equal(await kinds(), 3);
      const command = await page.evaluate(() => (/Mac/.test(navigator.platform) ? "Meta" : "Control"));
      await page.evaluate(() => editor.focus());
      await page.keyboard.press(`${command}+z`); assert.equal(await kinds(), 2);
      await page.keyboard.press(`${command}+Shift+z`); assert.equal(await kinds(), 3);
      await tool(page, "Select"); await draw(page, [80, 150], [80, 150]);
      await page.keyboard.press("Delete"); assert.equal(await kinds(), 2);
      await draw(page, [80, 250], [80, 250]); await page.keyboard.press(`${command}+d`); assert.equal(await kinds(), 3);
      await page.evaluate(() => editor.clear()); assert.equal(await kinds(), 0);
      await page.keyboard.press(`${command}+z`); assert.equal(await kinds(), 3);
    }],
    ["the frame around the picture is for the keys, not for a hand", async (page) => {
      const frame = () => page.evaluate(() => getComputedStyle(editor.stage).outlineStyle);
      await open(page);
      await draw(page, [80, 150], [160, 200]);
      assert.equal(await page.evaluate(() => editor.stage.getRootNode().activeElement === editor.stage), true);
      assert.equal(await frame(), "none");
      await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab");
      await page.evaluate(() => editor.focus());
      assert.equal(await frame(), "solid");
      await draw(page, [80, 250], [160, 300]);
      assert.equal(await frame(), "none");
    }],
    ["a drawing ends where the finger left, also when the last movements never came", async (page) => {
      await open(page);
      await tool(page, "Arrow");
      const [from, middle, to] = [await at(page, 80, 100), await at(page, 110, 120), await at(page, 260, 240)];
      await page.evaluate((places) => ["pointerdown", "pointermove", "pointerup"].forEach((type, i) => editor.stage.dispatchEvent(new PointerEvent(type, { pointerId: 5, pointerType: "touch", button: type === "pointermove" ? -1 : 0, buttons: i < 2 ? 1 : 0, clientX: places[i][0], clientY: places[i][1], bubbles: true, cancelable: true }))), [from, middle, to]);
      const [arrow] = (await state(page)).shapes;
      assert.deepEqual([arrow.x1, arrow.y1, arrow.x2, arrow.y2].map(Math.round), [80, 100, 260, 240]);
    }],
    ["a phone's keyboard leaves the picture its size and the words in sight", async (page) => {
      for (const zoomed of [false, true]) {
        await page.evaluate(() => { document.querySelector("#box").style.height = "640px"; });
        await open(page, { tools: ["text", "arrow", "select"] });
        if (zoomed) await page.evaluate(() => editor.zoom(1.5));
        await tool(page, "Text");
        const view = () => page.evaluate(() => ({ ...editor.view }));
        const before = await view(), [x, y] = await page.evaluate(() => { const box = editor.stage.getBoundingClientRect(); return [box.left + box.width / 2, box.bottom - 60]; });
        await page.mouse.click(x, y);
        await page.evaluate(() => { document.querySelector("#box").style.height = "330px"; });
        await page.waitForFunction(() => editor.stage.clientHeight < 300);
        await page.keyboard.type("Leak here");
        const look = () => page.evaluate(() => { const stage = editor.stage.getBoundingClientRect(), typing = editor.typing.getBoundingClientRect(); return { scale: editor.view.scale, above: typing.top - stage.top, under: stage.bottom - typing.bottom, scrolled: editor.stage.scrollTop }; });
        // The browser scrolls the line into sight by itself, until it tells the editor of the smaller stage: a busy machine does that late.
        let seen = await look();
        for (let i = 0; i < 60 && !(seen.under > 0 && seen.scrolled === 0); i++) { await page.waitForTimeout(50); seen = await look(); }
        assert.equal(seen.scale, before.scale);
        assert.ok(seen.above > 0 && seen.under > 0 && seen.scrolled === 0, JSON.stringify(seen));
        await page.keyboard.press("Escape");
        await page.evaluate(() => { document.querySelector("#box").style.height = "640px"; });
        await page.waitForFunction(() => editor.stage.clientHeight > 400);
        // The browser says so in its own next frame, which a busy machine draws late.
        await page.waitForFunction((was) => JSON.stringify({ ...editor.view }) === was, JSON.stringify(before), { timeout: 3000 }).catch(() => {});
        assert.deepEqual(await view(), before);
        assert.equal((await state(page)).shapes[0].text, "Leak here");
      }
    }],
    ["shapes move and change size by hand", async (page) => {
      await open(page);
      await tool(page, "Box"); await draw(page, [200, 200], [400, 300]);
      await draw(page, [400, 300], [500, 400]);
      let [box] = (await state(page)).shapes;
      assert.ok(Math.abs(box.w - 300) < 3 && Math.abs(box.h - 200) < 3, `its corner was dragged: ${box.w} x ${box.h}`);
      await draw(page, [200, 260], [250, 260]);
      [box] = (await state(page)).shapes;
      assert.ok(Math.abs(box.x - 200) < 3 && Math.abs(box.w - 300) < 3 || Math.abs(box.x - 250) < 3, "its edge or body was dragged");
      assert.equal((await state(page)).shapes.length, 1);
      await page.locator('#box button[aria-label="Color 5"]').click();
      await page.locator('#box button[aria-label="Size 4"]').click();
      await page.locator('#box button[aria-label="Filled"]').click();
      [box] = (await state(page)).shapes;
      assert.equal(box.color, "#0075de"); assert.equal(box.filled, true);
      await page.keyboard.down("Shift"); await tool(page, "Arrow"); await draw(page, [600, 600], [900, 580]); await page.keyboard.up("Shift");
      const arrow = (await state(page)).shapes[1];
      assert.ok(Math.abs(arrow.y2 - arrow.y1) < 0.01, "Shift keeps an arrow straight");
    }],
    ["crop, and the size of the finished picture", async (page, { shot }) => {
      await open(page);
      await tool(page, "Crop"); await draw(page, [60, 110], [660, 410]); await shot("crop"); await page.keyboard.press("Enter");
      const { crop } = await state(page);
      assert.ok(Math.abs(crop.w - 600) < 4 && Math.abs(crop.h - 300) < 4);
      const sizes = await page.evaluate(async () => { const all = []; for (const o of [{}, { maxWidth: 300 }, { type: "image/jpeg", quality: 0.8 }]) { const { width, height, blob } = await editor.result(o); const p = await read(blob); all.push([width === p.width && height === p.height, width, blob.type]); } return all; });
      assert.ok(sizes.every(([same]) => same)); assert.equal(sizes[1][1], 300); assert.equal(sizes[2][2], "image/jpeg");
      await page.evaluate(() => editor.undo()); assert.equal((await state(page)).crop, null);
    }],
    ["crop to a shape", async (page, { shot }) => {
      const near = (r, x, y, w, h) => assert.ok(r && Math.abs(r.x - x) < 5 && Math.abs(r.y - y) < 5 && Math.abs(r.w - w) < 5 && Math.abs(r.h - h) < 5, JSON.stringify(r)), crop = async () => (await state(page)).crop;
      await open(page); await tool(page, "Crop");
      await tool(page, "Crop 1:1"); near(await crop(), 220, 0, 760, 760);
      await tool(page, "Crop 16:9"); near(await crop(), 0, 42.5, 1200, 675); await shot("shape");
      // The next shape starts from what was there before the first, so crops do not shrink.
      await tool(page, "Crop 1:1"); near(await crop(), 220, 0, 760, 760);
      await draw(page, [980, 760], [620, 400]); let r = await crop(); near(r, 220, 0, 400, 400);
      await draw(page, [r.x + 200, r.y + 200], [1290, 790]); near(await crop(), 800, 360, 400, 400);
      // A new crop, drawn up and to the left, stops at the picture's edge in its shape.
      await draw(page, [300, 300], [-100, -20]); near(await crop(), 0, 0, 300, 300);
      await tool(page, "Crop 1:1"); near(await crop(), 0, 0, 300, 300);
      await draw(page, [300, 300], [500, 400]); near(await crop(), 0, 0, 500, 400);
      await page.evaluate(() => { while (editor.changed) editor.undo(); }); assert.equal(await crop(), null);
      assert.equal(await page.evaluate(() => editor.shadow.querySelectorAll(".ratio[aria-pressed=true]").length), 0);
      // Held to one shape: every result has it, whatever is done.
      await open(page, { cropRatio: "1:1", output: { maxWidth: 200 } }); near(await crop(), 220, 0, 760, 760);
      assert.equal(await page.evaluate(() => editor.changed), false);
      const size = () => page.evaluate(async () => { const { width, height } = await editor.result(); return `${width}x${height}`; });
      assert.equal(await size(), "200x200");
      await tool(page, "Crop"); assert.equal(await page.evaluate(() => editor.shadow.querySelectorAll(".ratio").length), 0);
      await tool(page, "Rotate"); assert.equal(await size(), "200x200");
      await draw(page, [760, 980], [400, 700]); near(await crop(), 0, 220, 480, 480); assert.equal(await size(), "200x200");
      await page.evaluate(() => editor.clear()); assert.equal(await size(), "200x200"); near(await crop(), 220, 0, 760, 760);
      await page.evaluate(async () => { const kept = editor.getState(); await editor.load(picture(), kept); }); near(await crop(), 220, 0, 760, 760);
      await open(page, { cropRatios: ["3:4"] }); await tool(page, "Crop"); await tool(page, "Crop 3:4"); near(await crop(), 315, 0, 570, 760);
    }],
    ["rotate and flip, with what is drawn", async (page, { shot }) => {
      await open(page);
      await tool(page, "Redact"); await draw(page, [92, 262], [392, 302]);
      await tool(page, "Arrow"); await draw(page, [300, 500], [600, 400]);
      await tool(page, "Step number"); await draw(page, [80, 160], [80, 160]);
      await tool(page, "Text"); const place = await at(page, 700, 520); await page.mouse.click(...place); await page.keyboard.type("Here"); await page.keyboard.press("Escape");
      const before = await state(page);
      await tool(page, "Crop"); await draw(page, [40, 100], [1000, 700]);
      await tool(page, "Rotate"); await shot("rotated");
      const now = await state(page), [cover, arrow, step, text] = now.shapes;
      assert.deepEqual([now.turned, now.flipped, now.width, now.height], [1, undefined, 760, 1200]);
      assert.ok(Math.abs(now.crop.x - 60) < 3 && Math.abs(now.crop.y - 40) < 3 && Math.abs(now.crop.w - 600) < 4 && Math.abs(now.crop.h - 960) < 4, JSON.stringify(now.crop));
      assert.ok(Math.abs(cover.x - (760 - 302)) < 3 && Math.abs(cover.y - 92) < 3 && Math.abs(cover.w - 40) < 3 && Math.abs(cover.h - 300) < 3, JSON.stringify(cover));
      assert.ok(Math.abs(arrow.x2 - 360) < 3 && Math.abs(arrow.y2 - 600) < 3 && Math.abs(step.x - 600) < 3 && Math.abs(step.y - 80) < 3 && text.text === "Here");
      const size = await page.evaluate(async () => { const { width, height, blob } = await editor.result(), p = await read(blob); return [width, height, p.width, p.height]; });
      assert.ok(Math.abs(size[0] - 600) < 4 && Math.abs(size[1] - 960) < 4 && size[0] === size[2] && size[1] === size[3], size.join());
      // The covered number stays covered, wherever it went.
      const dark = await pixels(page, Math.round(cover.x - now.crop.x) + 2, Math.round(cover.y - now.crop.y) + 2, 34, 290);
      assert.ok(dark.every((v, i) => i % 4 === 3 || v < 60), "part of the cover is missing");
      // The same picture and drawings from the original and the kept state, pixel for pixel.
      const same = await page.evaluate(async () => {
        const all = async () => { const p = await read(await editor.toBlob()); return p.area(0, 0, p.width, p.height).join(); };
        const first = await all(), kept = JSON.parse(JSON.stringify(editor.getState()));
        await editor.load(picture(), kept); return [first === (await all()), JSON.stringify(kept) === JSON.stringify(editor.getState())];
      });
      assert.deepEqual(same, [true, true]);
      await page.evaluate(() => editor.clear()); assert.equal((await state(page)).turned, undefined);
      await page.evaluate(() => editor.undo()); assert.equal((await state(page)).turned, 1);
      // Each way round comes back to the picture as it was: four turns, two mirrors, and both mixed.
      const back = await page.evaluate(async (before) => {
        const all = async () => { const p = await read(await editor.toBlob()); return [p.width, ...p.area(0, 0, p.width, p.height)].join(); };
        await editor.load(picture(), before); const first = await all(), out = [];
        for (const way of ["rrrr", "ff", "rfrf", "frfr", "rrfrrf"]) { for (const step of way) editor[step === "r" ? "rotate" : "flip"](); out.push([way, first === (await all()), editor.getState().turned ?? 0, Boolean(editor.getState().flipped)]); }
        editor.flip(); const mirrored = editor.getState(); while (editor.past.length) editor.undo();
        return { out, mirrored: [mirrored.flipped, mirrored.shapes[1].x2], undone: first === (await all()) };
      }, before);
      assert.deepEqual(back.out, ["rrrr", "ff", "rfrf", "frfr", "rrfrrf"].map((way) => [way, true, 0, false]));
      assert.ok(back.mirrored[0] === true && Math.abs(back.mirrored[1] - 600) < 3 && back.undone, JSON.stringify([back.mirrored, back.undone]));
      // A picture turned after a mirror, against the browser's own drawing of the same.
      assert.ok(await page.evaluate(async () => {
        await editor.load(picture(), null); editor.flip(); editor.rotate();
        const p = await read(await editor.toBlob()), c = document.createElement("canvas"), x = c.getContext("2d"); c.width = 760; c.height = 1200;
        x.setTransform(0, 1, -1, 0, 760, 0); x.transform(-1, 0, 0, 1, 1200, 0); x.drawImage(picture(), 0, 0);
        return p.area(0, 0, 760, 1200).join() === [...x.getImageData(0, 0, 760, 1200).data].join();
      }), "a mirror, then a turn");
    }],
    ["Done and the drawings kept for later, also on a picture of another size", async (page) => {
      await open(page, { output: { type: "image/jpeg" } });
      await tool(page, "Arrow"); await draw(page, [300, 300], [600, 500]);
      await page.locator("#box button.done").click(); await page.waitForFunction(() => window.saved);
      const back = await page.evaluate(async () => { const { state, blob, width } = window.saved; await editor.load(picture("x", 600, 380), state); const s = editor.getState(); return { type: blob.type, width, text: JSON.stringify(state), x2: s.shapes[0].x2, y2: s.shapes[0].y2 }; });
      assert.equal(back.type, "image/jpeg"); assert.equal(back.width, 1200);
      assert.ok(Math.abs(back.x2 - 300) < 3 && Math.abs(back.y2 - 250) < 3);
      assert.ok(!back.text.includes("data:"), "the drawings hold no picture");
    }],
    ["the editor over the page: Done, Cancel, Escape, and the page as it was", async (page, { shot }) => {
      await page.locator("#open").focus();
      const start = () => page.evaluate(() => { window.answer = undefined; kit.annotate(picture()).then((result) => { window.answer = result ? [result.width, result.state.shapes.length] : null; }); });
      await start(); await page.waitForTimeout(150); await shot("dialog");
      await page.keyboard.press("Escape"); await page.waitForFunction(() => window.answer !== undefined); assert.equal(await page.evaluate(() => window.answer), null);
      assert.equal(await page.evaluate(() => document.activeElement.id), "open");
      await page.evaluate(() => { window.heard = []; document.addEventListener("keydown", (event) => heard.push(event.key)); }); await start(); await page.waitForTimeout(150);
      await page.keyboard.press("Escape"); await page.waitForFunction(() => window.answer !== undefined); await page.keyboard.press("x");
      assert.deepEqual(await page.evaluate(() => heard), ["x"], "a window behind the editor heard its Escape");
      await start(); await page.waitForTimeout(150);
      await page.mouse.move(400, 300); await page.mouse.down(); await page.mouse.move(600, 420, { steps: 4 }); await page.mouse.up();
      await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await page.waitForTimeout(100);
      assert.equal(await page.evaluate(() => window.answer), undefined, "Escape threw away a drawing");
      await page.getByRole("button", { name: "Done" }).click(); await page.waitForFunction(() => window.answer !== undefined);
      assert.deepEqual(await page.evaluate(() => window.answer), [1200, 1]);
      await start(); await page.waitForTimeout(100); await page.getByRole("button", { name: "Cancel" }).click(); await page.waitForFunction(() => window.answer !== undefined);
      assert.equal(await page.evaluate(() => window.answer), null);
      assert.equal(await page.evaluate(() => document.documentElement.style.overflow + document.querySelectorAll("dialog").length), "0");
    }],
    ["it waits for an upload, and keeps everything when one fails", async (page, { shot }) => {
      await page.evaluate(() => {
        window.tries = 0; window.answer = undefined; window.said = [];
        kit.annotate(picture(), { language: "nl", onError: (error) => said.push(error.message), onSave: () => new Promise((done, fail) => setTimeout(() => (window.tries += 1) === 1 ? fail(new Error("no network")) : done(), 200)) }).then((result) => { window.answer = result?.state.shapes.length ?? null; });
      });
      await page.waitForTimeout(150); await page.mouse.move(400, 300); await page.mouse.down(); await page.mouse.move(600, 420, { steps: 4 }); await page.mouse.up();
      const done = page.getByRole("button", { name: "Gereed" }), note = page.getByRole("alert");
      await done.click(); assert.ok(await done.isDisabled(), "Done can be pressed twice");
      await note.getByText("niet opgeslagen").waitFor(); await shot("not-saved"); assert.ok(await done.isEnabled());
      assert.deepEqual(await page.evaluate(() => [window.answer, said]), [undefined, ["no network"]]);
      await done.click(); await page.waitForFunction(() => window.answer !== undefined); assert.deepEqual(await page.evaluate(() => [answer, tries, document.querySelectorAll("dialog").length]), [1, 2, 0]);
    }],
    ["without a mouse", async (page) => {
      await open(page);
      await page.evaluate(() => editor.focus());
      await page.keyboard.press("r"); await page.keyboard.press("Enter");
      const [before] = (await state(page)).shapes;
      await page.keyboard.press("ArrowRight"); await page.keyboard.press("Shift+ArrowDown"); await page.keyboard.press("Alt+ArrowRight");
      const [after] = (await state(page)).shapes;
      assert.equal(after.x, before.x + 1); assert.equal(after.y, before.y + 10); assert.equal(after.w, before.w + 1);
      await page.keyboard.press("Escape"); await page.keyboard.press("t"); await page.keyboard.press("Enter"); await page.keyboard.type("Hello r t"); await page.keyboard.press("Escape");
      assert.equal((await state(page)).shapes[1].text, "Hello r t");
      await page.keyboard.press("Escape"); await page.keyboard.press("]"); assert.equal(await page.evaluate(() => editor.say.textContent), "Box 1/2");
    }],
    ["two fingers zoom, one draws", async (page) => {
      await open(page);
      const seen = await page.evaluate(async () => {
        const { stage } = editor, box = stage.getBoundingClientRect(), before = editor.view.scale;
        const finger = (type, id, x, y) => stage.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: "touch", button: type === "pointermove" ? -1 : 0, buttons: 1, clientX: box.left + x, clientY: box.top + y, bubbles: true, cancelable: true }));
        finger("pointerdown", 11, 300, 200); finger("pointermove", 11, 320, 210); finger("pointerdown", 12, 500, 300);
        finger("pointermove", 11, 200, 150); finger("pointermove", 12, 600, 350); finger("pointerup", 11, 200, 150); finger("pointerup", 12, 600, 350);
        const zoomed = editor.view.scale / before, left = editor.getState().shapes.length;
        finger("pointerdown", 13, 300, 200); finger("pointermove", 13, 420, 260); finger("pointerup", 13, 420, 260);
        return { zoomed, left, after: editor.getState().shapes.length };
      });
      assert.ok(seen.zoomed > 1.5, `zoomed ${seen.zoomed}`); assert.equal(seen.left, 0); assert.equal(seen.after, 1);
    }],
    ["the element for any framework", async (page, { asked }) => {
      const heard = await page.evaluate(async () => {
        const element = document.createElement("snapapp-annotate"), names = [];
        for (const name of ["save", "change", "cancel"]) element.addEventListener(name, (event) => names.push([name, event.detail?.width ?? null]));
        element.setAttribute("src", picture().toDataURL()); element.setAttribute("tools", "arrow, redact, crop"); element.setAttribute("language", "de");
        element.style.height = "500px"; document.querySelector("#box").append(element);
        await new Promise((resolve) => setTimeout(resolve, 300));
        const labels = [...element.shadowRoot.querySelectorAll(".tools button")].map((node) => node.getAttribute("aria-label"));
        element.editor.setState({ version: 1, width: 1200, height: 760, crop: null, shapes: [{ id: "a", kind: "arrow", color: "red", size: 5, x1: 10, y1: 10, x2: 200, y2: 200 }] });
        element.shadowRoot.querySelector("button.done").click(); await new Promise((resolve) => setTimeout(resolve, 200));
        element.setAttribute("language", "fr"); await new Promise((resolve) => setTimeout(resolve, 200));
        return { names, labels, kept: element.editor.getState().shapes.length, done: element.shadowRoot.querySelector("button.done").textContent };
      });
      assert.deepEqual(heard.labels, ["Pfeil", "Schwärzen", "Zuschneiden"]); assert.deepEqual(heard.names, [["change", 1200], ["save", 1200]]); assert.equal(heard.kept, 1); assert.equal(heard.done, "Terminé");
      assert.deepEqual(asked, [], "the editor asked the network for something");
    }],
    ["the React component", async (page) => {
      await page.evaluate(() => import("/react.js"));
      await page.waitForFunction(() => window.reactReady);
      const seen = await page.evaluate(async () => {
        const wait = () => new Promise((resolve) => setTimeout(resolve, 250));
        window.show({ language: "en" }); await wait();
        window.held.current.setState({ version: 1, width: 1200, height: 760, crop: null, shapes: [{ id: "a", kind: "step", color: "red", size: 20, x: 100, y: 100 }] });
        window.show({ language: "es" }); await wait();
        const kept = window.held.current.getState().shapes.length, word = document.querySelector("#react > div").shadowRoot.querySelector("button.done").textContent;
        document.querySelector("#react > div").shadowRoot.querySelector("button.done").click(); await wait();
        window.show(null); await wait();
        return { kept, word, saved: window.reactSaved, held: window.held.current };
      });
      assert.deepEqual(seen, { kept: 1, word: "Listo", saved: 1200, held: null });
    }],
    ["the Vue component", async (page) => {
      await page.evaluate(() => import("/vue.js"));
      await page.waitForFunction(() => window.vueReady);
      const seen = await page.evaluate(async () => {
        const wait = () => new Promise((resolve) => setTimeout(resolve, 250));
        const shown = window.vueShown, root = () => document.querySelector("#vue > div").shadowRoot;
        shown.options = { language: "en", state: { version: 1, width: 1200, height: 760, crop: null, shapes: [{ id: "a", kind: "step", color: "red", size: 20, x: 100, y: 100 }] } }; shown.on = true; await wait();
        const opened = window.vueHeld.value.editor.getState().shapes.length;
        window.vueHeld.value.editor.setState({ version: 1, width: 1200, height: 760, crop: null, shapes: ["a", "b"].map((id, i) => ({ id, kind: "step", color: "red", size: 20, x: 100 + i * 90, y: 100 })) });
        shown.options = { ...shown.options, language: "es" }; await wait();
        const kept = window.vueHeld.value.editor.getState().shapes.length, word = root().querySelector("button.done").textContent;
        root().querySelector("button.done").click(); await wait();
        shown.on = false; await wait();
        return { opened, kept, word, saved: window.vueSaved, held: window.vueHeld.value };
      });
      assert.deepEqual(seen, { opened: 1, kept: 2, word: "Listo", saved: 1200, held: null });
    }],
    ["the mark and the license", async (page) => {
      await open(page); assert.equal(await page.locator("#box a.mark").count(), 1);
      const forged = `SA1.${Buffer.from(JSON.stringify({ id: "x", plan: "studio", at: "2026-12-24" })).toString("base64url")}.${Buffer.alloc(64, 7).toString("base64url")}`;
      const warned = page.waitForEvent("console", (message) => message.type() === "warning" && /not valid/.test(message.text()));
      await open(page, { licenseKey: forged }); await warned; assert.equal(await page.locator("#box a.mark").count(), 1);
      if (process.env.LICENSE_KEY) { await open(page, { licenseKey: process.env.LICENSE_KEY }); await page.waitForTimeout(200); assert.equal(await page.locator("#box a.mark").count(), 0); }
    }],
    ["every language fits, wide and narrow", async (page, { shot }) => {
      const wrong = [];
      for (const [width, height] of [[1280, 720], [820, 700], [390, 760], [320, 560]]) {
        await page.setViewportSize({ width, height });
        for (const language of await page.evaluate(() => kit.languages)) {
          await open(page, { language, tool: "redact" });
          const seen = await page.evaluate(() => { const { root } = editor, all = [...root.querySelectorAll("button")]; return { nameless: all.filter((node) => !(node.getAttribute("aria-label") || node.textContent).trim() || /undefined/.test(node.getAttribute("aria-label") || "")).length, wide: root.scrollWidth - root.clientWidth, apart: [".left", ".right", ".tools"].map((name) => root.querySelector(name)).filter((node) => node.scrollWidth > node.clientWidth + 1 && !(root.classList.contains("narrow") && node.classList.contains("tools"))).length, dir: root.dir }; });
          if (seen.nameless || seen.wide > 0 || seen.apart || (seen.dir === "rtl") !== ["ar", "he"].includes(language)) wrong.push([width, language, seen]);
          if (["en", "ar", "de"].includes(language) && (width === 1280 || width === 390)) await shot(`${language}-${width}`);
        }
      }
      assert.deepEqual(wrong, []);
    }],
    ["dark, and colours of the page's own", async (page, { shot }) => {
      await page.setViewportSize({ width: 1280, height: 720 });
      await open(page, { theme: "dark", tool: "arrow" }); await draw(page, [900, 480], [860, 322]); await shot("dark");
      assert.ok(await page.evaluate(() => editor.root.classList.contains("dark")));
    }],
    ["a file that is no picture, and one from elsewhere", async (page) => {
      const words = await page.evaluate(async () => { const said = []; const e = new kit.Annotator(document.querySelector("#box"), { onError: (error) => said.push(error.message) }); await e.load(new Blob(["no picture"], { type: "image/png" })).catch(() => {}); const note = e.root.querySelector(".note"), shown = note.hidden ? "" : note.textContent; await e.load(picture()); const threw = await kit.annotate(new Blob(["x"]), { cancelButton: false }).then(() => "no", (error) => error.message); return [said, threw, shown, note.hidden]; });
      assert.match(words[0][0], /not a picture/); assert.match(words[1], /not a picture/); assert.deepEqual(words.slice(2), ["This picture cannot be opened.", true]);
      // Over the page it says so until the user closes it, then the promise rejects.
      await page.evaluate(() => { window.answer = undefined; kit.annotate(new Blob(["x"])).then(() => { window.answer = "no"; }, (error) => { window.answer = error.message; }); });
      await page.getByRole("dialog").getByRole("alert").getByText("cannot be opened").waitFor(); assert.equal(await page.evaluate(() => window.answer), undefined);
      await page.keyboard.press("Escape"); await page.waitForFunction(() => window.answer); assert.match(await page.evaluate(() => answer), /not a picture/); assert.equal(await page.evaluate(() => document.querySelectorAll("dialog").length), 0);
    }],
  ];
  // A few at a time: every test has a page of its own.
  const queue = [...tests];
  await Promise.all(Array.from({ length: 3 }, async () => { for (let next = queue.shift(); next; next = queue.shift()) await test(...next); }));
  await browser.close();
  console.log(`${name}\n${lines.join("\n")}`);
}

await Promise.all(engines.map((name) => engineRun(name).catch((error) => { failed += 1; console.log(`${name} did not run: ${error.message.split("\n")[0]}`); })));
server.close();
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
