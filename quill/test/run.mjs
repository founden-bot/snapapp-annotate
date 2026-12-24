// Runs the module inside Quill 2 and Quill 1.3 in the three browser engines: `npm test`, or `npm test -- webkit`. SHOTS=folder keeps pictures.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as engines from "playwright";

const here = join(dirname(fileURLToPath(import.meta.url)), ".."), file = (name) => readFileSync(join(here, name));
const got = { photo: null, uploads: [], refuse: false };
const page = (quill) => `<!doctype html><html lang="en"><link rel="stylesheet" href="/${quill}/quill.snow.css"><style>body{margin:20px}#e{height:420px}</style><div id="e"></div><button id="mine">Mine</button><script src="/${quill}/quill.js"></script><script src="/resize.js"></script><script src="/module.js"></script>`;
const server = createServer(async (request, response) => {
  const path = request.url.split("?")[0], send = (type, body, status = 200) => { response.writeHead(status, { "content-type": type }); response.end(body); };
  const body = async () => { const parts = []; for await (const part of request) parts.push(part); return Buffer.concat(parts); };
  if (/^\/quill1?\/quill\.(js|snow\.css)$/.test(path)) return send(path.endsWith("js") ? "text/javascript" : "text/css", file(`node_modules${path.replace("/quill/", "/quill/dist/").replace("/quill1/", "/quill1/dist/")}`));
  if (path === "/module.js") return send("text/javascript", file("dist/quill-image-editor.min.js"));
  if (path === "/resize.js") return send("text/javascript", file("node_modules/quill-resize-module/dist/resize.js"));
  if (path === "/photo.jpg" || path.startsWith("/files/")) return got.photo ? send("image/jpeg", got.photo) : send("text/plain", "", 404);
  if (path === "/keep") { got.photo = await body(); return send("text/plain", "ok"); }
  if (path === "/upload") { got.uploads.push([request.headers["x-name"], request.headers["content-type"], (await body()).length > 100]); return got.refuse ? send("text/plain", "no", 500) : send("text/plain", `/files/new-${got.uploads.length}.jpg`); }
  if (path === "/two" || path === "/one") return send("text/html", page(path === "/two" ? "quill" : "quill1"));
  send("text/plain", "", 404);
}).listen(0);
const address = `http://localhost:${server.address().port}`;

/** A text with a line on each side of a picture of 600 by 400, a third of it yellow. */
const start = (tab, { options = {}, own = "", attributes = { width: "300", height: "200", alt: "Two colors" }, src = "/photo.jpg", modules = {}, readOnly = false } = {}) => tab.evaluate(async ({ options, own, attributes, src, modules, readOnly }) => {
  const c = document.createElement("canvas"); c.width = 600; c.height = 400; const x = c.getContext("2d"); x.fillStyle = "#2563eb"; x.fillRect(0, 0, 600, 400); x.fillStyle = "#facc15"; x.fillRect(0, 0, 200, 400);
  await fetch("/keep", { method: "POST", body: await new Promise((done) => c.toBlob(done, "image/jpeg", 0.95)) });
  document.querySelector(".ql-toolbar")?.remove(); document.querySelector("#e").remove(); const box = document.createElement("div"); box.id = "e"; document.body.prepend(box);
  window.said = [];
  if (own === "upload") options.upload = async (file) => { const answer = await fetch("/upload", { method: "POST", body: file, headers: { "x-name": file.name } }); if (!answer.ok) throw new Error("refused"); return answer.text(); };
  options.onError = (error) => said.push(error.message);
  if (modules.resize && !window.resizing) { window.resizing = true; Quill.register("modules/resize", window.QuillResize.default ?? window.QuillResize); }
  window.quill = new Quill("#e", { theme: "snow", readOnly, modules: { toolbar: ["bold"], imageEditor: options, ...modules } });
  quill.setContents([{ insert: "Before\n" }, { insert: { image: src }, attributes }, { insert: "\nAfter\n" }], "silent"); quill.history.clear();
  window.picture = () => quill.getContents().ops.filter((op) => op.insert?.image).map((op) => ({ src: op.insert.image, ...op.attributes }))[0];
  await new Promise((done) => setTimeout(done, 150));
}, { options, own, attributes, src, modules, readOnly });
const dialog = (tab) => tab.getByRole("dialog");
const press = (tab, name) => dialog(tab).getByRole("button", { name, exact: true }).first().click();
const ready = async (tab) => { await dialog(tab).waitFor(); await tab.waitForTimeout(250); };
const closed = (tab) => tab.waitForFunction(() => !document.querySelector("dialog"));
const settled = async (tab) => { await closed(tab); await tab.waitForTimeout(80); };
const pencil = (tab) => tab.getByRole("button", { name: "Edit image" });
const drag = async (tab, from, to) => { const box = await dialog(tab).locator("canvas").first().boundingBox(); await tab.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1]); await tab.mouse.down(); await tab.mouse.move(box.x + box.width * to[0], box.y + box.height * to[1], { steps: 6 }); await tab.mouse.up(); };

const tests = {
  "a double-click opens it, a crop goes in the text, and one undo takes it back": async (tab) => {
    await start(tab);
    await tab.locator("#e img").dblclick(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await settled(tab);
    const now = await tab.evaluate(() => picture());
    assert.match(now.src, /^data:image\/jpeg/); assert.equal(now.width, "300"); assert.equal(now.height, "300"); assert.equal(now.alt, "Two colors");
    assert.equal(await tab.evaluate(() => quill.getText()), "Before\n\nAfter\n");
    assert.deepEqual(await tab.evaluate(() => quill.getSelection()), { index: 8, length: 0 });
    assert.equal(await tab.evaluate(() => quill.getModule("imageEditor").edit()), true, "the one just made"); await ready(tab); await press(tab, "Cancel"); await settled(tab);
    await tab.evaluate(() => quill.history.undo()); assert.equal((await tab.evaluate(() => picture())).src, "/photo.jpg"); assert.equal((await tab.evaluate(() => picture())).height, "200");
    await tab.evaluate(() => quill.history.redo()); assert.match((await tab.evaluate(() => picture())).src, /^data:/);
  },
  "the pencil shows on the picture under the pointer and opens it": async (tab) => {
    await start(tab);
    assert.equal(await pencil(tab).isVisible(), false);
    await tab.locator("#e img").hover(); assert.equal(await pencil(tab).isVisible(), true);
    const at = await pencil(tab).boundingBox(), on = await tab.locator("#e img").boundingBox();
    assert.ok(at.x > on.x && at.x + at.width < on.x + on.width && at.y > on.y && at.y + at.height < on.y + on.height, "inside the picture");
    await pencil(tab).click(); await ready(tab); await press(tab, "Cancel"); await settled(tab);
    assert.equal((await tab.evaluate(() => picture())).src, "/photo.jpg");
    await tab.getByText("After").hover(); assert.equal(await pencil(tab).isVisible(), false);
  },
  "an upload that fails keeps the editor open, the next one works": async (tab) => {
    got.uploads = []; got.refuse = true; await start(tab, { own: "upload", src: "/photo.jpg?v=1" });
    await tab.locator("#e img").dblclick(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done");
    await dialog(tab).getByRole("alert").filter({ hasText: "not saved" }).waitFor(); assert.deepEqual(await tab.evaluate(() => said), ["refused"]);
    got.refuse = false; await press(tab, "Done"); await settled(tab);
    assert.equal((await tab.evaluate(() => picture())).src, "/files/new-2.jpg"); assert.deepEqual(got.uploads[1], ["photo.jpg", "image/jpeg", true]);
  },
  "opened again it starts from the original, but not after a redaction": async (tab) => {
    await start(tab);
    await tab.locator("#e img").dblclick(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await settled(tab);
    await tab.locator("#e img").dblclick(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Crop 1:1");
    for (let i = 0; i < 12; i += 1) await dialog(tab).getByRole("application").press("Alt+Shift+ArrowRight");
    await press(tab, "Done"); await settled(tab);
    const wide = await tab.evaluate(async () => { const image = new Image(); image.src = picture().src; await image.decode(); return [image.naturalWidth, image.naturalHeight]; });
    assert.ok(wide[0] > 410 && wide[1] === 400, `wider than the first crop: ${wide}`);
    await tab.locator("#e img").dblclick(); await ready(tab); await press(tab, "Redact"); await drag(tab, [0.4, 0.4], [0.6, 0.6]); await press(tab, "Done"); await settled(tab);
    await tab.locator("#e img").dblclick(); await ready(tab);
    assert.equal(await dialog(tab).getByRole("button", { name: "Undo", exact: true }).isDisabled(), true); await press(tab, "Crop 1:1"); await press(tab, "Done"); await settled(tab);
    const tall = await tab.evaluate(async () => { const image = new Image(); image.src = picture().src; await image.decode(); return image.naturalHeight; }); assert.equal(tall, 400);
  },
  "edit() opens the selected picture, and nothing in a text that cannot be changed": async (tab) => {
    await start(tab);
    assert.equal(await tab.evaluate(() => { quill.setSelection(0, 0); return quill.getModule("imageEditor").edit(); }), false);
    assert.equal(await tab.evaluate(() => { quill.setSelection(7, 1); return quill.getModule("imageEditor").edit(); }), true); await ready(tab);
    assert.equal(await tab.evaluate(() => quill.getModule("imageEditor").edit()), false, "one at a time"); await press(tab, "Cancel"); await settled(tab);
    await start(tab, { readOnly: true }); await tab.locator("#e img").hover(); assert.equal(await pencil(tab).isVisible(), false);
    await tab.locator("#e img").dblclick(); await tab.waitForTimeout(200); assert.equal(await dialog(tab).count(), 0);
  },
  "the text changes while the picture is open": async (tab) => {
    await start(tab); await tab.locator("#e img").dblclick(); await ready(tab); await press(tab, "Crop 1:1");
    await tab.evaluate(() => quill.insertText(0, "More words. ", "api")); await press(tab, "Done"); await settled(tab);
    assert.equal(await tab.evaluate(() => quill.getText()), "More words. Before\n\nAfter\n"); assert.equal((await tab.evaluate(() => picture())).height, "300");
    await start(tab); await tab.locator("#e img").dblclick(); await ready(tab); await press(tab, "Crop 1:1");
    await tab.evaluate(() => quill.setContents(quill.getContents())); await press(tab, "Done"); await settled(tab);
    assert.equal((await tab.evaluate(() => picture())).height, "300", "a text that the page set anew");
    await start(tab); await tab.locator("#e img").dblclick(); await ready(tab); await press(tab, "Crop 1:1");
    await tab.evaluate(() => quill.deleteText(7, 1)); await press(tab, "Done"); await settled(tab);
    assert.equal(await tab.evaluate(() => picture()), undefined); assert.match((await tab.evaluate(() => said))[0], /removed or replaced/);
  },
  "beside a module that resizes": async (tab) => {
    await start(tab, { modules: { resize: {} }, attributes: { width: "300" } });
    await tab.locator("#e img").click(); await tab.waitForTimeout(200);
    if (process.env.SHOTS) await tab.screenshot({ path: join(process.env.SHOTS, `resize-${tab.quill}.png`) });
    assert.equal(await pencil(tab).isVisible(), true); await pencil(tab).click(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await settled(tab);
    const now = await tab.evaluate(() => picture()); assert.match(now.src, /^data:/); assert.equal(now.width, "300");
  },
  "a picture that will not open says so": async (tab) => {
    await start(tab, { src: "/files-not-there.jpg", attributes: { width: "120", height: "80" } }); await tab.evaluate(() => { said.length = 0; });
    await tab.evaluate(() => { quill.getModule("imageEditor").edit(document.querySelector("#e img")); });
    await dialog(tab).getByRole("alert").filter({ hasText: "cannot be opened" }).waitFor(); await press(tab, "Cancel"); await settled(tab);
    assert.equal((await tab.evaluate(() => said)).length, 1); assert.equal((await tab.evaluate(() => picture())).src, "/files-not-there.jpg");
  },
};

let failed = 0;
for (const engine of process.argv[2] ? [process.argv[2]] : ["chromium", "webkit", "firefox"]) {
  const browser = await engines[engine].launch();
  for (const version of ["two", "one"]) {
    const tab = await browser.newPage({ viewport: { width: 1000, height: 700 } }), wrong = [];
    tab.quill = version; tab.setDefaultTimeout(8000); tab.on("pageerror", (error) => wrong.push(String(error))); await tab.goto(`${address}/${version}`);
    console.log(engine, await tab.evaluate(() => `Quill ${Quill.version}`));
    for (const [name, test] of Object.entries(tests)) {
      try { await test(tab); assert.deepEqual(wrong, []); console.log("  ok  ", name); } catch (error) { failed++; wrong.length = 0; console.log("  FAIL", name, "\n      ", String(error.stack).split("\n").slice(0, 8).join("\n       ")); await tab.goto(`${address}/${version}`); }
    }
    await tab.close();
  }
  await browser.close();
}
server.close(); console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
