// node test/run.mjs <chromium|firefox|webkit> <folder of the built test app> : the package in a real Angular app, pressed through.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import zlib from "node:zlib"; import assert from "node:assert/strict";
import * as playwright from "playwright";
const [engine = "chromium", root = "test/dist"] = process.argv.slice(2);
/** A picture of one color, as a PNG. */
function png(w, h, rgb) {
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const part = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); let c = 0xffffffff; for (const b of body) c = table[(c ^ b) & 255] ^ (c >>> 8); out.writeUInt32BE((c ^ 0xffffffff) >>> 0, body.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.concat(Array(w).fill(Buffer.from(rgb)))]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part("IHDR", head), part("IDAT", zlib.deflateSync(Buffer.concat(Array(h).fill(row)))), part("IEND", Buffer.alloc(0))]);
}
const pictures = { "/photo.png": png(800, 600, [240, 240, 240]), "/other.png": png(640, 400, [200, 220, 240]) }, uploads = [];
const server = http.createServer((q, r) => {
  const p = q.url.split("?")[0];
  if (q.method === "POST") { const parts = []; q.on("data", (d) => parts.push(d)).on("end", () => { uploads.push([p, Buffer.concat(parts).length]); r.statusCode = p.endsWith("fails") ? 500 : 200; r.end("{}"); }); return; }
  if (p === "/favicon.ico") { r.statusCode = 204; return r.end(); }
  if (pictures[p]) { r.setHeader("content-type", "image/png"); return r.end(pictures[p]); }
  const f = path.join(root, p === "/" ? "index.html" : p); if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader("content-type", { ".js": "text/javascript", ".html": "text/html", ".css": "text/css" }[path.extname(f)] ?? "application/octet-stream"); r.end(fs.readFileSync(f));
}).listen(0, "127.0.0.1"); await new Promise((yes) => server.once("listening", yes));
const browser = await playwright[engine].launch({ ...(engine === "chromium" && process.env.CHROME ? { channel: "chrome" } : {}) });
const page = await browser.newPage({ viewport: { width: 1100, height: 1000 } }), errors = []; page.setDefaultTimeout(8000);
page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => { if (m.type() === "error" && !/status of 500/.test(m.text())) errors.push(m.text()); });
const test = async (name, run) => { try { await run(); console.log("  ok  ", name); } catch (e) { console.log("  FAIL", name, "\n", e.message ?? e, errors); process.exitCode = 1; } };
const says = (id, text) => page.waitForFunction(([i, t]) => document.getElementById(i)?.textContent === t, [id, text]);
const drag = async (within, from, to) => { const b = await within.locator("canvas").first().boundingBox(); const at = ([x, y]) => [b.x + b.width * x, b.y + b.height * y]; await page.mouse.move(...at(from)); await page.mouse.down(); await page.mouse.move(...at(to), { steps: 25 }); await page.mouse.up(); };
const dialog = page.getByRole("dialog"), here = page.locator("image-markup");
await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForSelector("#upload");

await test("the service opens a chosen file and answers with the finished picture", async () => {
  await page.setInputFiles("input[type=file]", { name: "photo.png", mimeType: "image/png", buffer: pictures["/photo.png"] });
  await dialog.waitFor(); await page.waitForTimeout(400); await drag(dialog, [0.35, 0.4], [0.6, 0.6]); await dialog.getByRole("button", { name: "Done" }).click();
  await says("said", "800x600 arrow"); await page.waitForFunction(() => document.querySelector("#result")?.naturalWidth === 800);
});
await test("Cancel answers with nothing", async () => {
  await page.setInputFiles("input[type=file]", []); await page.setInputFiles("input[type=file]", { name: "photo.png", mimeType: "image/png", buffer: pictures["/photo.png"] });
  await dialog.waitFor(); await dialog.getByRole("button", { name: "Cancel" }).click(); await says("said", "nothing");
});
await test("a failed upload keeps the editor open, and the second one closes it", async () => {
  await page.click("#upload"); await dialog.waitFor(); await page.waitForTimeout(400); await drag(dialog, [0.35, 0.4], [0.6, 0.6]);
  await dialog.getByRole("button", { name: "Done" }).click(); await page.waitForFunction(() => performance.getEntriesByType("resource").some((e) => e.name.endsWith("/upload-fails"))); await page.waitForTimeout(300);
  assert.equal(await dialog.count(), 1); assert.notEqual(await page.textContent("#said"), "uploaded");
  await dialog.getByRole("button", { name: "Done" }).click(); await says("said", "uploaded"); assert.deepEqual(uploads.map((u) => u[0]), ["/upload-fails", "/upload"]); assert.ok(uploads[1][1] > 1000);
});
await test("the component opens its picture and sends what is drawn, undone and saved", async () => {
  await page.click("#page"); await here.locator("canvas").first().waitFor(); await page.waitForTimeout(400);
  await drag(here, [0.35, 0.4], [0.6, 0.6]); await says("drawn", "1"); await page.click("#undo"); await says("drawn", "0");
  await drag(here, [0.35, 0.4], [0.6, 0.6]); await says("drawn", "1"); await here.getByRole("button", { name: "Done" }).click(); await says("said", "saved 800x600 1");
});
await test("drawing does not make Angular check the page for every movement", async () => {
  const before = await page.evaluate(() => window.checks); await drag(here, [0.3, 0.7], [0.7, 0.75]); await says("drawn", "2"); const made = (await page.evaluate(() => window.checks)) - before;
  assert.ok(made <= 6, `${made} checks for one arrow of 25 movements`); console.log("       ", made, "checks for an arrow of 25 movements");
});
await test("other options keep the drawings, and the same options again change nothing", async () => {
  await page.click("#tools"); await says("note", "tools"); await page.waitForTimeout(500); assert.equal(await here.getByRole("button", { name: /^text/i }).count(), 0);
  const canvas = await here.locator("canvas").first().elementHandle(); await page.click("#same"); await says("note", "same"); await page.waitForTimeout(200); assert.ok(await canvas.evaluate((c) => c.isConnected));
  await here.getByRole("button", { name: "Done" }).click(); await says("said", "saved 800x600 2");
});
await test("another picture replaces the first, with nothing drawn on it", async () => {
  await page.click("#other"); await says("note", "other"); await page.waitForTimeout(600); await here.getByRole("button", { name: "Done" }).click(); await says("said", "saved 640x400 0");
});
await test("Cancel in the page, and the editor leaves with the page", async () => {
  await here.getByRole("button", { name: "Cancel" }).click(); await says("said", "cancelled"); await page.click("#page"); await page.waitForFunction(() => !document.querySelector("image-markup")); assert.deepEqual(errors, []);
});
await test("a license takes the mark away in both, a forged one in neither", async () => {
  const forged = `SA1.${Buffer.from(JSON.stringify({ id: "x", plan: "studio", at: "2026-12-24" })).toString("base64url")}.${Buffer.alloc(64, 7).toString("base64url")}`;
  for (const [key, marks] of [[forged, 1], ...(process.env.LICENSE_KEY ? [[process.env.LICENSE_KEY, 0]] : [])]) {
    await page.goto(`http://127.0.0.1:${server.address().port}/?key=${key}`); await page.click("#page"); await here.locator("canvas").first().waitFor(); await page.waitForTimeout(400);
    assert.equal(await here.locator("a.mark").count(), marks); await page.click("#page");
    await page.setInputFiles("input[type=file]", { name: "photo.png", mimeType: "image/png", buffer: pictures["/photo.png"] }); await dialog.waitFor(); await page.waitForTimeout(400);
    assert.equal(await dialog.locator("a.mark").count(), marks);
  }
});
await browser.close(); server.close(); if (!process.exitCode) console.log("all passed");
