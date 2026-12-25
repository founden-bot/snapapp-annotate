// Runs ckeditor5-image-editor inside CKEditor 5 across Chromium and WebKit: `npm test`, or `npm test -- chromium`.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import * as engines from "playwright";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");

// Bundle a tiny browser harness that imports CKEditor 5 + our built dist/index.js
const harness = await build({
  stdin: {
    contents: `
      import { ClassicEditor, Essentials, Paragraph, Bold, Italic, Undo, Image, ImageToolbar, ImageResize, ImageStyle, ImageCaption, ImageInline, ImageBlock, FileRepository } from "ckeditor5";
      import { ImageEditor, createImageEditor } from "./dist/index.js";
      window.CK = { ClassicEditor, Essentials, Paragraph, Bold, Italic, Undo, Image, ImageToolbar, ImageResize, ImageStyle, ImageCaption, ImageInline, ImageBlock, FileRepository, ImageEditor, createImageEditor };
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
const ckCss = readFileSync(join(here, "node_modules/ckeditor5/dist/ckeditor5.css"));

const server = createServer((req, res) => {
  const path = req.url.split("?")[0];
  if (path === "/harness.js") { res.writeHead(200, { "content-type": "text/javascript" }); return res.end(harnessJs); }
  if (path === "/ckeditor5.css") { res.writeHead(200, { "content-type": "text/css" }); return res.end(ckCss); }
  res.writeHead(200, { "content-type": "text/html" });
  res.end(`<!doctype html><html lang="en"><head><link rel="stylesheet" href="/ckeditor5.css"><style>body{margin:20px;font:16px sans-serif}.ck-editor__editable{min-height:320px}</style><script src="/harness.js"></script></head><body><div id="host"></div></body></html>`);
}).listen(0);
const address = `http://localhost:${server.address().port}`;

const start = (tab, { uploadMode = "data", readOnly = false } = {}) => tab.evaluate(async ({ uploadMode, readOnly }) => {
  if (window.ed) { await window.ed.destroy(); window.ed = null; }
  const host = document.getElementById("host");
  host.innerHTML = '<div id="ed"></div>';
  window.uploads = [];
  window.adapterUploads = [];
  window.errors = [];

  const c = document.createElement("canvas"); c.width = 600; c.height = 400;
  const x = c.getContext("2d"); x.fillStyle = "#2563eb"; x.fillRect(0, 0, 600, 400); x.fillStyle = "#facc15"; x.fillRect(0, 0, 200, 400);
  const src = c.toDataURL("image/png");

  const { ClassicEditor, Essentials, Paragraph, Bold, Italic, Undo, Image, ImageToolbar, ImageBlock, ImageInline, FileRepository, ImageEditor } = window.CK;
  const opts = { onError: (e) => window.errors.push(e.message) };
  if (uploadMode === "custom") {
    opts.upload = async (file) => {
      window.uploads.push([file.name, file.type, file.size]);
      return await new Promise((resolve) => {
        const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(file);
      });
    };
  }

  const ed = await ClassicEditor.create(document.getElementById("ed"), {
    licenseKey: "GPL",
    plugins: [Essentials, Paragraph, Bold, Italic, Undo, Image, ImageBlock, ImageInline, ImageToolbar, FileRepository, ImageEditor],
    toolbar: ["undo", "redo", "|", "bold", "italic", "editImage"],
    image: { toolbar: ["editImage"] },
    imageEditor: opts,
    initialData: `<p>Before</p><figure class="image"><img src="${src}" alt="Demo"></figure><p>After</p>`,
  });
  if (uploadMode === "adapter") {
    ed.plugins.get("FileRepository").createUploadAdapter = (loader) => ({
      async upload() {
        const file = await loader.file;
        window.adapterUploads.push([file.name, file.type, file.size]);
        const url = await new Promise((resolve) => {
          const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(file);
        });
        return { default: url };
      },
      abort() {},
    });
  }
  if (readOnly) ed.enableReadOnlyMode("test");
  window.ed = ed;
  window.imgSize = async () => {
    const img = ed.editing.view.getDomRoot().querySelector("img");
    const res = await fetch(img.src);
    const bmp = await createImageBitmap(await res.blob());
    return { w: bmp.width, h: bmp.height };
  };
}, { uploadMode, readOnly });

const dialog = (tab) => tab.getByRole("dialog");
const ready = async (tab) => { await dialog(tab).waitFor(); await tab.waitForTimeout(250); };
const press = async (tab, name) => {
  const button = dialog(tab).getByRole("button", { name, exact: true }).first();
  if (name === "Crop 1:1" && !(await button.isVisible())) await press(tab, "Crop");
  await button.click();
};
const closed = (tab) => dialog(tab).waitFor({ state: "detached" });

const tests = {
  "clicking image shows balloon Edit image button, Done updates image with custom upload in one undo step": async (tab) => {
    await start(tab, { uploadMode: "custom" });
    await tab.locator(".ck-content img").click();
    const balloonBtn = tab.locator(".ck-balloon-panel button", { hasText: "Edit image" }).first();
    await balloonBtn.waitFor({ state: "visible" });
    await balloonBtn.click();
    await ready(tab);
    await press(tab, "Crop 1:1");
    await press(tab, "Done");
    await closed(tab);
    await tab.waitForTimeout(200);
    const after = await tab.evaluate(async () => ({ s: await window.imgSize(), uploads: window.uploads }));
    assert.deepEqual([after.s.w, after.s.h], [400, 400]);
    assert.equal(after.uploads.length, 1);
    assert.equal(after.uploads[0][1], "image/png");
    await tab.evaluate(() => window.ed.execute("undo"));
    await tab.waitForTimeout(150);
    const undone = await tab.evaluate(() => window.imgSize());
    assert.deepEqual([undone.w, undone.h], [600, 400]);
  },
  "uses CKEditor 5 FileRepository upload adapter automatically when upload option is omitted": async (tab) => {
    await start(tab, { uploadMode: "adapter" });
    await tab.locator(".ck-content img").dblclick();
    await ready(tab);
    await press(tab, "Crop 1:1");
    await press(tab, "Done");
    await closed(tab);
    await tab.waitForTimeout(200);
    const after = await tab.evaluate(async () => ({ s: await window.imgSize(), adapterUploads: window.adapterUploads }));
    assert.deepEqual([after.s.w, after.s.h], [400, 400]);
    assert.equal(after.adapterUploads.length, 1);
  },
  "re-opening keeps original until redaction clears it": async (tab) => {
    await start(tab);
    await tab.locator(".ck-content img").dblclick(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await closed(tab);
    assert.equal((await tab.evaluate(() => window.imgSize())).w, 400);
    await tab.locator(".ck-content img").dblclick(); await ready(tab); await press(tab, "Redact");
    const box = await dialog(tab).getByRole("application").boundingBox();
    await tab.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
    await tab.mouse.down();
    await tab.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 5 });
    await tab.mouse.up();
    await press(tab, "Done"); await closed(tab);
    await tab.locator(".ck-content img").dblclick(); await ready(tab);
    assert.equal(await dialog(tab).getByRole("button", { name: "Undo", exact: true }).isDisabled(), true);
    await press(tab, "Cancel"); await closed(tab);
  },
  "editImage command respects selection and readOnly mode": async (tab) => {
    await start(tab);
    // Initially paragraph is selected, command is disabled
    assert.equal(await tab.evaluate(() => window.ed.commands.get("editImage").isEnabled), false);
    await tab.locator(".ck-content img").click();
    assert.equal(await tab.evaluate(() => window.ed.commands.get("editImage").isEnabled), true);
    await tab.evaluate(() => window.ed.execute("editImage"));
    await ready(tab); await press(tab, "Cancel"); await closed(tab);
    await start(tab, { readOnly: true });
    await tab.locator(".ck-content img").click();
    assert.equal(await tab.evaluate(() => window.ed.commands.get("editImage").isEnabled), false);
    await tab.evaluate(() => window.ed.execute("editImage"));
    await tab.waitForTimeout(250);
    assert.equal(await dialog(tab).count(), 0);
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
