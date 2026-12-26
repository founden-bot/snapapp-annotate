// Runs prosemirror-image-editor with prosemirror-schema-basic and prosemirror-history across Chromium and WebKit.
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
      import { Schema } from "prosemirror-model";
      import { schema as basicSchema } from "prosemirror-schema-basic";
      import { EditorState, NodeSelection } from "prosemirror-state";
      import { EditorView } from "prosemirror-view";
      import { history, undo, redo } from "prosemirror-history";
      import { imageEditor, editImageAt } from "./dist/index.js";

      const imageSpec = {
        ...basicSchema.spec.nodes.get("image"),
        attrs: {
          src: {},
          alt: { default: null },
          title: { default: null },
          width: { default: null },
          height: { default: null },
        },
        toDOM(node) {
          const attrs = { src: node.attrs.src };
          if (node.attrs.alt) attrs.alt = node.attrs.alt;
          if (node.attrs.width) attrs.width = String(node.attrs.width);
          if (node.attrs.height) attrs.height = String(node.attrs.height);
          return ["img", attrs];
        },
      };
      const schema = new Schema({
        nodes: basicSchema.spec.nodes.update("image", imageSpec),
        marks: basicSchema.spec.marks,
      });

      window.PM = { schema, EditorState, NodeSelection, EditorView, history, undo, redo, imageEditor, editImageAt };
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
  const urlPath = req.url.split("?")[0];
  if (urlPath === "/harness.js") { res.writeHead(200, { "content-type": "text/javascript" }); return res.end(harnessJs); }
  res.writeHead(200, { "content-type": "text/html" });
  res.end(`<!doctype html><html lang="en"><head><style>body{margin:20px;font:16px sans-serif}.ProseMirror{min-height:260px;border:1px solid #cbd5e1;padding:16px;border-radius:8px;outline:none}.ProseMirror img{display:block;max-width:100%}</style><script src="/harness.js"></script></head><body><div id="host"></div></body></html>`);
}).listen(0);
const address = `http://localhost:${server.address().port}`;

const start = (tab, { uploadMode = "data", readOnly = false } = {}) => tab.evaluate(async ({ uploadMode, readOnly }) => {
  if (window.pmView) { window.pmView.destroy(); window.pmView = null; }
  const host = document.getElementById("host");
  host.innerHTML = "";
  window.uploads = [];
  window.errors = [];

  const c = document.createElement("canvas"); c.width = 600; c.height = 400;
  const x = c.getContext("2d"); x.fillStyle = "#2563eb"; x.fillRect(0, 0, 600, 400); x.fillStyle = "#facc15"; x.fillRect(0, 0, 200, 400);
  const src = c.toDataURL("image/png");

  const { schema, EditorState, EditorView, history, imageEditor } = window.PM;
  const doc = schema.node("doc", null, [
    schema.node("paragraph", null, [schema.text("Before")]),
    schema.node("paragraph", null, [schema.node("image", { src, alt: "Demo", width: 300, height: 200 })]),
    schema.node("paragraph", null, [schema.text("After")]),
  ]);

  const pluginOpts = { onError: (e) => window.errors.push(e.message) };
  if (uploadMode === "custom") {
    pluginOpts.upload = async (file) => {
      window.uploads.push([file.name, file.type, file.size]);
      return await new Promise((resolve) => {
        const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(file);
      });
    };
  }

  const state = EditorState.create({
    doc,
    plugins: [history(), imageEditor(pluginOpts)],
  });

  const view = new EditorView(host, {
    state,
    editable: () => !readOnly,
  });
  window.pmView = view;

  // Locate exact image node pos
  let imgPos = -1;
  view.state.doc.descendants((node, pos) => {
    if (node.type.name === "image") { imgPos = pos; return false; }
  });
  window.imgPos = imgPos;

  window.imgSize = async () => {
    const img = document.querySelector(".ProseMirror img[alt='Demo']");
    const res = await fetch(img.src);
    const bmp = await createImageBitmap(await res.blob());
    return { w: bmp.width, h: bmp.height, attrW: img.getAttribute("width"), attrH: img.getAttribute("height") };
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
  "hover button opens editor, Done uploads & updates proportional height, undo reverts in one step": async (tab) => {
    await start(tab, { uploadMode: "custom" });
    await tab.locator(".ProseMirror img[alt='Demo']").hover();
    const editBtn = tab.locator(".pm-edit-image-btn");
    await editBtn.waitFor({ state: "visible" });
    await editBtn.click();
    await ready(tab);
    await press(tab, "Crop 1:1");
    await press(tab, "Done");
    await closed(tab);
    await tab.waitForTimeout(150);
    const after = await tab.evaluate(async () => ({ s: await window.imgSize(), uploads: window.uploads }));
    assert.deepEqual([after.s.w, after.s.h], [400, 400]);
    assert.deepEqual([after.s.attrW, after.s.attrH], ["300", "300"]);
    assert.equal(after.uploads.length, 1);
    assert.equal(after.uploads[0][1], "image/png");
    await tab.evaluate(() => window.PM.undo(window.pmView.state, window.pmView.dispatch));
    await tab.waitForTimeout(150);
    const undone = await tab.evaluate(() => window.imgSize());
    assert.deepEqual([undone.w, undone.h], [600, 400]);
    assert.deepEqual([undone.attrW, undone.attrH], ["300", "200"]);
  },
  "double-click opens editor and Cancel leaves image untouched": async (tab) => {
    await start(tab);
    await tab.locator(".ProseMirror img[alt='Demo']").dblclick();
    await ready(tab);
    await press(tab, "Crop 1:1");
    await press(tab, "Cancel");
    await closed(tab);
    const s = await tab.evaluate(() => window.imgSize());
    assert.deepEqual([s.w, s.h], [600, 400]);
  },
  "re-opening keeps original until redaction clears it": async (tab) => {
    await start(tab);
    await tab.locator(".ProseMirror img[alt='Demo']").dblclick(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await closed(tab);
    assert.equal((await tab.evaluate(() => window.imgSize())).w, 400);
    await tab.locator(".ProseMirror img[alt='Demo']").dblclick(); await ready(tab); await press(tab, "Redact");
    const box = await dialog(tab).getByRole("application").boundingBox();
    await tab.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
    await tab.mouse.down();
    await tab.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 5 });
    await tab.mouse.up();
    await press(tab, "Done"); await closed(tab);
    await tab.locator(".ProseMirror img[alt='Demo']").dblclick(); await ready(tab);
    assert.equal(await dialog(tab).getByRole("button", { name: "Undo", exact: true }).isDisabled(), true);
    await press(tab, "Cancel"); await closed(tab);
  },
  "editImageAt works programmatically and readOnly blocks editing": async (tab) => {
    await start(tab);
    const opened = await tab.evaluate(() => window.PM.editImageAt(window.pmView, window.imgPos));
    assert.equal(opened, true);
    await ready(tab); await press(tab, "Cancel"); await closed(tab);
    await start(tab, { readOnly: true });
    const blocked = await tab.evaluate(() => window.PM.editImageAt(window.pmView, window.imgPos));
    assert.equal(blocked, false);
    await tab.waitForTimeout(200);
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
