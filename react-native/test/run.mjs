// Runs the built component in browser engines, in the size of a phone and with a finger: `npm test`, or `npm test -- webkit`.
// React Native itself and its WebView are small stand-ins here (an iframe is the WebView); the real ones run in test/phone (see .github/workflows/react-native.yml).
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import * as playwright from "playwright";

const here = join(dirname(fileURLToPath(import.meta.url)), ".."), shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const native = `
  import React, { forwardRef, useImperativeHandle, useRef, useEffect, createElement as h } from "react";
  const flat = (s) => Array.isArray(s) ? Object.assign({}, ...s.map(flat)) : s || {};
  const css = (s) => ({ display: "flex", flexDirection: "column", minHeight: 0, ...flat(s) });
  export const View = ({ style, children }) => h("div", { style: css(style) }, children);
  export const KeyboardAvoidingView = View;
  export const Modal = ({ visible, children, onRequestClose }) => { window.pressBack = onRequestClose; return visible ? h("div", { role: "dialog", style: { position: "fixed", inset: 0, display: "flex", flexDirection: "column", background: "#fff" } }, children) : null; };
  export const Linking = { openURL: async (url) => { window.opened = url; } };
  export const StyleSheet = { create: (s) => s };
  export const useColorScheme = () => window.scheme ?? "light";
  export const SafeAreaProvider = ({ children }) => children;
  export const useSafeAreaInsets = () => ({ top: 47, bottom: 34, left: 0, right: 0 });
  export const WebView = forwardRef(function WebView({ source, onMessage, onShouldStartLoadWithRequest, onContentProcessDidTerminate, style }, ref) {
    const frame = useRef(null);
    useImperativeHandle(ref, () => ({ injectJavaScript(code) { const d = frame.current.contentDocument, s = d.createElement("script"); s.textContent = code; d.head.append(s); s.remove(); } }), []);
    window.hear = (data) => onMessage({ nativeEvent: { data } });
    useEffect(() => {
      const w = frame.current;
      window.web = { end: onContentProcessDidTerminate, ask: onShouldStartLoadWithRequest, frame: w };
    });
    return h("iframe", { ref: frame, title: "editor", style: { border: 0, ...css(style) }, srcDoc: source.html.replace("<script>", "<script>window.ReactNativeWebView={postMessage:(text)=>parent.hear(text)};</script><script>") });
  });
`;
const app = `
  import React, { useState, useRef } from "react";
  import { createRoot } from "react-dom/client";
  import { ImageMarkup, useImageMarkup } from "which";
  window.log = [];
  function Hooked() { const [markup, editor] = useImageMarkup(window.defaults); window.markup = markup; return editor; }
  function Inline() {
    const [props, setProps] = useState(null), ref = useRef(null);
    window.setProps = setProps; window.handle = ref;
    return props && React.createElement("div", { style: { position: "fixed", inset: 0, display: "flex", flexDirection: "column" } }, React.createElement(ImageMarkup, { ref, ...props }));
  }
  createRoot(document.getElementById("root")).render(React.createElement(React.Fragment, null, React.createElement(Hooked), React.createElement(Inline)));
`;
const bundle = async (entry) => (await build({
  stdin: { contents: app, resolveDir: here, loader: "jsx" }, bundle: true, write: false, format: "iife", define: { "process.env.NODE_ENV": '"development"' },
  plugins: [{ name: "stand-ins", setup(b) {
    b.onResolve({ filter: /^which$/ }, () => ({ path: join(here, "dist", entry) }));
    b.onResolve({ filter: /^react-native(-webview|-safe-area-context)?$/ }, () => ({ path: "native", namespace: "native" }));
    b.onLoad({ filter: /.*/, namespace: "native" }, () => ({ contents: native, loader: "jsx", resolveDir: here }));
  } }],
})).outputFiles[0].text;
const scripts = { "/native.js": await bundle("index.js"), "/web.js": await bundle("index.web.js") };
const server = createServer((request, response) => {
  if (scripts[request.url]) { response.writeHead(200, { "content-type": "text/javascript" }); return response.end(scripts[request.url]); }
  if (request.url === "/gone.jpg") { response.writeHead(404); return response.end(); }
  response.writeHead(200, { "content-type": "text/html" });
  response.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><div id="root"></div><script src="${request.url === "/web" ? "/web.js" : "/native.js"}"></script></body></html>`);
}).listen(0);
const address = `http://localhost:${server.address().port}`;

/** A photo with a colour in each quarter, so a crop or a turn shows. */
const photo = (page, type = "image/jpeg", width = 1200, height = 1600) => page.evaluate(([type, width, height]) => {
  const canvas = document.createElement("canvas"), c = canvas.getContext("2d");
  canvas.width = width; canvas.height = height;
  [["#1f6feb", 0, 0], ["#2da44e", 1, 0], ["#f5c518", 0, 1], ["#8250df", 1, 1]].forEach(([color, x, y]) => { c.fillStyle = color; c.fillRect((x * width) / 2, (y * height) / 2, width / 2, height / 2); });
  return canvas.toDataURL(type, 0.9);
}, [type, width, height]);
const look = (page, uri) => page.evaluate(async (uri) => {
  const image = new Image(); image.src = uri; await image.decode();
  const canvas = document.createElement("canvas"); canvas.width = image.width; canvas.height = image.height;
  const c = canvas.getContext("2d"); c.drawImage(image, 0, 0);
  const { data } = c.getImageData(0, 0, canvas.width, canvas.height); let red = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] > 200 && data[i + 1] < 90 && data[i + 2] < 90) red += 1;
  return { width: image.width, height: image.height, red, first: [...data.slice(0, 3)] };
}, uri);

const wanted = process.argv.slice(2), engines = ["chromium", "webkit"].filter((name) => !wanted.length || wanted.includes(name));
let failed = 0;
for (const name of engines) {
  const browser = await playwright[name].launch(), lines = [];
  for (const kind of ["native", "web"]) {
    const inside = (page) => (kind === "native" ? page.frameLocator("iframe") : page);
    const button = (page, label) => inside(page).getByRole("button", { name: label, exact: true }).first();
    /** One finger over the stage, from and to in shares of it. */
    const drag = async (page, [x1, y1], [x2, y2]) => {
      const box = await inside(page).locator(".stage").first().boundingBox(), at = (x, y) => [box.x + box.width * x, box.y + box.height * y];
      await page.mouse.move(...at(x1, y1)); await page.mouse.down(); await page.mouse.move(...at(x2, y2), { steps: 6 }); await page.mouse.up();
    };
    /** Starts the hook's editor; `window.answer` has what it came to. */
    const start = async (page, image, options = {}) => {
      await page.evaluate(([image, options]) => { window.answer = undefined; window.markup(image, options).then((result) => { window.answer = { result }; }, (error) => { window.answer = { error: error.message }; }); }, [image, options]);
    };
    const open = async (page, ...rest) => { await start(page, ...rest); await button(page, "Arrow").waitFor(); await page.waitForTimeout(250); };
    const answer = async (page) => { await page.waitForFunction(() => window.answer); return page.evaluate(() => window.answer); };
    const tests = {
      "a license takes the mark away, a forged one does not": async (page) => {
        const mark = inside(page).locator("a.mark"), forged = `SA1.${Buffer.from(JSON.stringify({ id: "x", plan: "studio", at: "2026-12-24" })).toString("base64url")}.${Buffer.alloc(64, 7).toString("base64url")}`;
        await open(page, await photo(page), { licenseKey: forged }); assert.equal(await mark.count(), 1);
        await button(page, "Cancel").click(); await answer(page);
        if (process.env.LICENSE_KEY) { await open(page, await photo(page), { licenseKey: process.env.LICENSE_KEY }); assert.equal(await mark.count(), 0); }
      },
      "a drawn arrow is in the picture, a photo stays a JPEG of its own size": async (page) => {
        await open(page, await photo(page));
        await drag(page, [0.3, 0.35], [0.7, 0.6]);
        if (shots) await page.screenshot({ path: join(shots, `${name}-${kind}-arrow.png`) });
        await button(page, "Done").click();
        const { result } = await answer(page), seen = await look(page, result.uri);
        assert.equal(result.type, "image/jpeg");
        assert.deepEqual([result.width, result.height, seen.width, seen.height], [1200, 1600, 1200, 1600]);
        assert.equal(result.uri, `data:image/jpeg;base64,${result.base64}`);
        assert.deepEqual(result.state.shapes.map((shape) => shape.kind), ["arrow"]);
        assert.ok(seen.red > 2000, `red pixels: ${seen.red}`);
        assert.equal(await page.getByRole("dialog").count(), 0);
      },
      "a PNG stays a PNG, base64 works, and a big picture arrives whole": async (page) => {
        const uri = await page.evaluate(() => { const canvas = document.createElement("canvas"), c = canvas.getContext("2d"); canvas.width = 1500; canvas.height = 1000; const noise = c.createImageData(1500, 1000); let seed = 7; for (let i = 0; i < noise.data.length; i += 1) { seed = (seed * 48271) % 2147483647; noise.data[i] = i % 4 === 3 ? 255 : seed % 256; } c.putImageData(noise, 0, 0); return canvas.toDataURL("image/png"); });
        assert.ok(uri.length > 1_100_000, `more than two parts are wanted, this is ${uri.length}`);
        await open(page, { base64: uri.slice(uri.indexOf(",") + 1) });
        await button(page, "Done").click();
        const { result } = await answer(page);
        assert.equal(result.type, "image/png");
        assert.deepEqual([result.width, result.height], [1500, 1000]);
        const same = await page.evaluate(async ([a, b]) => { const read = async (uri) => { const image = new Image(); image.src = uri; await image.decode(); const canvas = document.createElement("canvas"); canvas.width = image.width; canvas.height = image.height; const c = canvas.getContext("2d"); c.drawImage(image, 0, 0); return c.getImageData(0, 0, canvas.width, canvas.height).data; }; const x = await read(a), y = await read(b); return x.every((value, i) => value === y[i]); }, [uri, result.uri]);
        assert.ok(same, "every pixel is the same");
      },
      "the file for an upload has the bytes of the picture": async (page) => {
        const uri = await photo(page);
        await page.evaluate((uri) => { window.answer = undefined; window.markup(uri).then(async ({ file, base64 }) => {
          const bytes = new Uint8Array(await file.arrayBuffer()), right = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
          window.answer = { real: file instanceof File, name: file.name, type: file.type, size: file.size, listed: Object.keys(file), same: bytes.length === right.length && right.every((value, at) => value === bytes[at]), length: right.length, also: "bytes" in file ? (await file.bytes()).length : right.length };
        }); }, uri);
        await button(page, "Arrow").waitFor(); await page.waitForTimeout(250);
        await button(page, "Done").click();
        const { real, name, type, size, listed, same, length, also } = await answer(page);
        assert.deepEqual([name, type, size, same, also], ["photo.jpg", "image/jpeg", length, true, length]);
        // React Native copies the listed ones over to the phone's side: a function among them would stop it.
        assert.deepEqual([real, listed], kind === "web" ? [true, []] : [false, ["uri", "name", "type"]]);
      },
      "Cancel answers null": async (page) => {
        await open(page, await photo(page));
        await button(page, "Cancel").click();
        assert.deepEqual(await answer(page), { result: null });
      },
      "a failed upload keeps the editor and the drawing, the second try goes through": async (page) => {
        const uri = await photo(page);
        await page.evaluate((uri) => { window.tries = 0; window.answer = undefined; window.markup(uri, { onDone: async () => { window.tries += 1; if (window.tries === 1) throw new Error("Upload failed: 503"); } }).then((result) => { window.answer = { result }; }, (error) => { window.answer = { error: error.message }; }); }, uri);
        await button(page, "Arrow").waitFor(); await page.waitForTimeout(250);
        await drag(page, [0.3, 0.35], [0.7, 0.6]);
        await button(page, "Done").click();
        await inside(page).locator(".note").first().waitFor({ state: "visible" });
        assert.equal(await page.evaluate(() => window.answer), undefined);
        await button(page, "Done").click();
        const { result } = await answer(page);
        assert.equal(await page.evaluate(() => window.tries), 2);
        assert.equal(result.state.shapes.length, 1);
      },
      "options reach the editor: tools, one shape for every picture, size, language, colours of its own": async (page) => {
        await start(page, await photo(page), { tools: ["crop", "redact"], cropRatio: "1:1", output: { type: "image/jpeg", maxWidth: 512 }, language: "de", look: { accent: "rgb(124, 58, 237)" } });
        const done = button(page, "Fertig");
        await done.waitFor(); await page.waitForTimeout(250);
        assert.equal(await done.evaluate((node) => getComputedStyle(node).backgroundColor), "rgb(124, 58, 237)");
        assert.equal(await inside(page).getByRole("button", { name: "Pfeil" }).count(), 0);
        await done.click();
        const { result } = await answer(page);
        assert.deepEqual([result.width, result.height, result.type], [512, 512, "image/jpeg"]);
      },
      "drawings can be changed later": async (page) => {
        const uri = await photo(page);
        await open(page, uri);
        await drag(page, [0.3, 0.35], [0.7, 0.6]);
        await button(page, "Done").click();
        const { result } = await answer(page);
        await open(page, uri, { state: result.state });
        await button(page, "Box").click();
        await drag(page, [0.2, 0.3], [0.5, 0.5]);
        await button(page, "Done").click();
        assert.deepEqual((await answer(page)).result.state.shapes.map((shape) => shape.kind), ["arrow", "box"]);
      },
      "a picture that is not there is an error with its address": async (page) => {
        await start(page, `${address}/gone.jpg`);
        assert.match((await answer(page)).error, /could not be read: http:.*gone\.jpg/);
        assert.equal(await page.getByRole("dialog").count(), 0);
      },
      "inside a screen: onChange, the handle, and onDone": async (page) => {
        const uri = await photo(page);
        await page.evaluate((uri) => window.setProps({ image: { uri }, cancelButton: false, doneButton: false, onChange: (state) => window.log.push(state.shapes.length), onDone: (result) => { window.answer = { result }; } }), uri);
        await button(page, "Arrow").waitFor(); await page.waitForTimeout(250);
        await drag(page, [0.3, 0.35], [0.7, 0.6]);
        await page.evaluate(() => window.handle.current.undo());
        await page.waitForFunction(() => window.log.at(-1) === 0);
        await page.evaluate(() => window.handle.current.redo());
        await page.waitForFunction(() => window.log.at(-1) === 1);
        await page.evaluate(() => window.handle.current.done());
        assert.equal((await answer(page)).result.state.shapes.length, 1);
      },
      ...(kind === "native" ? {
        "Android's back button answers null": async (page) => {
          await open(page, await photo(page));
          await page.evaluate(() => window.pressBack());
          assert.deepEqual(await answer(page), { result: null });
        },
        "when the phone ends the WebView, the editor comes back with what was drawn": async (page) => {
          await open(page, await photo(page));
          await drag(page, [0.3, 0.35], [0.7, 0.6]);
          await page.waitForTimeout(100);
          await page.evaluate(() => window.web.end());
          await page.waitForTimeout(400);
          await button(page, "Arrow").waitFor(); await page.waitForTimeout(250);
          await button(page, "Done").click();
          assert.equal((await answer(page)).result.state.shapes.length, 1);
        },
        "the page goes nowhere: links open in the phone's browser": async (page) => {
          await open(page, await photo(page));
          assert.deepEqual(await page.evaluate(() => [window.web.ask({ url: "https://image-markup.invalid/" }), window.web.ask({ url: "about:blank" }), window.web.ask({ url: "https://snapapp.im/annotate" }), window.opened, window.web.ask({ url: "javascript:1" })]), [true, true, false, "https://snapapp.im/annotate", false]);
        },
        "nothing is asked of the network, and dark follows the phone": async (page) => {
          const asked = [], uri = await photo(page);
          page.on("request", (request) => { if (!/^(blob|data|about):/.test(request.url())) asked.push(request.url()); });
          await page.evaluate(() => { window.scheme = "dark"; window.setProps(null); });
          await open(page, uri);
          if (shots) await page.screenshot({ path: join(shots, `${name}-${kind}-dark.png`) });
          assert.ok(await inside(page).locator(".root.dark").count(), "dark");
          assert.deepEqual(asked, []);
        },
      } : {}),
    };
    await Promise.all(Object.entries(tests).map(async ([title, work], index) => {
      await new Promise((resolve) => setTimeout(resolve, index * 60));
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, locale: "en-US" }), page = await context.newPage(), wrong = [], started = Date.now();
      page.setDefaultTimeout(20_000);
      page.on("pageerror", (error) => wrong.push(String(error)));
      page.on("console", (message) => { if (message.type() === "error" && !/favicon|404|Upload failed/.test(message.text() + message.location().url)) wrong.push(message.text()); });
      try {
        await page.goto(address + (kind === "web" ? "/web" : "/"));
        await page.waitForFunction(() => window.markup && window.setProps);
        await work(page);
        assert.deepEqual(wrong, [], "the page reported an error");
        lines.push(`  ok   ${kind}: ${title} (${Date.now() - started} ms)`);
      } catch (error) { failed += 1; lines.push(`  FAIL ${kind}: ${title}\n       ${String(error.stack ?? error).split("\n").slice(0, 7).join("\n       ")}${wrong.length ? `\n       page: ${wrong.slice(0, 3).join(" | ")}` : ""}`); }
      await context.close();
    }));
  }
  await browser.close();
  console.log(`${name}\n${lines.join("\n")}`);
}
server.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
