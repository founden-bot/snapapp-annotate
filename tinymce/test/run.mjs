// Runs tinymce-image-editor inside TinyMCE 8 across Chromium, WebKit, and Firefox: `npm test`, or `npm test -- chromium`.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as engines from "playwright";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const tinyDir = join(here, "node_modules/tinymce");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff": "font/woff", ".woff2": "font/woff2", ".svg": "image/svg+xml" };

const server = createServer((req, res) => {
  const path = req.url.split("?")[0];
  if (path === "/plugin.js") {
    res.writeHead(200, { "content-type": "text/javascript" });
    return res.end(readFileSync(join(here, "dist/tinymce-image-editor.min.js")));
  }
  if (path.startsWith("/tinymce/")) {
    const file = join(tinyDir, path.slice("/tinymce/".length));
    try {
      res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
      return res.end(readFileSync(file));
    } catch {
      res.writeHead(404); return res.end("not found");
    }
  }
  res.writeHead(200, { "content-type": "text/html" });
  res.end(`<!doctype html><html lang="en"><head><style>body{margin:20px;font:16px sans-serif}</style><script src="/tinymce/tinymce.min.js"></script><script src="/plugin.js"></script></head><body><textarea id="ed"></textarea></body></html>`);
}).listen(0);
const address = `http://localhost:${server.address().port}`;

const start = (tab, { uploadMode = "data", readOnly = false } = {}) => tab.evaluate(async ({ uploadMode, readOnly }) => {
  tinymce.remove();
  window.uploads = [];
  window.errors = [];
  const c = document.createElement("canvas"); c.width = 600; c.height = 400;
  const x = c.getContext("2d"); x.fillStyle = "#2563eb"; x.fillRect(0, 0, 600, 400); x.fillStyle = "#facc15"; x.fillRect(0, 0, 200, 400);
  const src = c.toDataURL("image/png");
  const opts = {
    onError: (e) => errors.push(e.message),
  };
  if (uploadMode === "custom") {
    opts.upload = async (file) => {
      uploads.push([file.name, file.type, file.size]);
      return await new Promise((resolve) => {
        const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(file);
      });
    };
  }
  const [ed] = await tinymce.init({
    selector: "#ed",
    license_key: "gpl",
    base_url: "/tinymce",
    suffix: ".min",
    menubar: false,
    statusbar: false,
    plugins: "image imageEditor",
    toolbar: "bold italic | image editimage",
    image_editor: opts,
    readonly: readOnly,
    height: 360,
  });
  window.ed = ed;
  ed.setContent(`<p>Before</p><p><img src="${src}" alt="Demo" width="300" height="200" /></p><p>After</p>`);
  ed.undoManager.clear();
  ed.undoManager.add();
  window.imgSize = async () => {
    const img = ed.getBody().querySelector("img");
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
  "clicking image shows context toolbar Edit image, Done updates image & height in one undo step": async (tab) => {
    await start(tab, { uploadMode: "custom" });
    const frame = tab.frameLocator("iframe.tox-edit-area__iframe");
    await frame.locator("img").click();
    const ctxBtn = tab.locator(".tox-pop button[aria-label='Edit image'], .tox-pop button[title='Edit image']").first();
    await ctxBtn.waitFor({ state: "visible" });
    await ctxBtn.click();
    await ready(tab);
    await press(tab, "Crop 1:1");
    await press(tab, "Done");
    await closed(tab);
    await tab.waitForTimeout(200);
    const after = await tab.evaluate(async () => ({ s: await imgSize(), uploads }));
    assert.deepEqual([after.s.w, after.s.h], [400, 400]);
    assert.deepEqual([after.s.attrW, after.s.attrH], ["300", "300"]);
    assert.equal(after.uploads.length, 1);
    assert.equal(after.uploads[0][1], "image/png");
    // Single undo restores the original 600x400 image
    await tab.evaluate(() => ed.undoManager.undo());
    const undone = await tab.evaluate(() => imgSize());
    assert.deepEqual([undone.w, undone.h], [600, 400]);
    assert.deepEqual([undone.attrW, undone.attrH], ["300", "200"]);
  },
  "double-click opens editor and Cancel leaves image untouched": async (tab) => {
    await start(tab);
    const frame = tab.frameLocator("iframe.tox-edit-area__iframe");
    await frame.locator("img").dblclick();
    await ready(tab);
    await press(tab, "Crop 1:1");
    await press(tab, "Cancel");
    await closed(tab);
    const s = await tab.evaluate(() => imgSize());
    assert.deepEqual([s.w, s.h], [600, 400]);
  },
  "re-opening keeps original until redaction clears it": async (tab) => {
    await start(tab);
    const frame = tab.frameLocator("iframe.tox-edit-area__iframe");
    await frame.locator("img").dblclick(); await ready(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await closed(tab);
    assert.deepEqual((await tab.evaluate(() => imgSize())).w, 400);
    await frame.locator("img").dblclick(); await ready(tab); await press(tab, "Redact");
    const box = await dialog(tab).getByRole("application").boundingBox();
    await tab.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
    await tab.mouse.down();
    await tab.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 5 });
    await tab.mouse.up();
    await press(tab, "Done"); await closed(tab);
    await frame.locator("img").dblclick(); await ready(tab);
    assert.equal(await dialog(tab).getByRole("button", { name: "Undo", exact: true }).isDisabled(), true);
    await press(tab, "Cancel"); await closed(tab);
  },
  "mceEditImage command works, readonly blocks editing": async (tab) => {
    await start(tab);
    await tab.evaluate(() => { ed.selection.select(ed.getBody().querySelector("img")); ed.execCommand("mceEditImage"); });
    await ready(tab); await press(tab, "Cancel"); await closed(tab);
    await start(tab, { readOnly: true });
    await tab.evaluate(() => { ed.selection.select(ed.getBody().querySelector("img")); ed.execCommand("mceEditImage"); });
    await tab.waitForTimeout(300);
    assert.equal(await dialog(tab).count(), 0);
  },
};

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
