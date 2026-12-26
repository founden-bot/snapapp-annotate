// Runs uppy-image-editor inside Uppy 6 + Dashboard across Chromium, WebKit, and Firefox: `npm test`, or `npm test -- chromium`.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import * as engines from "playwright";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const bundle = await build({
  stdin: {
    contents: `
      import Uppy from "@uppy/core";
      import Dashboard from "@uppy/dashboard";
      import UppyImageEditor from "./dist/index.js";
      window.Uppy = Uppy;
      window.Dashboard = Dashboard;
      window.UppyImageEditor = UppyImageEditor;
    `,
    resolveDir: here,
    loader: "js",
  },
  bundle: true,
  format: "iife",
  write: false,
});
const appJs = bundle.outputFiles[0].text;
const coreCss = readFileSync(join(here, "node_modules/@uppy/core/dist/style.min.css"), "utf8");
const dashCss = readFileSync(join(here, "node_modules/@uppy/dashboard/dist/style.min.css"), "utf8");

const server = createServer((req, res) => {
  const path = req.url.split("?")[0];
  if (path === "/app.js") { res.writeHead(200, { "content-type": "text/javascript" }); return res.end(appJs); }
  if (path === "/uppy.css") { res.writeHead(200, { "content-type": "text/css" }); return res.end(`${coreCss}\n${dashCss}`); }
  res.writeHead(200, { "content-type": "text/html" });
  res.end(`<!doctype html><html lang="en"><link rel="stylesheet" href="/uppy.css"><style>body{margin:20px;font:16px sans-serif}</style><div id="u"></div><script src="/app.js"></script>`);
}).listen(0);
const address = `http://localhost:${server.address().port}`;

const start = (tab, { options = {}, names = ["photo.jpg"], type = "image/jpeg" } = {}) => tab.evaluate(async ({ options, names, type }) => {
  if (window.uppy) window.uppy.destroy();
  document.querySelector("#u").innerHTML = "";
  window.events = [];
  const c = document.createElement("canvas"); c.width = 600; c.height = 400;
  const x = c.getContext("2d"); x.fillStyle = "#2563eb"; x.fillRect(0, 0, 600, 400); x.fillStyle = "#facc15"; x.fillRect(0, 0, 200, 400);
  const blob = await new Promise((done) => c.toBlob(done, type, 0.95));
  const uppy = new Uppy();
  uppy.use(Dashboard, { inline: true, target: "#u", width: 700, height: 420, proudlyDisplayPoweredByUppy: false });
  uppy.use(UppyImageEditor, { target: Dashboard, onError: (e) => events.push(`error:${e.message}`), ...options });
  uppy.on("file-editor:start", (f) => events.push(`start:${f.name}`));
  uppy.on("file-editor:complete", (f) => events.push(`complete:${f.name}`));
  uppy.on("file-editor:cancel", (f) => events.push(`cancel:${f.name}`));
  window.uppy = uppy;
  window.size = async (idx = 0) => {
    const f = uppy.getFiles()[idx];
    const bmp = await createImageBitmap(f.data);
    return [bmp.width, bmp.height];
  };
  for (const name of names) {
    const data = name.startsWith("not") ? new File(["not a picture"], name, { type }) : new File([blob], name, { type });
    uppy.addFile({ name, type, data });
  }
  await new Promise((done) => setTimeout(done, 400));
}, { options, names, type });

const dialog = (tab) => tab.getByRole("dialog");
const ready = async (tab) => { await dialog(tab).waitFor(); await tab.waitForTimeout(250); };
const press = async (tab, name) => {
  const button = dialog(tab).getByRole("button", { name, exact: true }).first();
  if (name === "Crop 1:1" && !(await button.isVisible())) await press(tab, "Crop");
  await button.click();
};
const end = async (tab, name) => { const now = await dialog(tab).elementHandle(); await press(tab, name); await now.waitForElementState("hidden"); };
const closed = (tab) => dialog(tab).waitFor({ state: "detached" });
const editButtons = (tab) => tab.locator(".uppy-Dashboard-Item-action--edit");

const tests = {
  "Dashboard pencil opens editor, Done replaces file and updates preview": async (tab) => {
    await start(tab, { names: ["a.jpg", "b.jpg"] });
    assert.equal(await editButtons(tab).count(), 2);
    const beforePreview = await tab.evaluate(() => uppy.getFiles()[1].preview);
    await editButtons(tab).nth(1).click();
    await ready(tab);
    await press(tab, "Crop 1:1");
    await press(tab, "Done");
    await closed(tab);
    await tab.waitForTimeout(250);
    const after = await tab.evaluate(async () => ({
      size: await size(1),
      name: uppy.getFiles()[1].name,
      type: uppy.getFiles()[1].type,
      preview: uppy.getFiles()[1].preview,
      events,
    }));
    assert.deepEqual(after.size, [400, 400]);
    assert.equal(after.name, "b.jpg");
    assert.equal(after.type, "image/jpeg");
    assert.notEqual(after.preview, beforePreview);
    assert.deepEqual(after.events, ["start:b.jpg", "complete:b.jpg"]);
  },
  "Cancel leaves file untouched and emits cancel": async (tab) => {
    await start(tab);
    const beforeSize = await tab.evaluate(() => uppy.getFiles()[0].size);
    await editButtons(tab).first().click();
    await ready(tab);
    await press(tab, "Crop 1:1");
    await press(tab, "Cancel");
    await closed(tab);
    const after = await tab.evaluate(() => ({ size: uppy.getFiles()[0].size, events }));
    assert.equal(after.size, beforeSize);
    assert.deepEqual(after.events, ["start:photo.jpg", "cancel:photo.jpg"]);
  },
  "Re-opening keeps original until redaction clears it": async (tab) => {
    await start(tab);
    await editButtons(tab).first().click(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await closed(tab);
    assert.deepEqual(await tab.evaluate(() => size(0)), [400, 400]);
    await editButtons(tab).first().click(); await ready(tab); await press(tab, "Redact");
    const box = await dialog(tab).getByRole("application").boundingBox();
    await tab.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
    await tab.mouse.down();
    await tab.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 5 });
    await tab.mouse.up();
    await press(tab, "Done"); await closed(tab);
    await editButtons(tab).first().click(); await ready(tab);
    assert.equal(await dialog(tab).getByRole("button", { name: "Undo", exact: true }).isDisabled(), true);
    await press(tab, "Cancel"); await closed(tab);
  },
  "openOnAdd opens sequentially and removes canceled files": async (tab) => {
    await start(tab, { options: { openOnAdd: true, editor: { cropRatio: "1:1" } }, names: ["one.jpg", "two.jpg"] });
    await ready(tab);
    await end(tab, "Done");
    await ready(tab);
    await end(tab, "Cancel");
    await closed(tab);
    await tab.waitForTimeout(200);
    const res = await tab.evaluate(async () => ({ names: uppy.getFiles().map((f) => f.name), size: await size(0) }));
    assert.deepEqual(res.names, ["one.jpg"]);
    assert.deepEqual(res.size, [400, 400]);
  },
  "programmatic edit(id), non-image files have no pencil, corrupt image alerts": async (tab) => {
    await start(tab, { names: ["notes.txt"], type: "text/plain" });
    assert.equal(await editButtons(tab).count(), 0);
    await start(tab, { names: ["pic.png"], type: "image/png", options: { editor: { tools: ["crop"], cropRatio: "3:2" } } });
    await tab.evaluate(() => { void uppy.getPlugin("UppyImageEditor").edit(uppy.getFiles()[0].id); });
    await ready(tab); await press(tab, "Done"); await closed(tab);
    assert.deepEqual(await tab.evaluate(() => size(0)), [600, 400]);
    await start(tab, { names: ["not-a-picture.jpg"] });
    await editButtons(tab).first().click();
    await dialog(tab).getByRole("alert").filter({ hasText: "cannot be opened" }).waitFor();
    await press(tab, "Cancel"); await closed(tab);
    assert.equal(await tab.evaluate(() => uppy.getFiles().length), 1);
  },
};

/** One picture in an Uppy put together by `make`, whose pencil opens the editor. */
const works = async (tab, make) => {
  await tab.evaluate(async (make) => {
    if (window.uppy) window.uppy.destroy();
    document.querySelector("#u").innerHTML = "";
    const c = document.createElement("canvas"); c.width = 600; c.height = 400; c.getContext("2d").fillRect(0, 0, 300, 400);
    const blob = await new Promise((done) => c.toBlob(done, "image/png"));
    window.uppy = new Uppy();
    const dashboard = { inline: true, target: "#u", width: 700, height: 420 };
    if (make === "before, no target") uppy.use(UppyImageEditor).use(Dashboard, dashboard);
    if (make === "after, no target") uppy.use(Dashboard, dashboard).use(UppyImageEditor);
    if (make === "before, by id") uppy.use(UppyImageEditor, { target: "Dashboard" }).use(Dashboard, dashboard);
    if (make === "before, by class") uppy.use(UppyImageEditor, { target: Dashboard }).use(Dashboard, dashboard);
    if (make === "removed and added again") { uppy.use(UppyImageEditor).use(Dashboard, dashboard); uppy.removePlugin(uppy.getPlugin("Dashboard")); uppy.use(Dashboard, dashboard); }
    uppy.addFile({ name: "photo.png", type: "image/png", data: new File([blob], "photo.png", { type: "image/png" }) });
  }, make);
  await editButtons(tab).first().click();
  await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await closed(tab);
  assert.equal(await tab.evaluate(async () => (await createImageBitmap(uppy.getFiles()[0].data)).width), 400);
  assert.equal(await tab.evaluate(() => uppy.getPlugin("Dashboard").getPluginState().targets.filter((target) => target.id === "UppyImageEditor").length), 1);
};
for (const make of ["before, no target", "after, no target", "before, by id", "before, by class", "removed and added again"]) tests[`added to the Dashboard: ${make}`] = (tab) => works(tab, make);

let failed = 0;
for (const engine of process.argv[2] ? [process.argv[2]] : ["chromium", "webkit", "firefox"]) {
  const browser = await engines[engine].launch();
  const tab = await browser.newPage({ viewport: { width: 1000, height: 800 } }), wrong = [];
  tab.setDefaultTimeout(20_000);
  tab.on("pageerror", (error) => wrong.push(String(error)));
  await tab.goto(address);
  console.log(engine);
  for (const [name, fn] of Object.entries(tests)) {
    try {
      await fn(tab);
      assert.deepEqual(wrong, []);
      console.log("  ok  ", name);
    } catch (error) {
      failed++;
      wrong.length = 0;
      console.log("  FAIL", name, "\n      ", String(error.stack).split("\n").slice(0, 8).join("\n       "));
      await tab.goto(address);
    }
  }
  await tab.close();
  await browser.close();
}
server.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
