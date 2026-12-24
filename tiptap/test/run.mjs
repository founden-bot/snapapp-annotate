// Runs the extension inside Tiptap in the three browser engines: `npm test`, or `npm test -- webkit`. SHOTS=folder keeps pictures.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import * as engines from "playwright";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const kit = await build({ stdin: { contents: `
  import { Editor } from "@tiptap/core"; import StarterKit from "@tiptap/starter-kit"; import { Image } from "@tiptap/extension-image"; import * as resize from "tiptap-extension-resize-image"; import { ImageEditor } from "./dist/index.js";
  Object.assign(window, { Editor, StarterKit, TiptapImage: Image, ImageEditor, ImageResize: resize.ImageResize ?? resize.default });`, resolveDir: here }, bundle: true, write: false, format: "iife", logLevel: "error" });
const got = { photo: null, uploads: [], refuse: false };
const server = createServer(async (request, response) => {
  const path = request.url.split("?")[0], send = (type, body, status = 200) => { response.writeHead(status, { "content-type": type }); response.end(body); };
  const body = async () => { const parts = []; for await (const part of request) parts.push(part); return Buffer.concat(parts); };
  if (path === "/kit.js") return send("text/javascript", kit.outputFiles[0].text);
  if (path === "/photo.jpg" || path.startsWith("/files/")) return got.photo ? send("image/jpeg", got.photo) : send("text/plain", "", 404);
  if (path === "/keep") { got.photo = await body(); return send("text/plain", "ok"); }
  if (path === "/upload") { got.uploads.push([request.headers["x-name"], request.headers["content-type"], (await body()).length > 100]); return got.refuse ? send("text/plain", "no", 500) : send("text/plain", `/files/new-${got.uploads.length}.jpg`); }
  send(path === "/" ? "text/html" : "text/plain", path === "/" ? `<!doctype html><html lang="en"><style>body{margin:20px;font:16px sans-serif}img{max-width:100%}.ProseMirror-selectednode{outline:2px solid #0075de}</style><div id="e"></div><script src="/kit.js"></script>` : "", path === "/" ? 200 : 404);
}).listen(0);
const address = `http://localhost:${server.address().port}`;

/** A document with a paragraph on each side of a picture of 600 by 400, a third of it yellow. */
const start = (tab, { options = {}, image = {}, attributes = 'width="300" height="200"', src = "/photo.jpg", own = "", type = "image" } = {}) => tab.evaluate(async ({ options, image, attributes, src, own, type }) => {
  const c = document.createElement("canvas"); c.width = 600; c.height = 400; const x = c.getContext("2d"); x.fillStyle = "#2563eb"; x.fillRect(0, 0, 600, 400); x.fillStyle = "#facc15"; x.fillRect(0, 0, 200, 400);
  await fetch("/keep", { method: "POST", body: await new Promise((done) => c.toBlob(done, "image/jpeg", 0.95)) });
  window.editor?.destroy(); window.said = [];
  if (own === "upload") options.upload = async (file) => { const answer = await fetch("/upload", { method: "POST", body: file, headers: { "x-name": file.name } }); if (!answer.ok) throw new Error("refused"); return answer.text(); };
  options.onError = (error) => said.push(error.message);
  window.editor = new Editor({ element: document.querySelector("#e"), extensions: [StarterKit, type === "image" ? TiptapImage.configure({ allowBase64: true, ...image }) : ImageResize.configure({ allowBase64: true }), ImageEditor.configure(options)], content: `<p>Before</p><img src="${src}" alt="Two colors" ${attributes}><p>After</p>` });
  window.at = () => { let found = -1; editor.state.doc.descendants((node, pos) => { if (node.attrs.src) found = pos; }); return found; };
  window.picture = () => editor.state.doc.nodeAt(at())?.attrs;
  await new Promise((done) => setTimeout(done, 80));
}, { options, image, attributes, src, own, type });
const press = (tab, name) => tab.getByRole("dialog").getByRole("button", { name, exact: true }).first().click();
const ready = async (tab) => { await tab.getByRole("dialog").waitFor(); await tab.waitForTimeout(250); };
const openIt = async (tab) => { await tab.locator("#e img").first().dblclick(); await ready(tab); };
const closed = (tab) => tab.waitForFunction(() => !document.querySelector("dialog") && !document.querySelectorAll("body > div:not(#e)").length);
const size = (tab) => tab.evaluate(async () => { const i = new Image(); i.src = picture().src; await i.decode(); return [i.width, i.height]; });

const tests = [
  ["a double-click opens it, a crop goes into the document, and undo takes it back", async (tab, shot) => {
    await start(tab); await openIt(tab); await press(tab, "Crop"); await press(tab, "Crop 1:1"); await shot("open"); await press(tab, "Done"); await closed(tab);
    const now = await tab.evaluate(() => ({ ...picture(), html: editor.getHTML() }));
    assert.ok(now.src.startsWith("data:image/jpeg"), now.src.slice(0, 40)); assert.deepEqual(await size(tab), [400, 400]);
    // Tiptap 2 keeps no size with an image.
    assert.equal(now.alt, "Two colors"); if ("width" in now) assert.deepEqual([Number(now.width), Number(now.height)], [300, 300]); assert.ok(!/imageEditorOriginal|imageeditororiginal/.test(now.html));
    await tab.evaluate(() => editor.commands.undo()); assert.equal(await tab.evaluate(() => picture().src), "/photo.jpg"); if ("width" in now) assert.equal(Number(await tab.evaluate(() => picture().height)), 200);
  }],
  ["opened again from the saved document, it starts from the original", async (tab) => {
    await start(tab, { attributes: "" }); await openIt(tab); await press(tab, "Crop"); await press(tab, "Crop 1:1"); await press(tab, "Done"); await closed(tab);
    await tab.evaluate(() => editor.commands.setContent(JSON.parse(JSON.stringify(editor.getJSON())))); await tab.waitForTimeout(100);
    await openIt(tab); await press(tab, "Crop"); await press(tab, "Crop 1:1"); await press(tab, "Crop 1:1");
    for (let i = 0; i < 12; i += 1) await tab.getByRole("application").press("Alt+Shift+ArrowRight");
    await press(tab, "Done"); await closed(tab); assert.deepEqual(await size(tab), [500, 400]);
    const before = await tab.evaluate(() => picture().src); await openIt(tab); await press(tab, "Crop"); await press(tab, "Rotate"); await press(tab, "Cancel"); await closed(tab); assert.equal(await tab.evaluate(() => picture().src), before);
  }],
  ["what was redacted is not kept beside it", async (tab) => {
    await start(tab); await openIt(tab); await press(tab, "Redact");
    const box = await tab.getByRole("application").boundingBox();
    await tab.mouse.move(box.x + box.width / 2 - 60, box.y + box.height / 2 - 40); await tab.mouse.down(); await tab.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 40, { steps: 4 }); await tab.mouse.up();
    await press(tab, "Done"); await closed(tab);
    const json = await tab.evaluate(() => JSON.stringify(editor.getJSON())); assert.ok(json.includes("data:image/jpeg")); assert.ok(!json.includes("/photo.jpg"), "the document still names the original");
  }],
  ["an upload that fails keeps the editor open, the next one works", async (tab) => {
    got.uploads.length = 0; got.refuse = true;
    await start(tab, { own: "upload" }); await openIt(tab); await press(tab, "Crop"); await press(tab, "Rotate"); await press(tab, "Done");
    await tab.getByRole("alert").getByText("was not saved").waitFor(); assert.equal(await tab.evaluate(() => picture().src), "/photo.jpg");
    got.refuse = false; await press(tab, "Done"); await closed(tab);
    assert.equal(await tab.evaluate(() => picture().src), "/files/new-2.jpg"); assert.deepEqual(got.uploads, [["photo.jpg", "image/jpeg", true], ["photo.jpg", "image/jpeg", true]]);
    assert.deepEqual(await tab.evaluate(() => said), ["refused"]);
  }, { allow: /500/ }],
  ["the command: only on a selected image, only in a document that can be changed", async (tab) => {
    await start(tab, { options: { doubleClick: false } });
    assert.deepEqual(await tab.evaluate(() => { const seen = []; editor.commands.setTextSelection(2); seen.push(editor.can().editImage(), editor.commands.editImage()); editor.commands.setNodeSelection(at()); seen.push(editor.can().editImage()); editor.setEditable(false); seen.push(editor.can().editImage()); editor.setEditable(true); return seen; }), [false, false, true, false]);
    await tab.locator("#e img").dblclick(); await tab.waitForTimeout(150); assert.equal(await tab.getByRole("dialog").count(), 0);
    await tab.evaluate(() => { editor.commands.setNodeSelection(at()); window.ok = editor.chain().focus().editImage().run(); }); await ready(tab); assert.equal(await tab.evaluate(() => ok), true);
    assert.equal(await tab.evaluate(() => editor.commands.editImage({ pos: at() })), false, "it opened twice"); await press(tab, "Cancel"); await closed(tab);
  }],
  ["the document changes while the picture is open", async (tab) => {
    await start(tab); await openIt(tab); await tab.evaluate(() => { editor.commands.insertContentAt(0, "<p>Somebody else</p><p>was here</p>"); });
    await press(tab, "Crop"); await press(tab, "Rotate"); await press(tab, "Done"); await closed(tab);
    assert.deepEqual(await size(tab), [400, 600]); assert.deepEqual(await tab.evaluate(() => editor.getJSON().content.map((node) => node.type)), ["paragraph", "paragraph", "paragraph", "image", "paragraph"]);
    await openIt(tab); await tab.evaluate(() => { const p = at(); editor.commands.deleteRange({ from: p, to: p + 1 }); });
    await press(tab, "Done"); await closed(tab); assert.deepEqual(await tab.evaluate(() => [editor.getText().replace(/\s+/g, " "), said.length]), ["Somebody else was here Before After", 1]);
  }],
  ["an image that can be resized, Tiptap's own and the community's", async (tab) => {
    await start(tab, { image: { resize: { enabled: true } } }); await openIt(tab); await press(tab, "Crop"); await press(tab, "Crop 1:1"); await press(tab, "Done"); await closed(tab);
    assert.deepEqual(await size(tab), [400, 400]); assert.ok(await tab.evaluate(() => document.querySelector("#e img").src.startsWith("data:image/jpeg")), "the page still shows the old picture");
    await start(tab, { type: "imageResize", attributes: "" }); await tab.waitForTimeout(150); await openIt(tab); await press(tab, "Crop"); await press(tab, "Rotate"); await press(tab, "Done"); await closed(tab);
    assert.deepEqual(await size(tab), [400, 600]);
  }],
  ["a picture that will not open says so", async (tab) => {
    await start(tab, { src: "/nothing.jpg" }); await tab.evaluate(() => editor.commands.editImage({ pos: at() }));
    await tab.getByRole("alert").getByText("cannot be opened").waitFor(); await press(tab, "Cancel"); await closed(tab); assert.equal(await tab.evaluate(() => said.length + picture().src), "1/nothing.jpg");
  }, { allow: /./ }],
];

const wanted = process.argv.slice(2);
let failed = 0;
await Promise.all(["chromium", "firefox", "webkit"].filter((name) => !wanted.length || wanted.includes(name)).map(async (name) => {
  const lines = [name];
  let browser;
  try { browser = await engines[name].launch(); await (await browser.newPage()).close(); } catch (error) { failed += 1; console.log(`${name} did not run: ${String(error.message).split("\n")[0]}`); return; }
  for (const [title, work, { allow } = {}] of tests) {
    const tab = await browser.newPage({ viewport: { width: 1100, height: 800 } }), wrong = [], asked = [];
    tab.setDefaultTimeout(8000);
    tab.on("pageerror", (error) => wrong.push(String(error))); tab.on("console", (line) => { if (line.type() === "error" && !allow?.test(line.text()) && !/favicon/.test(line.location().url)) wrong.push(line.text()); });
    tab.on("request", (request) => { if (!/^(blob|data|about):/.test(request.url()) && !request.url().startsWith(address)) asked.push(request.url()); });
    try {
      await tab.goto(address);
      await work(tab, (label) => process.env.SHOTS && tab.screenshot({ path: join(process.env.SHOTS, `${name}-${label}.png`) }));
      assert.deepEqual(wrong, [], "the page reported an error"); assert.deepEqual(asked, [], "something was asked of another server");
      lines.push(`  ok   ${title}`);
    } catch (error) { failed += 1; lines.push(`  FAIL ${title}\n       ${String(error.message ?? error).split("\n").slice(0, 6).join("\n       ")}${wrong.length ? `\n       page: ${wrong.slice(0, 3).join(" | ")}` : ""}`); }
    await tab.close();
  }
  await browser.close(); console.log(lines.join("\n"));
}));
server.close();
console.log(failed ? `${failed} FAILED` : "all passed"); process.exitCode = failed ? 1 : 0;
