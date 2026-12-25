// Runs lexical-image-editor inside @lexical/react with HistoryPlugin across Chromium and WebKit.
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
      import React, { useEffect } from "react";
      import { createRoot } from "react-dom/client";
      import { $createParagraphNode, $createTextNode, $getRoot, UNDO_COMMAND } from "lexical";
      import { LexicalComposer } from "@lexical/react/LexicalComposer";
      import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
      import { ContentEditable } from "@lexical/react/LexicalContentEditable";
      import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
      import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
      import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
      import { EditableImageNode, $createEditableImageNode, ImageEditorPlugin, EDIT_IMAGE_COMMAND } from "./dist/react.js";
      window.LX = {
        React, createRoot, $createParagraphNode, $createTextNode, $getRoot, UNDO_COMMAND,
        LexicalComposer, RichTextPlugin, ContentEditable, HistoryPlugin, LexicalErrorBoundary,
        useLexicalComposerContext, EditableImageNode, $createEditableImageNode, ImageEditorPlugin, EDIT_IMAGE_COMMAND
      };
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
  res.end(`<!doctype html><html lang="en"><head><style>body{margin:20px;font:16px sans-serif}.ed{min-height:260px;border:1px solid #cbd5e1;padding:16px;border-radius:8px;outline:none}</style><script src="/harness.js"></script></head><body><div id="host"></div></body></html>`);
}).listen(0);
const address = `http://localhost:${server.address().port}`;

const start = (tab, { uploadMode = "data", readOnly = false } = {}) => tab.evaluate(async ({ uploadMode, readOnly }) => {
  if (window.reactRoot) { window.reactRoot.unmount(); window.reactRoot = null; }
  const host = document.getElementById("host");
  host.innerHTML = '<div id="app"></div>';
  window.uploads = [];
  window.errors = [];

  const c = document.createElement("canvas"); c.width = 600; c.height = 400;
  const x = c.getContext("2d"); x.fillStyle = "#2563eb"; x.fillRect(0, 0, 600, 400); x.fillStyle = "#facc15"; x.fillRect(0, 0, 200, 400);
  const src = c.toDataURL("image/png");

  const {
    React, createRoot, $createParagraphNode, $createTextNode, $getRoot,
    LexicalComposer, RichTextPlugin, ContentEditable, HistoryPlugin, LexicalErrorBoundary,
    useLexicalComposerContext, EditableImageNode, $createEditableImageNode, ImageEditorPlugin
  } = window.LX;

  function Seed() {
    const [editor] = useLexicalComposerContext();
    React.useEffect(() => {
      window.ed = editor;
      editor.update(() => {
        const root = $getRoot();
        root.clear();
        const p1 = $createParagraphNode(); p1.append($createTextNode("Before"));
        const p2 = $createParagraphNode();
        const imgNode = $createEditableImageNode({ src, altText: "Demo", width: 300, height: 200 });
        window.imgKey = imgNode.getKey();
        p2.append(imgNode);
        const p3 = $createParagraphNode(); p3.append($createTextNode("After"));
        root.append(p1, p2, p3);
      }, { discrete: true });
      if (readOnly) editor.setEditable(false);
    }, [editor]);
    return null;
  }

  const pluginProps = { onError: (e) => window.errors.push(e.message) };
  if (uploadMode === "custom") {
    pluginProps.upload = async (file) => {
      window.uploads.push([file.name, file.type, file.size]);
      return await new Promise((resolve) => {
        const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(file);
      });
    };
  }

  function App() {
    return React.createElement(
      LexicalComposer,
      { initialConfig: { namespace: "test", nodes: [EditableImageNode], editable: !readOnly, onError: (e) => { throw e; } } },
      React.createElement(RichTextPlugin, {
        contentEditable: React.createElement(ContentEditable, { className: "ed" }),
        placeholder: null,
        ErrorBoundary: LexicalErrorBoundary,
      }),
      React.createElement(HistoryPlugin),
      React.createElement(Seed),
      React.createElement(ImageEditorPlugin, pluginProps),
    );
  }

  const root = createRoot(document.getElementById("app"));
  window.reactRoot = root;
  root.render(React.createElement(App));
  await new Promise((r) => setTimeout(r, 150));

  window.imgSize = async () => {
    const img = document.querySelector(".ed img[alt='Demo']");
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
  "hovering image shows Edit image button, Done updates image & proportional height with custom upload in one undo step": async (tab) => {
    await start(tab, { uploadMode: "custom" });
    await tab.locator(".ed img[alt='Demo']").hover();
    const editBtn = tab.locator(".lexical-edit-image-btn");
    await editBtn.waitFor({ state: "visible" });
    await editBtn.click();
    await ready(tab);
    await press(tab, "Crop 1:1");
    await press(tab, "Done");
    await closed(tab);
    await tab.waitForTimeout(200);
    const after = await tab.evaluate(async () => ({ s: await window.imgSize(), uploads: window.uploads }));
    assert.deepEqual([after.s.w, after.s.h], [400, 400]);
    assert.deepEqual([after.s.attrW, after.s.attrH], ["300", "300"]);
    assert.equal(after.uploads.length, 1);
    assert.equal(after.uploads[0][1], "image/png");
    await tab.evaluate(() => window.ed.dispatchCommand(window.LX.UNDO_COMMAND, undefined));
    await tab.waitForTimeout(150);
    const undone = await tab.evaluate(() => window.imgSize());
    assert.deepEqual([undone.w, undone.h], [600, 400]);
    assert.deepEqual([undone.attrW, undone.attrH], ["300", "200"]);
  },
  "double-click opens editor and Cancel leaves image untouched": async (tab) => {
    await start(tab);
    await tab.locator(".ed img[alt='Demo']").dblclick();
    await ready(tab);
    await press(tab, "Crop 1:1");
    await press(tab, "Cancel");
    await closed(tab);
    const s = await tab.evaluate(() => window.imgSize());
    assert.deepEqual([s.w, s.h], [600, 400]);
  },
  "re-opening keeps original until redaction clears it": async (tab) => {
    await start(tab);
    await tab.locator(".ed img[alt='Demo']").dblclick(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await closed(tab);
    assert.equal((await tab.evaluate(() => window.imgSize())).w, 400);
    await tab.locator(".ed img[alt='Demo']").dblclick(); await ready(tab); await press(tab, "Redact");
    const box = await dialog(tab).getByRole("application").boundingBox();
    await tab.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
    await tab.mouse.down();
    await tab.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 5 });
    await tab.mouse.up();
    await press(tab, "Done"); await closed(tab);
    await tab.locator(".ed img[alt='Demo']").dblclick(); await ready(tab);
    assert.equal(await dialog(tab).getByRole("button", { name: "Undo", exact: true }).isDisabled(), true);
    await press(tab, "Cancel"); await closed(tab);
  },
  "EDIT_IMAGE_COMMAND works and readOnly blocks editing": async (tab) => {
    await start(tab);
    await tab.evaluate(() => window.ed.dispatchCommand(window.LX.EDIT_IMAGE_COMMAND, window.imgKey));
    await ready(tab); await press(tab, "Cancel"); await closed(tab);
    await start(tab, { readOnly: true });
    await tab.evaluate(() => window.ed.dispatchCommand(window.LX.EDIT_IMAGE_COMMAND, window.imgKey));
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
