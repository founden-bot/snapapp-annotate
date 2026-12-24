// Runs the plugin inside GrapesJS in the three browser engines: `npm test`, or `npm test -- webkit`. SHOTS=folder keeps pictures.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import * as engines from "playwright";

const here = join(dirname(fileURLToPath(import.meta.url)), ".."), read = (file) => readFileSync(join(here, file));
const made = await build({ stdin: { contents: 'import grapesjs from "grapesjs"; import plugin from "./dist/index.js"; Object.assign(window, { grapesjs, plugin });', resolveDir: here }, bundle: true, write: false, format: "iife", logLevel: "error" });
const got = { uploads: [], refuse: false };
const page = (scripts) => `<!doctype html><link rel="stylesheet" href="/grapes.css"><style>body{margin:0}</style><div id="gjs"></div>${scripts}<script>
  const c = document.createElement("canvas"); c.width = 600; c.height = 400; const x = c.getContext("2d"); x.fillStyle = "#2563eb"; x.fillRect(0, 0, 600, 400); x.fillStyle = "#facc15"; x.fillRect(0, 0, 200, 400);
  window.blue = c.toDataURL("image/jpeg", 0.95);
</script>`;
const server = createServer(async (request, response) => {
  const path = request.url.split("?")[0], send = (type, body, status = 200) => { response.writeHead(status, { "content-type": type }); response.end(body); };
  if (path === "/grapes.css") return send("text/css", read("node_modules/grapesjs/dist/css/grapes.min.css"));
  if (path === "/kit.js") return send("text/javascript", made.outputFiles[0].text);
  if (path === "/grapes.js") return send("text/javascript", read("node_modules/grapesjs/dist/grapes.min.js"));
  if (path === "/plugin.js") return send("text/javascript", read("dist/grapesjs-image-editor.min.js"));
  if (path === "/photo.jpg") { const saved = got.photo; return saved ? send("image/jpeg", saved) : send("text/plain", "", 404); }
  if (path === "/keep") { const parts = []; for await (const part of request) parts.push(part); got.photo = Buffer.concat(parts); return send("text/plain", "ok"); }
  if (path === "/upload") {
    const parts = []; for await (const part of request) parts.push(part);
    const body = Buffer.concat(parts); got.uploads.push(/filename="([^"]+)"\r\nContent-Type: (\S+)/.exec(body.toString("latin1")).slice(1));
    return got.refuse ? send("text/plain", "no", 500) : send("application/json", JSON.stringify({ data: [`/files/new-${got.uploads.length}.jpg`] }));
  }
  if (path.startsWith("/files/")) return send("image/jpeg", got.photo);
  send("text/html", page(path === "/tag" ? '<script src="/grapes.js"></script><script src="/plugin.js"></script>' : '<script src="/kit.js"></script>'));
}).listen(0);
const address = `http://localhost:${server.address().port}`;

const start = async (tab, options = {}, config = {}, byName = false) => tab.evaluate(async ([options, config, byName]) => {
  await fetch("/keep", { method: "POST", body: await (await fetch(blue)).blob() });
  window.editor?.destroy(); document.body.insertAdjacentHTML("beforeend", document.querySelector("#gjs") ? "" : '<div id="gjs"></div>');
  if (options.own) options.onApply = (result, component, editor) => { window.applied = [result.blob.type, result.width, component.get("src")]; editor.Modal.close(); };
  window.editor = grapesjs.init({ container: "#gjs", height: "100vh", storageManager: false, telemetry: false, cssIcons: "", components: '<img src="/photo.jpg" srcset="/photo.jpg 2x" style="width:300px"><p>Text</p>', plugins: byName ? ["grapesjs-image-editor"] : [(e) => plugin(e, options)], ...config });
  await new Promise((done) => editor.onReady(done));
  editor.select(editor.getComponents().at(0));
}, [options, config, byName]);
const press = (tab, name) => tab.locator(`.gjs-mdl-content button[aria-label="${name}"], .gjs-mdl-content button:text-is("${name}")`).first().click();
const image = (tab) => tab.evaluate(async () => { const c = editor.getComponents().at(0), src = c.get("src"), i = new Image(); i.src = src; await i.decode(); return { src, width: i.width, height: i.height, html: editor.getHtml(), assets: editor.Assets.getAll().length, kept: Boolean(c.get("image-editor-original")) }; });
const openIt = async (tab) => { await tab.evaluate(() => editor.runCommand("image-editor")); await tab.locator(".gjs-mdl-content canvas").waitFor(); await tab.waitForTimeout(250); };
const closed = (tab) => tab.waitForFunction(() => !editor.Modal.isOpen());

const tests = [
  ["the pencil opens it, a crop goes into the page", async (tab, shot) => {
    await start(tab);
    const item = await tab.evaluate(() => editor.getSelected().get("toolbar")[0]); assert.equal(item.command, "image-editor");
    await tab.locator(".gjs-toolbar-item").first().click(); await tab.locator(".gjs-mdl-content canvas").waitFor(); await tab.waitForTimeout(250);
    await press(tab, "Crop 1:1"); await shot("open"); await press(tab, "Done"); await closed(tab);
    const now = await image(tab);
    assert.ok(now.src.startsWith("data:image/jpeg"), now.src.slice(0, 40)); assert.deepEqual([now.width, now.height, now.assets], [400, 400, 1]);
    assert.ok(!now.html.includes("srcset") && !now.html.includes("image-editor-original"), now.html.slice(0, 200));
    assert.equal(await tab.evaluate(() => editor.getModel().isEditing()), false);
  }],
  ["opened again, it starts from the original", async (tab) => {
    await start(tab); await openIt(tab); await press(tab, "Crop 1:1"); await press(tab, "Done"); await closed(tab);
    await tab.evaluate(async () => { const saved = JSON.parse(JSON.stringify(editor.getProjectData())); editor.loadProjectData(saved); editor.select(editor.getComponents().at(0)); });
    // The crop can be made larger than what the page shows: the whole picture is still there. Alt and the arrow keys size it.
    await openIt(tab); await press(tab, "Crop 1:1"); await press(tab, "Crop 1:1");
    await tab.locator(".gjs-mdl-content canvas").click(); for (let i = 0; i < 12; i += 1) await tab.keyboard.press("Alt+Shift+ArrowRight");
    await press(tab, "Done"); await closed(tab);
    const now = await image(tab); assert.deepEqual([now.width, now.height], [500, 400]);
    // Cancel changes nothing.
    await openIt(tab); await press(tab, "Rotate"); await press(tab, "Cancel"); await closed(tab); assert.equal((await image(tab)).src, now.src);
  }],
  ["what was redacted is not kept beside it", async (tab) => {
    await start(tab); await openIt(tab); await press(tab, "Redact");
    const box = await tab.locator(".gjs-mdl-content canvas").boundingBox();
    await tab.mouse.move(box.x + box.width / 2 - 60, box.y + box.height / 2 - 40); await tab.mouse.down(); await tab.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 40, { steps: 4 }); await tab.mouse.up();
    await press(tab, "Done"); await closed(tab);
    const now = await image(tab); assert.equal(now.kept, false); assert.ok(now.src.startsWith("data:"));
    assert.ok(!(await tab.evaluate(() => JSON.stringify(editor.getProjectData()))).includes("/photo.jpg"), "the project still names the original");
  }],
  ["it goes through the uploader when there is one", async (tab) => {
    got.uploads.length = 0;
    await start(tab, {}, { assetManager: { upload: "/upload" } }); await openIt(tab); await press(tab, "Rotate"); await press(tab, "Done"); await closed(tab);
    assert.equal((await image(tab)).src, "/files/new-1.jpg"); assert.deepEqual(got.uploads, [["photo.jpg", "image/jpeg"]]);
    // A server that refuses: the dialog stays, says so, and a second try works.
    got.refuse = true; await openIt(tab); await press(tab, "Flip"); await press(tab, "Done"); await tab.getByRole("alert").getByText("was not saved").waitFor();
    assert.equal((await image(tab)).src, "/files/new-1.jpg");
    got.refuse = false; await press(tab, "Done"); await closed(tab); assert.equal((await image(tab)).src, "/files/new-3.jpg");
    // An uploader of the site's own, which only adds to the assets.
    await tab.evaluate(() => { window.own = 0; });
    await start(tab); await tab.evaluate(() => { editor.Assets.getConfig().uploadFile = async () => { window.own += 1; editor.Assets.add("/files/own.jpg"); }; });
    await openIt(tab); await press(tab, "Rotate"); await press(tab, "Done"); await closed(tab); assert.equal((await image(tab)).src, "/files/own.jpg"); assert.equal(await tab.evaluate(() => own), 1);
  }, { allow: /500|^no$|gave no address/ }],
  ["a picture that will not open says so", async (tab) => {
    await start(tab, { toolbarIcon: "" }); assert.ok(!(await tab.evaluate(() => editor.getSelected().get("toolbar").some((item) => item.command === "image-editor"))));
    await tab.evaluate(() => editor.getSelected().set("src", "/nothing.jpg")); await tab.evaluate(() => editor.runCommand("image-editor"));
    await tab.getByRole("alert").getByText("cannot be opened").waitFor();
  }, { allow: /./ }],
  ["your own handler, command name and tools", async (tab, shot) => {
    await start(tab, { own: true, commandId: "tui-image-editor", editor: { tools: ["crop"], cropRatio: "4:3", language: "de" } });
    await tab.evaluate(() => editor.runCommand("tui-image-editor")); await tab.locator(".gjs-mdl-content canvas").waitFor(); await tab.waitForTimeout(250); await shot("own"); await press(tab, "Fertig"); await closed(tab);
    assert.deepEqual(await tab.evaluate(() => applied), ["image/jpeg", 533, "/photo.jpg"]);
  }],
  ["from a script tag, by its name", async (tab) => {
    await tab.goto(`${address}/tag`); await start(tab, {}, {}, true); await openIt(tab); await press(tab, "Rotate"); await press(tab, "Done"); await closed(tab);
    const now = await image(tab); assert.deepEqual([now.width, now.height], [400, 600]);
  }],
];

const wanted = process.argv.slice(2);
let failed = 0;
await Promise.all(["chromium", "firefox", "webkit"].filter((name) => !wanted.length || wanted.includes(name)).map(async (name) => {
  const lines = [name];
  let browser;
  try { browser = await engines[name].launch(); await (await browser.newPage()).close(); } catch (error) { failed += 1; console.log(`${name} did not run: ${String(error.message).split("\n")[0]}`); return; }
  for (const [title, work, { allow } = {}] of tests) {
    const tab = await browser.newPage({ viewport: { width: 1200, height: 900 } }), wrong = [];
    tab.setDefaultTimeout(8000);
    tab.on("pageerror", (error) => wrong.push(String(error))); tab.on("console", (line) => { if (line.type() === "error" && !allow?.test(line.text()) && !/favicon/.test(line.location().url)) wrong.push(line.text()); });
    const asked = []; tab.on("request", (request) => { if (!/^(blob|data|about):/.test(request.url()) && !request.url().startsWith(address)) asked.push(request.url()); });
    try {
      await tab.goto(address); await work(tab, (label) => process.env.SHOTS && tab.screenshot({ path: join(process.env.SHOTS, `${name}-${label}.png`) }));
      assert.deepEqual(wrong, [], "the page reported an error"); assert.deepEqual(asked, [], "something was asked of another server");
      lines.push(`  ok   ${title}`);
    } catch (error) { failed += 1; lines.push(`  FAIL ${title}\n       ${String(error.message ?? error).split("\n").slice(0, 6).join("\n       ")}${wrong.length ? `\n       page: ${wrong.slice(0, 3).join(" | ")}` : ""}`); }
    await tab.close();
  }
  await browser.close(); console.log(lines.join("\n"));
}));
server.close();
console.log(failed ? `${failed} FAILED` : "all passed"); process.exitCode = failed ? 1 : 0;
