// Runs dropzone-image-editor (both vanilla Dropzone and react-dropzone hook) across Chromium and WebKit.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import * as engines from "playwright";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");

const harness = await build({
  stdin: {
    contents: `
      import React from "react";
      import { createRoot } from "react-dom/client";
      import Dropzone from "dropzone";
      import { useDropzone } from "react-dropzone";
      import { attachImageEditor, createTransformFile } from "./dist/index.js";
      import { useDropzoneEditor } from "./dist/react.js";
      Dropzone.autoDiscover = false;
      window.DZ = { React, createRoot, Dropzone, useDropzone, attachImageEditor, createTransformFile, useDropzoneEditor };
    `,
    resolveDir: here,
    loader: "js",
  },
  bundle: true,
  write: false,
  format: "iife",
  target: "es2020",
});
const harnessJs = harness.outputFiles[0].text;
const dzCss = readFileSync(join(here, "node_modules/dropzone/dist/dropzone.css"));

const server = createServer((req, res) => {
  const path = req.url.split("?")[0];
  if (path === "/harness.js") { res.writeHead(200, { "content-type": "text/javascript" }); return res.end(harnessJs); }
  if (path === "/dropzone.css") { res.writeHead(200, { "content-type": "text/css" }); return res.end(dzCss); }
  if (path === "/upload") { res.writeHead(200, { "content-type": "application/json" }); return res.end('{"ok":true}'); }
  res.writeHead(200, { "content-type": "text/html" });
  res.end(`<!doctype html><html lang="en"><head><link rel="stylesheet" href="/dropzone.css"><style>body{margin:20px;font:16px sans-serif}</style><script src="/harness.js"></script></head><body><div id="host"></div></body></html>`);
}).listen(0);
const address = `http://localhost:${server.address().port}`;

const startVanilla = (tab, { openOnAdd = false } = {}) => tab.evaluate(async ({ openOnAdd }) => {
  if (window.ctl) { window.ctl.destroy(); window.ctl = null; }
  if (window.dz) { window.dz.destroy(); window.dz = null; }
  if (window.reactRoot) { window.reactRoot.unmount(); window.reactRoot = null; }
  const host = document.getElementById("host");
  host.innerHTML = '<form id="up" class="dropzone"></form>';
  const { Dropzone, attachImageEditor } = window.DZ;
  window.editedEvents = [];
  const dz = new Dropzone("#up", { url: "/upload", autoProcessQueue: false });
  window.dz = dz;
  window.ctl = attachImageEditor(dz, {
    openOnAdd,
    onEdit: (edited) => window.editedEvents.push([edited.name, edited.type, edited.size]),
  });
  window.addSample = async (name = "shot.png") => {
    const c = document.createElement("canvas"); c.width = 600; c.height = 400;
    const x = c.getContext("2d"); x.fillStyle = "#2563eb"; x.fillRect(0, 0, 600, 400); x.fillStyle = "#facc15"; x.fillRect(0, 0, 200, 400);
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    dz.addFile(new File([blob], name, { type: "image/png" }));
  };
  window.fileDims = async (i = 0) => {
    const f = window.ctl.getEditedFile(dz.files[i]);
    const bmp = await createImageBitmap(f);
    return { w: bmp.width, h: bmp.height, name: f.name, count: dz.files.length };
  };
}, { openOnAdd });

const startReact = (tab, { openOnDrop = false } = {}) => tab.evaluate(async ({ openOnDrop }) => {
  if (window.ctl) { window.ctl.destroy(); window.ctl = null; }
  if (window.dz) { window.dz.destroy(); window.dz = null; }
  if (window.reactRoot) { window.reactRoot.unmount(); window.reactRoot = null; }
  const host = document.getElementById("host");
  host.innerHTML = '<div id="app"></div>';
  const { React, createRoot, useDropzone, useDropzoneEditor } = window.DZ;
  window.lastFiles = [];
  function App() {
    const { items, onDrop, edit, remove } = useDropzoneEditor({
      openOnDrop,
      onChange: (files) => { window.lastFiles = files; },
    });
    window.triggerDrop = onDrop;
    const { getRootProps, getInputProps } = useDropzone({ onDrop });
    return React.createElement("div", null,
      React.createElement("div", { ...getRootProps(), id: "zone" },
        React.createElement("input", getInputProps()),
        "Drop here"
      ),
      React.createElement("ul", { id: "list" },
        items.map((item) => React.createElement("li", { key: item.id, "data-id": item.id },
          item.preview && React.createElement("img", { src: item.preview, alt: item.file.name, width: 120 }),
          item.isImage && React.createElement("button", { type: "button", className: "edit-btn", onClick: () => edit(item.id) }, "Edit"),
          React.createElement("button", { type: "button", className: "rm-btn", onClick: () => remove(item.id) }, "Remove"),
        ))
      )
    );
  }
  const root = createRoot(document.getElementById("app"));
  window.reactRoot = root;
  root.render(React.createElement(App));
  await new Promise((r) => setTimeout(r, 100));
  window.dropSample = async (name = "react-shot.png") => {
    const c = document.createElement("canvas"); c.width = 600; c.height = 400;
    const x = c.getContext("2d"); x.fillStyle = "#16a34a"; x.fillRect(0, 0, 600, 400);
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    window.triggerDrop([new File([blob], name, { type: "image/png" })]);
  };
  window.reactDims = async (i = 0) => {
    const f = window.lastFiles[i];
    if (!f) return null;
    const bmp = await createImageBitmap(f);
    return { w: bmp.width, h: bmp.height, name: f.name, count: window.lastFiles.length };
  };
}, { openOnDrop });

const dialog = (tab) => tab.getByRole("dialog");
const ready = async (tab) => { await dialog(tab).waitFor(); await tab.waitForTimeout(250); };
const press = async (tab, name) => {
  const button = dialog(tab).getByRole("button", { name, exact: true }).first();
  if (name === "Crop 1:1" && !(await button.isVisible())) await press(tab, "Crop");
  await button.click();
};
const closed = (tab) => dialog(tab).waitFor({ state: "detached" });

const tests = {
  "vanilla Dropzone: thumbnail Edit button crops, updates file + transformFile output": async (tab) => {
    await startVanilla(tab);
    await tab.evaluate(() => window.addSample());
    await tab.locator(".dz-edit-image").click();
    await ready(tab);
    await press(tab, "Crop 1:1");
    await press(tab, "Done");
    await closed(tab);
    await tab.waitForTimeout(150);
    const info = await tab.evaluate(() => window.fileDims(0));
    assert.deepEqual([info.w, info.h], [400, 400]);
    // Verify wrapped transformFile hands Dropzone the edited 400x400 File
    const transformed = await tab.evaluate(async () => {
      const f = await new Promise((resolve) => window.dz.options.transformFile.call(window.dz, window.dz.files[0], resolve));
      const bmp = await createImageBitmap(f);
      return [bmp.width, bmp.height];
    });
    assert.deepEqual(transformed, [400, 400]);
  },
  "vanilla Dropzone: openOnAdd opens immediately and Cancel removes file": async (tab) => {
    await startVanilla(tab, { openOnAdd: true });
    await tab.evaluate(() => window.addSample());
    await ready(tab);
    await press(tab, "Cancel");
    await closed(tab);
    await tab.waitForTimeout(100);
    assert.equal(await tab.evaluate(() => window.dz.files.length), 0);
  },
  "vanilla Dropzone: re-opening keeps original until redaction clears it": async (tab) => {
    await startVanilla(tab);
    await tab.evaluate(() => window.addSample());
    await tab.locator(".dz-edit-image").click(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await closed(tab);
    assert.equal((await tab.evaluate(() => window.fileDims(0))).w, 400);
    await tab.locator(".dz-edit-image").click(); await ready(tab); await press(tab, "Redact");
    const box = await dialog(tab).getByRole("application").boundingBox();
    await tab.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
    await tab.mouse.down();
    await tab.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 5 });
    await tab.mouse.up();
    await press(tab, "Done"); await closed(tab);
    await tab.locator(".dz-edit-image").click(); await ready(tab);
    assert.equal(await dialog(tab).getByRole("button", { name: "Undo", exact: true }).isDisabled(), true);
    await press(tab, "Cancel"); await closed(tab);
  },
  "react-dropzone hook: drop, edit, crop, and openOnDrop cancel removes": async (tab) => {
    await startReact(tab, { openOnDrop: false });
    await tab.evaluate(() => window.dropSample("ui.png"));
    await tab.locator(".edit-btn").click();
    await ready(tab);
    await press(tab, "Crop 1:1");
    await press(tab, "Done");
    await closed(tab);
    await tab.waitForTimeout(150);
    const info = await tab.evaluate(() => window.reactDims(0));
    assert.deepEqual([info.w, info.h], [400, 400]);

    await startReact(tab, { openOnDrop: true });
    await tab.evaluate(() => window.dropSample("cancel-me.png"));
    await ready(tab);
    await press(tab, "Cancel");
    await closed(tab);
    await tab.waitForTimeout(100);
    assert.equal(await tab.evaluate(() => window.lastFiles.length), 0);
  },
};

let failed = 0;
for (const engine of process.argv[2] ? [process.argv[2]] : ["chromium", "webkit"]) {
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
