// Runs the plugin inside FilePond 4 in the three browser engines: `npm test`, or `npm test -- webkit`. SHOTS=folder keeps pictures.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as engines from "playwright";

const here = join(dirname(fileURLToPath(import.meta.url)), ".."), file = (name) => readFileSync(join(here, name));
const FILES = { "/filepond.js": "node_modules/filepond/dist/filepond.js", "/filepond.css": "node_modules/filepond/dist/filepond.css", "/preview.js": "node_modules/filepond-plugin-image-preview/dist/filepond-plugin-image-preview.js", "/preview.css": "node_modules/filepond-plugin-image-preview/dist/filepond-plugin-image-preview.css", "/plugin.js": "dist/filepond-image-editor.min.js" };
const server = createServer((request, response) => {
  const path = request.url.split("?")[0], name = FILES[path];
  response.writeHead(200, { "content-type": name?.endsWith("css") ? "text/css" : name ? "text/javascript" : "text/html" });
  const preview = path !== "/plain";
  response.end(name ? file(name) : `<!doctype html><html lang="en"><link rel="stylesheet" href="/filepond.css">${preview ? '<link rel="stylesheet" href="/preview.css">' : ""}<style>body{margin:20px;font:16px sans-serif;max-width:500px}</style><form id="f"></form><script src="/plugin.js"></script><script src="/filepond.js"></script>${preview ? '<script src="/preview.js"></script><script>FilePond.registerPlugin(FilePondPluginImagePreview)</script>' : ""}`);
}).listen(0);
const address = `http://localhost:${server.address().port}`;

/** A field with one picture of 600 by 400, a third of it yellow. */
const start = (tab, { options = {}, names = ["photo.jpg"], type = "image/jpeg", upload = 0, quiet = false, wait = true } = {}) => tab.evaluate(async ({ options, names, type, upload, quiet, wait }) => {
  if (window.pond) FilePond.destroy(pond.element); document.querySelector("#f").innerHTML = '<input type="file" name="pictures">';
  window.log = []; window.sent = [];
  const c = document.createElement("canvas"); c.width = 600; c.height = 400; const x = c.getContext("2d"); x.fillStyle = "#2563eb"; x.fillRect(0, 0, 600, 400); x.fillStyle = "#facc15"; x.fillRect(0, 0, 200, 400);
  const blob = await new Promise((done) => c.toBlob(done, type, 0.95));
  // A server that answers after `upload` milliseconds. One that is `quiet` stops without telling FilePond.
  if (upload) options.server = { process: (field, sending, metadata, load, error, progress, abort) => { const id = String(sent.length + 1); sent.push([sending.name, sending.type, sending.size, metadata]); progress(true, 1, 1); const wait = setTimeout(() => load(id), upload); return { abort: () => { clearTimeout(wait); log.push(`stopped ${id}`); if (!quiet) abort(); } }; }, revert: (id, load) => { log.push(`took back ${id}`); load(); } };
  options.imageEditorOnError = (error) => log.push(error.message);
  window.pond = FilePond.create(document.querySelector("input"), { allowMultiple: true, storeAsFile: !upload, credits: false, ...options });
  pond.on("addfile", () => log.push("added")); pond.on("removefile", () => log.push("removed"));
  window.size = async (at = 0) => { const picture = await createImageBitmap(pond.getFile(at).file); return [picture.width, picture.height]; };
  const adding = pond.addFiles(names.map((name) => ({ source: name.startsWith("not") ? new File(["not a picture"], name, { type }) : new File([blob], name, { type }), options: { metadata: { caption: name } } }))); adding.catch(() => {});
  if (wait) { await adding; await new Promise((done) => setTimeout(done, 700)); }
}, { options, names, type, upload, quiet, wait });
const dialog = (tab) => tab.getByRole("dialog");
const press = async (tab, name) => {
  const button = dialog(tab).getByRole("button", { name, exact: true }).first();
  if (name === "Crop 1:1" && !(await button.isVisible())) await press(tab, "Crop");
  await button.click();
};
const ready = async (tab) => { await dialog(tab).waitFor(); await tab.waitForTimeout(250); };
/** Ends the picture that is open now, and waits until its own window is gone: the next one may open at once. */
const end = async (tab, name) => { const now = await dialog(tab).elementHandle(); await press(tab, name); await now.waitForElementState("hidden"); };
const closed = (tab) => dialog(tab).waitFor({ state: "detached" });
const settled = async (tab) => { await closed(tab); await tab.waitForTimeout(700); };
const pencil = (tab) => tab.getByRole("button", { name: "Edit image" });
const names = (tab) => tab.evaluate(() => pond.getFiles().map((item) => item.filename));

const tests = {
  "the pencil opens the picture, and the new one takes its place": async (tab) => {
    await start(tab, { names: ["a.jpg", "b.jpg", "c.jpg"] });
    assert.equal(await pencil(tab).count(), 3);
    await tab.evaluate(() => { log.length = 0; }); const at = await tab.evaluate(() => pond.getFiles().findIndex((item) => item.filename === "b.jpg"));
    await tab.locator(".filepond--item").filter({ hasText: "b.jpg" }).getByRole("button", { name: "Edit image" }).click(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await settled(tab);
    const now = await tab.evaluate(async (at) => ({ size: await size(at), name: pond.getFile(at).filename, type: pond.getFile(at).fileType, caption: pond.getFile(at).getMetadata("caption"), count: pond.getFiles().length, form: [...new FormData(document.querySelector("#f")).getAll("pictures")].map((file) => file.size), sizes: pond.getFiles().map((item) => item.fileSize) }), at);
    assert.deepEqual([now.size, now.name, now.type, now.caption, now.count], [[400, 400], "b.jpg", "image/jpeg", "b.jpg", 3]);
    assert.deepEqual([...now.form].sort(), [...now.sizes].sort(), "the form sends the new picture"); assert.deepEqual(await tab.evaluate(() => log), ["removed", "added"]);
    if (process.env.SHOTS) await tab.screenshot({ path: join(process.env.SHOTS, `list-${tab.kind}.png`) });
  },
  "canceled, nothing changes": async (tab) => {
    await start(tab); const before = await tab.evaluate(() => { log.length = 0; return pond.getFile().id; });
    await pencil(tab).click(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Cancel"); await settled(tab);
    assert.equal(await tab.evaluate(() => pond.getFile().id), before); assert.deepEqual(await tab.evaluate(() => log), []);
  },
  "opened again it starts from the original, but not after a redaction": async (tab) => {
    await start(tab); await pencil(tab).click(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await settled(tab);
    await pencil(tab).click(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Crop 1:1");
    for (let i = 0; i < 12; i += 1) await dialog(tab).getByRole("application").press("Alt+Shift+ArrowRight");
    await press(tab, "Done"); await settled(tab); assert.ok((await tab.evaluate(() => size()))[0] > 410);
    await pencil(tab).click(); await ready(tab); await press(tab, "Redact"); const box = await dialog(tab).getByRole("application").boundingBox();
    await tab.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.45); await tab.mouse.down(); await tab.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.55, { steps: 5 }); await tab.mouse.up(); await press(tab, "Done"); await settled(tab);
    await pencil(tab).click(); await ready(tab); assert.equal(await dialog(tab).getByRole("button", { name: "Undo", exact: true }).isDisabled(), true); await press(tab, "Crop 1:1"); await press(tab, "Done"); await settled(tab); assert.deepEqual(await tab.evaluate(() => size()), [400, 400]);
  },
  "an uploaded picture is taken back, one on its way is stopped, and the new one is sent": async (tab) => {
    // 3 is on its way, 5 is sent. A slow machine may see only the end of a quick one.
    const status = (number) => tab.waitForFunction((number) => [number, 5].includes(pond.getFile()?.status), number);
    for (const [upload, quiet, from, first] of [[60, false, 5, "took back 1"], [60, false, 3, "took back 1"], [30_000, false, 3, "stopped 1"], [30_000, true, 3, "stopped 1"]]) {
      await start(tab, { upload, quiet, wait: false }); await status(from); if (upload < 1000) await tab.waitForFunction(() => pond.getFile().serverId === "1"); await tab.evaluate(() => { log.length = 0; });
      // The second upload is quick, whatever the first one was.
      await tab.evaluate(() => { const slow = window.setTimeout; window.setTimeout = (call, wait, ...rest) => slow(call, wait === 30_000 ? 60 : wait, ...rest); });
      await pencil(tab).click(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await closed(tab); await tab.waitForFunction(() => pond.getFile()?.serverId === "2"); await status(5);
      assert.deepEqual(await tab.evaluate(() => [sent.length, sent[1][0], sent[1][3].caption, pond.getFiles().length, log.filter((line) => / /.test(line)).join()]), [2, "photo.jpg", "photo.jpg", 1, first], `${upload} ${quiet} ${from}`); await tab.goto(tab.url());
    }
  },
  "opened as it is added: done, canceled, and one after the other": async (tab) => {
    await start(tab, { options: { imageEditorOpenOnAdd: true, imageEditorOptions: { cropRatio: "1:1" } }, names: ["a.jpg", "b.jpg", "c.jpg"], wait: false });
    await ready(tab); assert.equal(await dialog(tab).count(), 1); await end(tab, "Done"); await ready(tab); await end(tab, "Cancel"); await ready(tab); await end(tab, "Done"); await settled(tab);
    assert.deepEqual((await names(tab)).length, 2); assert.deepEqual(await tab.evaluate(async () => [await size(0), await size(1)]), [[400, 400], [400, 400]]);
    await pencil(tab).first().click(); await ready(tab); await press(tab, "Cancel"); await settled(tab); assert.equal((await names(tab)).length, 2);
  },
  "edit() from code, FilePond's own crop shape, and a field that is switched off": async (tab) => {
    await start(tab, { names: ["photo.png"], type: "image/png", options: { imageEditorOptions: { tools: ["crop"], cropRatio: "3:2" } } });
    await tab.evaluate(() => pond.getFile().edit()); await ready(tab); await press(tab, "Done"); await settled(tab); assert.deepEqual(await tab.evaluate(async () => [await size(), pond.getFile().filename]), [[600, 400], "photo.png"]);
    await start(tab, { options: { disabled: true } }); await tab.evaluate(() => pond.getFile().edit()); await tab.waitForTimeout(300); assert.equal(await dialog(tab).count(), 0);
  },
  "a stored picture is left in the store, or taken off it before the new one comes": async (tab) => {
    for (const removed of [false, true]) {
      await start(tab, { options: { imageEditorRemoveStored: removed } });
      await tab.evaluate(async () => {
        const blob = pond.getFile().file; pond.removeFiles(); window.told = [];
        pond.setOptions({ server: { load: (id, load) => load(new File([blob], "stored.jpg", { type: "image/jpeg" })), remove: (id, load) => { told.push(`remove ${id}`); load(); }, process: (field, file, metadata, load) => { told.push("send"); load("new"); } } });
        document.addEventListener("FilePond:editimage", (event) => told.push(`edit ${event.detail.file.name}`)); await pond.addFile("stored-1", { type: "local" });
      });
      await tab.waitForTimeout(700); await pencil(tab).click(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await settled(tab); await tab.waitForFunction(() => pond.getFile()?.serverId === "new");
      assert.deepEqual(await tab.evaluate(async () => [told, pond.getFiles().length, await size()]), [["edit stored.jpg", ...(removed ? ["remove stored-1"] : []), "send"], 1, [400, 400]]); await tab.goto(tab.url());
    }
  },
  "no pencil on a file that is not a picture, and none when switched off": async (tab) => {
    await start(tab, { names: ["notes.txt"], type: "text/plain" }); assert.equal(await pencil(tab).count(), 0);
    await start(tab, { options: { allowImageEditor: false } }); assert.equal(await pencil(tab).count(), 0);
  },
  "a picture that will not open says so and stays": async (tab) => {
    await start(tab, { names: ["not-a-picture.jpg"] }); await tab.evaluate(() => { log.length = 0; pond.getFile().edit(); });
    await dialog(tab).getByRole("alert").filter({ hasText: "cannot be opened" }).waitFor(); await press(tab, "Cancel"); await settled(tab); assert.equal((await tab.evaluate(() => log)).length, 1); assert.equal((await names(tab)).length, 1);
  },
};

let failed = 0;
for (const engine of process.argv[2] ? [process.argv[2]] : ["chromium", "webkit", "firefox"]) {
  const browser = await engines[engine].launch();
  for (const kind of ["preview", "plain"]) {
    const tab = await browser.newPage({ viewport: { width: 1000, height: 800 } }), wrong = [];
    tab.kind = kind; tab.setDefaultTimeout(20_000); tab.on("pageerror", (error) => wrong.push(String(error))); await tab.goto(`${address}/${kind}`);
    console.log(engine, kind === "preview" ? "with Image Preview" : "without Image Preview");
    for (const [name, test] of Object.entries(tests)) {
      try { await test(tab); assert.deepEqual(wrong, []); console.log("  ok  ", name); } catch (error) { failed++; wrong.length = 0; console.log("  FAIL", name, "\n      ", String(error.stack).split("\n").slice(0, 9).join("\n       ")); if (process.env.SHOTS) await tab.screenshot({ path: join(process.env.SHOTS, `fail-${failed}.png`) }); await tab.goto(`${address}/${kind}`); }
    }
    await tab.close();
  }
  await browser.close();
}
server.close(); console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
