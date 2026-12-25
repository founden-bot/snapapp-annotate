// Runs editorjs-image-editor inside a real @editorjs/editorjs + @editorjs/image instance across Chromium and WebKit.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import * as engines from "playwright";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");

const harness = await build({
  stdin: {
    contents: `
      import EditorJS from "@editorjs/editorjs";
      import ImageTool from "@editorjs/image";
      import SimpleImage from "@editorjs/simple-image";
      import ImageEditorTune from "./dist/index.js";
      window.EJ = { EditorJS, ImageTool, SimpleImage, ImageEditorTune };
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

const server = createServer((req, res) => {
  const path = req.url.split("?")[0];
  if (path === "/harness.js") { res.writeHead(200, { "content-type": "text/javascript" }); return res.end(harnessJs); }
  res.writeHead(200, { "content-type": "text/html" });
  res.end(`<!doctype html><html lang="en"><head><style>body{margin:24px;font:16px sans-serif}#ed{max-width:680px;min-height:320px;border:1px solid #cbd5e1;padding:16px;border-radius:10px}</style><script src="/harness.js"></script></head><body><div id="ed"></div></body></html>`);
}).listen(0);
const address = `http://localhost:${server.address().port}`;

const start = (tab, { tool = "image", uploadMode = "data", readOnly = false } = {}) => tab.evaluate(async ({ tool, uploadMode, readOnly }) => {
  if (window.ed && typeof window.ed.destroy === "function") {
    try { await window.ed.destroy(); } catch {}
    window.ed = null;
  }
  const host = document.getElementById("ed");
  host.innerHTML = "";
  window.uploads = [];
  window.errors = [];

  const c = document.createElement("canvas"); c.width = 600; c.height = 400;
  const x = c.getContext("2d"); x.fillStyle = "#2563eb"; x.fillRect(0, 0, 600, 400); x.fillStyle = "#facc15"; x.fillRect(0, 0, 200, 400);
  const src = c.toDataURL("image/png");

  const { EditorJS, ImageTool, SimpleImage, ImageEditorTune } = window.EJ;
  const tuneConfig = { onError: (e) => window.errors.push(e.message) };
  if (uploadMode === "custom") {
    tuneConfig.upload = async (file) => {
      window.uploads.push([file.name, file.type, file.size]);
      const dataUrl = await new Promise((resolve) => {
        const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(file);
      });
      return { success: 1, file: { url: dataUrl } };
    };
  }

  const imageBlock = tool === "simple"
    ? { type: "simpleImage", data: { url: src, caption: "Simple demo", withBorder: false, withBackground: false, stretched: false } }
    : { type: "image", data: { file: { url: src }, caption: "Demo screenshot", withBorder: false, withBackground: false, stretched: false } };

  const ed = new EditorJS({
    holder: "ed",
    readOnly,
    tools: {
      imageEditor: { class: ImageEditorTune, config: tuneConfig },
      image: {
        class: ImageTool,
        tunes: ["imageEditor"],
        config: { uploader: { uploadByFile: async () => ({ success: 1, file: { url: src } }) } },
      },
      simpleImage: {
        class: SimpleImage,
        tunes: ["imageEditor"],
      },
    },
    data: {
      blocks: [
        { type: "paragraph", data: { text: "Before screenshot" } },
        imageBlock,
        { type: "paragraph", data: { text: "After screenshot" } },
      ],
    },
  });
  await ed.isReady;
  window.ed = ed;
  await new Promise((r) => setTimeout(r, 150));

  window.imgSize = async () => {
    const img = document.querySelector("#ed img");
    const res = await fetch(img.src);
    const bmp = await createImageBitmap(await res.blob());
    const saved = await window.ed.save();
    const blk = saved.blocks.find((b) => b.type === "image" || b.type === "simpleImage");
    const savedUrl = blk?.data?.file?.url || blk?.data?.url || "";
    return { w: bmp.width, h: bmp.height, matchesSaved: savedUrl === img.src, caption: blk?.data?.caption };
  };
}, { tool, uploadMode, readOnly });

const dialog = (tab) => tab.getByRole("dialog");
const ready = async (tab) => { await dialog(tab).waitFor(); await tab.waitForTimeout(250); };
const press = async (tab, name) => {
  const button = dialog(tab).getByRole("button", { name, exact: true }).first();
  if (name === "Crop 1:1" && !(await button.isVisible())) await press(tab, "Crop");
  await button.click();
};
const closed = (tab) => dialog(tab).waitFor({ state: "detached" });

const tests = {
  "hovering @editorjs/image shows pencil button, Done uploads via custom {success,file} callback and updates editor.save()": async (tab) => {
    await start(tab, { tool: "image", uploadMode: "custom" });
    await tab.locator("#ed img").hover();
    const editBtn = tab.locator(".editorjs-edit-image-btn");
    await editBtn.waitFor({ state: "visible" });
    await editBtn.click();
    await ready(tab);
    await press(tab, "Crop 1:1");
    await press(tab, "Done");
    await closed(tab);
    await tab.waitForTimeout(200);
    const after = await tab.evaluate(async () => ({ s: await window.imgSize(), uploads: window.uploads }));
    assert.deepEqual([after.s.w, after.s.h], [400, 400]);
    assert.equal(after.s.matchesSaved, true);
    assert.equal(after.s.caption, "Demo screenshot");
    assert.equal(after.uploads.length, 1);
    assert.equal(after.uploads[0][1], "image/png");
  },
  "works with @editorjs/simple-image via double-click and Cancel leaves image untouched": async (tab) => {
    await start(tab, { tool: "simple" });
    await tab.locator("#ed img").dblclick();
    await ready(tab);
    await press(tab, "Crop 1:1");
    await press(tab, "Cancel");
    await closed(tab);
    const s = await tab.evaluate(() => window.imgSize());
    assert.deepEqual([s.w, s.h], [600, 400]);
    assert.equal(s.caption, "Simple demo");
  },
  "re-opening keeps original until redaction clears it": async (tab) => {
    await start(tab, { tool: "image" });
    await tab.locator("#ed img").dblclick(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await closed(tab);
    await tab.waitForTimeout(150);
    assert.equal((await tab.evaluate(() => window.imgSize())).w, 400);
    await tab.locator("#ed img").dblclick(); await ready(tab); await press(tab, "Redact");
    const box = await dialog(tab).getByRole("application").boundingBox();
    await tab.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
    await tab.mouse.down();
    await tab.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 5 });
    await tab.mouse.up();
    await press(tab, "Done"); await closed(tab);
    await tab.waitForTimeout(150);
    await tab.locator("#ed img").dblclick(); await ready(tab);
    assert.equal(await dialog(tab).getByRole("button", { name: "Undo", exact: true }).isDisabled(), true);
    await press(tab, "Cancel"); await closed(tab);
  },
  "Block Tune menu Edit image opens editor and readOnly blocks editing": async (tab) => {
    await start(tab, { tool: "image" });
    await tab.locator("#ed img").click();
    await tab.locator(".ce-toolbar__settings-btn").click();
    const tuneItem = tab.locator(".ce-popover-item", { hasText: "Edit image" }).first();
    await tuneItem.waitFor({ state: "visible" });
    await tuneItem.click();
    await ready(tab);
    await press(tab, "Cancel");
    await closed(tab);

    await start(tab, { tool: "image", readOnly: true });
    await tab.locator("#ed img").dblclick();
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
