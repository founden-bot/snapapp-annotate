// node test/run.mjs <chromium|firefox|webkit> <wasm|server> : the packed package in a real Blazor app, pressed through.
// Build first: npm run build, dotnet pack src -o out, dotnet publish test/Wasm -o out/wasm, dotnet publish test/Server -o out/server
import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import zlib from "node:zlib"; import assert from "node:assert/strict"; import { spawn } from "node:child_process";
import * as playwright from "playwright";
const [engine = "chromium", kind = "wasm", port = "5190"] = process.argv.slice(2);
/** A picture as a PNG: one color, or noise that does not get smaller. */
function png(w, h, rgb) {
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const part = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); let c = 0xffffffff; for (const b of body) c = table[(c ^ b) & 255] ^ (c >>> 8); out.writeUInt32BE((c ^ 0xffffffff) >>> 0, body.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  const line = () => Buffer.concat([Buffer.from([0]), rgb ? Buffer.concat(Array(w).fill(Buffer.from(rgb))) : crypto.getRandomValues(Buffer.alloc(w * 3))]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part("IHDR", head), part("IDAT", zlib.deflateSync(Buffer.concat(Array.from({ length: h }, line)))), part("IEND", Buffer.alloc(0))]);
}
const pictures = { photo: png(800, 600, [240, 240, 240]), other: png(640, 400, [200, 220, 240]), large: png(1400, 1000) };
const file = (name) => ({ name: `${name}.png`, mimeType: "image/png", buffer: pictures[name] });
const folder = fs.mkdtempSync(path.join(os.tmpdir(), "press-")); for (const name in pictures) fs.writeFileSync(path.join(folder, `${name}.png`), pictures[name]);
const said = []; let app;
if (kind === "server") {
  app = spawn(process.env.DOTNET ?? "dotnet", ["Server.dll"], { cwd: "out/server", env: { ...process.env, PICTURES: folder, Logging__LogLevel__Default: "Warning", ASPNETCORE_URLS: `http://127.0.0.1:${port}` } });
  for (const from of [app.stdout, app.stderr]) from.on("data", (d) => said.push(String(d)));
  for (let i = 0; i < 100; i++) { if (await fetch(`http://127.0.0.1:${port}/photo.png`).then((r) => r.ok, () => false)) break; await new Promise((y) => setTimeout(y, 200)); }
} else {
  const types = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".png": "image/png" };
  app = http.createServer((q, r) => {
    const p = decodeURIComponent(q.url.split("?")[0]), f = [path.join("out/wasm/wwwroot", p === "/" ? "index.html" : p), path.join(folder, p)].find((x) => fs.existsSync(x));
    if (!f) { r.statusCode = 404; return r.end(); }
    r.setHeader("content-type", types[path.extname(f)] ?? "application/octet-stream"); r.end(fs.readFileSync(f));
  }).listen(+port, "127.0.0.1"); await new Promise((yes) => app.once("listening", yes));
}
const browser = await playwright[engine].launch({ ...(engine === "chromium" ? { args: ["--mute-audio", "--auto-accept-this-tab-capture"], ...(process.env.CHROME ? { channel: "chrome" } : {}) } : {}) });
const page = await browser.newPage({ viewport: { width: 1100, height: 1000 } }), errors = []; page.setDefaultTimeout(8000);
let sent = 0;
page.on("websocket", socket => socket.on("framesent", ({ payload }) => { sent += Buffer.byteLength(payload); }));
page.on("request", req => { if (req.method() === "POST") sent += req.postDataBuffer()?.length ?? 0; });
page.on("pageerror", (e) => errors.push(String(e))); // Chrome complains about the "unload" that Blazor's own script used until .NET 10.
page.on("console", (m) => { if (m.type() === "error" && !/unload is not allowed/.test(m.text())) errors.push(m.text()); });
const test = async (name, run) => { try { await run(); console.log("  ok  ", name); } catch (e) { console.log("  FAIL", name, "\n", String(e.message ?? e).slice(0, 400), errors.map((x) => x.slice(0, 300)), said.slice(-6).join("").slice(0, 900)); process.exitCode = 1; } };
const says = (id, text) => page.waitForFunction(([i, t]) => document.getElementById(i)?.textContent === t, [id, text]).catch(async () => assert.equal(await page.textContent(`#${id}`), text));
const drag = async (within, from, to) => { const b = await within.locator("canvas").first().boundingBox(); const at = ([x, y]) => [b.x + b.width * x, b.y + b.height * y]; await page.mouse.move(...at(from)); await page.mouse.down(); await page.mouse.move(...at(to), { steps: 12 }); await page.mouse.up(); };
const dialog = page.getByRole("dialog"), here = page.locator("#here"), opened = async () => { await dialog.waitFor(); await page.waitForTimeout(400); }, done = (within) => within.getByRole("button", { name: "Done" }).click();
/** Chrome and Safari write a missing file in the console, Firefox does not: nothing else may be there. */
const only = (part) => assert.deepEqual(errors.splice(0).filter((e) => !e.includes(part)), []);
const start = async (query = "") => { errors.splice(0); await page.goto(`http://127.0.0.1:${port}/${query}`, { timeout: 60000 }); await page.waitForSelector("#upload", { timeout: 60000 }); await page.waitForTimeout(kind === "server" ? 1200 : 300); };
await start();

const input = page.locator("#attachment");
const transfer = (how, count = 1) => input.evaluate(async (button, [how, count]) => {
  const canvas = document.createElement("canvas");
  canvas.width = 600; canvas.height = 400;
  const c = canvas.getContext("2d");
  c.fillStyle = "#fff"; c.fillRect(0, 0, 600, 400);
  c.fillStyle = "#f00"; c.fillRect(200, 150, 200, 100);
  const blob = await new Promise(resolve => canvas.toBlob(resolve));
  const data = new DataTransfer();
  for (let i = 0; i < count; ++i) data.items.add(new File([blob], i + ".png", { type: blob.type }));
  button.focus();
  const init = { bubbles: true, cancelable: true };
  if (how === "drop") {
    button.dispatchEvent(new DragEvent("dragover", { ...init, dataTransfer: data }));
    return button.dispatchEvent(new DragEvent("drop", { ...init, dataTransfer: data }));
  }
  const paste = new ClipboardEvent("paste", { ...init, clipboardData: data });
  if (!paste.clipboardData?.files.length) Object.defineProperty(paste, "clipboardData", { value: data });
  return button.dispatchEvent(paste);
}, [how, count]);

await test("choosing a 4 MB image then cancelling transmits no file or form", async () => {
  await page.waitForSelector("#attachment:enabled");
  await page.fill("#message", "Describe the error");
  const before = sent;
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), input.click()]);
  await chooser.setFiles(file("large")); await opened();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await says("attached", "cancelled"); await says("count", "0");
  if (kind === "server" && engine === "chromium") console.log("  before Done (cancelled), outgoing bytes:", sent - before);
  assert.ok(sent - before < 32000, "only small events should reach the server");
  assert.equal(await page.inputValue("#message"), "Describe the error");
  await says("submitted", "False");
});
await test("pasted screenshot reaches C# only on Done, with the original pixels gone", async () => {
  assert.equal(await transfer("paste"), false); await opened();
  const box = await dialog.getByRole("application").boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x - 115, y - 70);
  await page.mouse.down(); await page.mouse.move(x + 115, y + 70, { steps: 8 }); await page.mouse.up();
  await says("count", "0");
  await done(dialog); await says("count", "1"); await says("said", "600x400 1 image/png small");
  const red = await page.locator("#result").evaluate(async image => {
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const c = canvas.getContext("2d"); c.drawImage(image, 0, 0);
    const pixels = c.getImageData(0, 0, 600, 400).data;
    let red = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 220 && pixels[i + 1] < 30 && pixels[i + 2] < 30) red++;
    return red;
  });
  assert.equal(red, 0);
});
await test("drop honours new options, rejects a batch and does not submit its form", async () => {
  await transfer("drop", 2);
  await page.getByText("Choose one picture at a time.").waitFor();
  await page.click("#resize"); await page.waitForSelector("#resize:disabled");
  assert.equal(await transfer("drop"), false); await opened(); await done(dialog);
  await says("count", "2"); await says("said", "250x167 0 image/png small"); await says("submitted", "False");
  assert.equal(await page.getByText("Choose one picture at a time.").count(), 0);
});
await test("a disabled, reset or removed input never attaches a stale edit", async () => {
  await page.click("#disable"); await page.waitForSelector("#attachment:disabled");
  await transfer("paste"); assert.equal(await dialog.count(), 0);
  await page.click("#disable"); await page.waitForSelector("#attachment:enabled");
  await transfer("paste"); await opened(); await page.evaluate(() => document.getElementById("disable").click());
  await dialog.waitFor({ state: "detached" });
  await page.click("#disable"); await page.waitForSelector("#attachment:enabled");
  await transfer("paste"); await opened(); await page.evaluate(() => document.getElementById("ticket").reset());
  await dialog.waitFor({ state: "detached" });
  await transfer("drop"); await opened(); await page.evaluate(() => document.getElementById("toggle").click());
  await dialog.waitFor({ state: "detached" });
  await page.waitForSelector("#attachment", { state: "detached" }); await page.click("#toggle"); await page.waitForSelector("#attachment:enabled");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), input.click()]);
  await chooser.setFiles(file("photo")); await opened(); await done(dialog); await says("count", "3");
  await says("said", "250x188 0 image/png small");
  assert.deepEqual(errors, []);
});
await start();

await test("the service opens a chosen file and answers with the finished picture", async () => {
  await page.setInputFiles("input[type=file]", file("photo")); await opened(); await drag(dialog, [0.35, 0.4], [0.6, 0.6]); await done(dialog);
  await says("said", "800x600 1 image/png small"); await page.waitForFunction(() => document.querySelector("#result")?.naturalWidth === 800);
});
await test("a picture of 4 MB goes both ways", async () => {
  const before = sent;
  await page.setInputFiles("input[type=file]", file("large")); await opened();
  if (kind === "server" && engine === "chromium") console.log("  InputFile baseline before Done, outgoing bytes:", sent - before);
  if (kind === "server" && engine === "chromium") assert.ok(sent - before > 2_000_000, "the monitor must detect an original read by InputFile");
  await drag(dialog, [0.35, 0.4], [0.6, 0.6]); await done(dialog); await says("said", "1400x1000 1 image/png large");
});
await test("PickAsync lets the user choose, and writes the file that was asked for", async () => {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.click("#pick")]); await chooser.setFiles(file("photo")); await opened(); await done(dialog); await says("said", "400x300 0 image/jpeg small");
});
if (process.env.CHROME) await test("CaptureScreenAsync opens a picture of the tab", async () => { await page.click("#screen"); await opened(); await done(dialog); await page.waitForFunction(() => /^\d+x\d+ 0 image\/png/.test(document.getElementById("said").textContent)); });
await test("Cancel answers with nothing", async () => {
  await page.setInputFiles("input[type=file]", file("other")); await opened(); await dialog.getByRole("button", { name: "Cancel" }).click(); await says("said", "nothing");
});
await test("a failed upload keeps the editor open, and the second one closes it", async () => {
  await page.click("#upload"); await opened(); await drag(dialog, [0.35, 0.4], [0.6, 0.6]); await done(dialog); await says("note", "try 1"); await page.waitForTimeout(400);
  assert.equal(await dialog.count(), 1); assert.notEqual(await page.textContent("#said"), "uploaded"); await done(dialog); await says("said", "uploaded"); await says("note", "try 2"); assert.equal(await dialog.count(), 0);
});
await test("a picture that is not there: the user is told, and C# gets an ImageEditorException", async () => {
  await page.click("#broken"); await opened(); await dialog.getByText(/cannot be opened/).waitFor(); await dialog.getByRole("button", { name: "Cancel" }).click(); await page.waitForFunction(() => /^could not open: The picture could not be loaded/.test(document.getElementById("said").textContent)); only("404"); assert.equal(await dialog.count(), 0);
});
await start();
await test("the component opens its picture and sends what is drawn, undone and saved", async () => {
  await page.click("#page"); await here.locator("canvas").first().waitFor(); await page.waitForTimeout(500);
  await drag(here, [0.35, 0.4], [0.6, 0.6]); await says("drawn", "1"); await page.click("#undo"); await says("drawn", "0"); await page.click("#redo"); await says("drawn", "1");
  await done(here); await says("said", "saved 800x600 1");
});
await test("a button of your own saves too, and other options keep the drawings", async () => {
  await drag(here, [0.3, 0.7], [0.7, 0.75]); await says("drawn", "2"); await page.click("#save"); await says("said", "saved 800x600 2");
  await page.click("#tools"); await says("note", "tools"); await page.waitForTimeout(500); assert.equal(await here.getByRole("button", { name: /^text/i }).count(), 0); assert.equal(await here.getByRole("button", { name: /^box/i }).count(), 1);
  await drag(here, [0.1, 0.2], [0.2, 0.3]); await says("drawn", "3"); await done(here); await says("said", "saved 800x600 3");
});
await test("another picture replaces the first, with nothing drawn on it", async () => {
  await page.click("#other"); await says("note", "other"); await page.waitForTimeout(600); await done(here); await says("said", "saved 640x400 0");
});
await test("Cancel in the page, and the editor leaves with the page", async () => {
  await here.getByRole("button", { name: "Cancel" }).click(); await says("said", "cancelled"); await page.click("#page"); await page.waitForFunction(() => !document.querySelector("#here")); await page.waitForTimeout(200); assert.deepEqual(errors, []);
});
await test("a license takes the mark away in both, a forged one in neither", async () => {
  const forged = `SA1.${Buffer.from(JSON.stringify({ id: "x", plan: "studio", at: "2026-12-24" })).toString("base64url")}.${Buffer.alloc(64, 7).toString("base64url")}`;
  for (const [key, marks] of [[forged, 1], ...(process.env.LICENSE_KEY ? [[process.env.LICENSE_KEY, 0]] : [])]) {
    await start(`?key=${key}`); await page.waitForSelector("#attachment:enabled");
    await transfer("paste"); await opened(); assert.equal(await dialog.locator("a.mark").count(), marks);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await page.click("#page"); await here.locator("canvas").first().waitFor(); await page.waitForTimeout(500); assert.equal(await here.locator("a.mark").count(), marks); await page.click("#page");
    await page.setInputFiles("input[type=file]", file("photo")); await opened(); assert.equal(await dialog.locator("a.mark").count(), marks);
  }
});
await browser.close(); if (kind === "server") app.kill(); else app.close(); fs.rmSync(folder, { recursive: true }); if (!process.exitCode) console.log(`all passed: ${kind}, ${engine}`);
