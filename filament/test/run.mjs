// Presses through the field in a real Filament panel (test/Test.php): node test/run.mjs <address> <chromium|firefox|webkit> <storage folder of the app>
import assert from "node:assert/strict";
import { readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import * as engines from "playwright";

const [address, engine = "chromium", storage] = process.argv.slice(2), page = `${address}/admin/test`;
const json = (name) => JSON.parse(readFileSync(join(storage, "app", `${name}.json`), "utf8"));
const stored = (path) => readFileSync(join(storage, "app/public", path));
/** Width and height of a PNG, or null for anything else. */
const size = (file) => (file.subarray(1, 4).toString() === "PNG" ? [file.readUInt32BE(16), file.readUInt32BE(20)] : null);
const clean = () => { for (const name of ["state", "modal"]) rmSync(join(storage, "app", `${name}.json`), { force: true }); };

const browser = await engines[engine].launch(engine === "chromium" ? { args: ["--mute-audio"], ...(process.env.CHROME && { channel: "chrome" }) } : {});
/** A picture of 600 by 400, a third of it yellow. */
const maker = await browser.newPage();
const picture = async (type = "image/png") => Buffer.from(await maker.evaluate(async (type) => {
  const c = document.createElement("canvas"); c.width = 600; c.height = 400; const x = c.getContext("2d"); x.fillStyle = "#2563eb"; x.fillRect(0, 0, 600, 400); x.fillStyle = "#facc15"; x.fillRect(0, 0, 200, 400);
  const bytes = new Uint8Array(await (await new Promise((done) => c.toBlob(done, type, 0.95))).arrayBuffer()); let text = ""; for (const byte of bytes) text += String.fromCharCode(byte); return btoa(text);
}, type), "base64");
const PNG = await picture(), JPG = await picture("image/jpeg");

const field = (tab, name, form = "form") => tab.locator(`[id="${form}.${name}"], [id$=".${name}"]`).filter({ has: tab.locator(".filepond--root") }).last();
const add = async (tab, name, files, scope) => { await field(tab, name, scope).locator("input[type=file]").setInputFiles(files.map(([file, buffer, mimeType]) => ({ name: file, buffer, mimeType: mimeType ?? "image/png" }))); };
const uploaded = (tab, name, count = 1) => tab.waitForFunction(([name, count]) => { const root = [...document.querySelectorAll(".filepond--root")].filter((root) => (root.closest(".fi-fo-file-upload")?.id ?? "").endsWith(`.${name}`)).pop(), pond = root && FilePond.find(root), files = pond?.getFiles() ?? []; return files.length === count && files.every((file) => file.status === 5 || (file.origin === 3 && file.status === 2)); }, [name, count]);
const dialog = (tab) => tab.locator("dialog[open]");
const press = (tab, name) => dialog(tab).getByRole("button", { name, exact: true }).first().click();
const drag = async (tab) => { const box = await dialog(tab).getByRole("application").boundingBox(); await tab.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4); await tab.mouse.down(); await tab.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 5 }); await tab.mouse.up(); };
const opened = async (tab) => { await dialog(tab).waitFor(); await tab.waitForTimeout(300); };
const closed = (tab) => dialog(tab).waitFor({ state: "detached" });
const pencil = (tab, name) => field(tab, name).getByRole("button", { name: "Mark up" });
const keep = async (tab) => { const before = await tab.evaluate(() => window.saved ?? 0); await tab.locator("#save").click(); await tab.waitForFunction((before) => (window.saved ?? 0) > before, before); return json("state"); };

const tests = {
  "a picture is uploaded, marked and stored": async (tab) => {
    await add(tab, "shot", [["a.png", PNG]]); await uploaded(tab, "shot");
    assert.equal(await pencil(tab, "shot").count(), 1);
    if (process.env.SHOTS) await tab.screenshot({ path: join(process.env.SHOTS, `field-${engine}.png`) });
    await pencil(tab, "shot").click(); await opened(tab); await press(tab, "Crop"); await press(tab, "Crop 1:1"); await press(tab, "Done"); await closed(tab); await uploaded(tab, "shot");
    const state = await keep(tab); assert.match(state.shot, /^shots\/.+\.png$/); assert.deepEqual(size(stored(state.shot)), [400, 400]);
  },
  "a stored picture is opened, and its new version takes its place": async (tab) => {
    await add(tab, "shot", [["a.png", PNG]]); await uploaded(tab, "shot"); const first = (await keep(tab)).shot; assert.deepEqual(size(stored(first)), [600, 400]);
    // A page left while Livewire still talks to its server says so in an error of its own.
    await tab.waitForTimeout(1000); await tab.reload(); await uploaded(tab, "shot"); await pencil(tab, "shot").click(); await opened(tab); await press(tab, "Crop"); await press(tab, "Crop 1:1"); await press(tab, "Done"); await closed(tab); await uploaded(tab, "shot");
    await tab.waitForFunction(() => [...document.querySelectorAll(".filepond--root")].map((root) => FilePond.find(root)).some((pond) => pond.getFiles()[0]?.origin === 1));
    await uploaded(tab, "shot"); const second = (await keep(tab)).shot; assert.equal(typeof second, "string"); assert.notEqual(second, first); assert.deepEqual(size(stored(second)), [400, 400]);
    assert.ok(statSync(join(storage, "app/public", first)), "Filament leaves the old file on the disk, as it does for every upload");
  },
  "one of several: the others stay, and only the tools asked for": async (tab) => {
    for (const [index, file] of [["1.png", PNG], ["2.png", PNG], ["3.png", PNG]].entries()) { await add(tab, "photos", [file]); await uploaded(tab, "photos", index + 1); }
    await field(tab, "photos").locator(".filepond--item").filter({ hasText: "2.png" }).getByRole("button", { name: "Mark up" }).click(); await opened(tab);
    assert.equal(await dialog(tab).getByRole("button", { name: "Arrow", exact: true }).count(), 0); assert.equal(await dialog(tab).getByRole("button", { name: "Box", exact: true }).count(), 1);
    await press(tab, "Crop"); await press(tab, "Crop 1:1"); await press(tab, "Let's keep it"); await closed(tab); await uploaded(tab, "photos", 3);
    const { photos } = await keep(tab); assert.deepEqual(photos.map((path) => size(stored(path)).join("x")).sort(), ["400x400", "600x400", "600x400"]);
  },
  "opened as it is added: canceled it is not added, done it is uploaded once": async (tab) => {
    const uploads = []; tab.on("request", (request) => { if (/upload-file/.test(request.url())) uploads.push(request.url()); });
    await add(tab, "first", [["a.png", PNG]]); await opened(tab); await press(tab, "Cancel"); await closed(tab); await tab.waitForTimeout(500); assert.equal(uploads.length, 0);
    await add(tab, "first", [["a.jpg", JPG, "image/jpeg"]]); await opened(tab); await press(tab, "Redact"); await drag(tab); assert.equal(uploads.length, 0); await press(tab, "Done"); await closed(tab); await uploaded(tab, "first"); assert.equal(uploads.length, 1);
    assert.match((await keep(tab)).first, /\.jpe?g$/);
  },
  "other fields have no pencil": async (tab) => {
    for (const name of ["off", "plain"]) { await add(tab, name, [["a.png", PNG]]); await uploaded(tab, name); assert.equal(await tab.locator(`[id$=".${name}"] .filepond--action-image-editor`).count(), 0, name); }
  },
  "in the window of an action: letters are typed in the picture, and Escape leaves the window open": async (tab) => {
    await tab.getByRole("button", { name: "Report" }).first().click(); const modal = tab.locator(".fi-modal-window").filter({ visible: true }); await modal.getByLabel("Title").fill("Broken");
    await field(tab, "picture").locator("input[type=file]").setInputFiles({ name: "a.png", buffer: PNG, mimeType: "image/png" }); await uploaded(tab, "picture");
    await pencil(tab, "picture").click(); await opened(tab); await press(tab, "Text"); const box = await dialog(tab).getByRole("application").boundingBox(); await tab.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await tab.keyboard.type("Here it is"); assert.equal(await dialog(tab).locator("textarea").inputValue(), "Here it is");
    await tab.keyboard.press("Escape"); await tab.waitForTimeout(200); assert.ok(await modal.isVisible(), "the window is still open"); assert.ok(await dialog(tab).isVisible(), "so is the editor");
    if (process.env.SHOTS) await tab.screenshot({ path: join(process.env.SHOTS, `modal-${engine}.png`) });
    await press(tab, "Done"); await closed(tab); await uploaded(tab, "picture"); assert.ok(await modal.isVisible());
    await modal.getByRole("button", { name: /submit/i }).click(); await modal.waitFor({ state: "hidden" }); const kept = json("modal"); assert.equal(kept.title, "Broken"); assert.deepEqual(size(stored(kept.picture)), [600, 400]); assert.notDeepEqual(stored(kept.picture), PNG);
  },
  "an untouched picture closes with Escape (the first puts the tool away), and the window behind it stays": async (tab) => {
    await tab.getByRole("button", { name: "Report" }).first().click(); const modal = tab.locator(".fi-modal-window").filter({ visible: true }); await modal.getByLabel("Title").waitFor();
    await field(tab, "picture").locator("input[type=file]").setInputFiles({ name: "a.png", buffer: PNG, mimeType: "image/png" }); await uploaded(tab, "picture");
    await pencil(tab, "picture").click(); await opened(tab); await tab.keyboard.press("Escape"); await tab.keyboard.press("Escape"); await closed(tab); await tab.waitForTimeout(400); assert.ok(await modal.isVisible());
  },
  "a picture of the screen": async (tab) => {
    await tab.evaluate(() => { const c = document.createElement("canvas"); c.width = 800; c.height = 500; const x = c.getContext("2d"); let on = 0; const paint = () => { x.fillStyle = (on ^= 1) ? "#16a34a" : "#15803d"; x.fillRect(0, 0, 800, 500); }; paint(); setInterval(paint, 50); navigator.mediaDevices.getDisplayMedia = async () => c.captureStream(20); });
    const button = tab.getByRole("button", { name: "Take a screenshot" }); assert.equal(await button.count(), 1); await add(tab, "shot", [["a.png", PNG]]); await uploaded(tab, "shot");
    await button.click(); await opened(tab); await press(tab, "Done"); await closed(tab); await tab.waitForFunction(() => /^screenshot-/.test([...document.querySelectorAll(".filepond--root")].map((root) => FilePond.find(root)).find((pond) => pond.element.closest("[data-image-capture]")).getFile()?.filename)); await uploaded(tab, "shot");
    assert.deepEqual(size(stored((await keep(tab)).shot)), [800, 500]);
  },
  "in the language of the panel": async (tab) => {
    await tab.goto(`${page}?lang=de`); await add(tab, "shot", [["a.png", PNG]]); await uploaded(tab, "shot"); await field(tab, "shot").getByRole("button", { name: "Bild markieren" }).click(); await opened(tab); assert.equal(await dialog(tab).getByRole("button", { name: "Fertig", exact: true }).count(), 1); await press(tab, "Abbrechen"); await closed(tab);
  },
};

let bad = 0;
for (const [name, test] of Object.entries(tests)) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) continue;
  if (engine !== "chromium" && name === "a picture of the screen") continue; // Only Chrome's canvas stream stands in for a screen.
  clean(); const context = await browser.newContext({ viewport: { width: 1200, height: 900 } }), tab = await context.newPage(), said = [];
  tab.setDefaultTimeout(15000); tab.on("pageerror", (error) => said.push(error.message));
  try { await tab.goto(page); await tab.locator('.filepond--root').nth(4).waitFor(); await test(tab); assert.deepEqual(said, []); console.log("ok  ", name); }
  catch (error) { bad += 1; console.log("FAIL", name, "\n     ", String(error.message ?? error).split("\n").slice(0, 6).join("\n      "), said); if (process.env.SHOTS) await tab.screenshot({ path: join(process.env.SHOTS, `fail-${new URL(address).port}-${engine}-${bad}.png`) }); }
  await context.close();
}
void readdirSync; await browser.close(); process.exit(bad ? 1 : 0);
