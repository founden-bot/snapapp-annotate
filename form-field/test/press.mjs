// Presses the field through in real browsers, against the test app of the Django or the Rails package.
// node press.mjs <address of the app> [chromium|firefox|webkit ...]. Set ADMIN=1 to go through the Django admin too.
import assert from "node:assert/strict";
import * as pw from "playwright";

const [base, ...engines] = process.argv.slice(2), shots = process.env.SHOTS;
const run = async (name) => {
  const browser = await pw[name].launch(name === "chromium" ? { args: ["--auto-accept-this-tab-capture", "--use-fake-ui-for-media-stream"] } : {});
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 } }), page = await context.newPage(), wrong = [];
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => wrong.push(String(error))); page.on("console", (line) => { if (line.type() === "error" && !/favicon|404|unload is not allowed/.test(line.text())) wrong.push(line.text()); }); // Django 5's own admin still listens for unload.
  await page.goto(`${base}/`);
  // A white picture with a red block where the secret is.
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 600; c.height = 400; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 600, 400); x.fillStyle = "#f00"; x.fillRect(200, 150, 200, 100); return c.toDataURL().split(",")[1]; }), "base64");
  const file = { name: "Bon de commande.png", mimeType: "image/png", buffer: png };
  const input = page.locator("input[type=file][data-image-annotation]").first(), bar = page.locator(".image-annotation").first(), dialog = page.getByRole("dialog"), done = dialog.getByRole("button", { name: "Done" });
  const chosen = () => input.evaluate((one) => [...one.files].map((f) => [f.name, f.type, f.size]));
  /** Covers the red block, and draws an arrow. */
  const cover = async () => {
    await dialog.waitFor(); await page.waitForTimeout(400);
    const box = await dialog.getByRole("application").boundingBox(), drag = async (x1, y1, x2, y2) => { const at = (x, y) => [box.x + box.width / 2 + (x - 300), box.y + box.height / 2 + (y - 200)]; await page.mouse.move(...at(x1, y1)); await page.mouse.down(); await page.mouse.move(...at(x2, y2), { steps: 8 }); await page.mouse.up(); };
    await dialog.getByRole("button", { name: "Redact", exact: true }).click(); await drag(190, 140, 410, 260);
    await dialog.getByRole("button", { name: "Arrow", exact: true }).click(); await drag(500, 350, 430, 270);
  };
  const pixel = (url) => page.evaluate(async (at) => { const i = await createImageBitmap(await (await fetch(at)).blob()), c = new OffscreenCanvas(i.width, i.height), x = c.getContext("2d"); x.drawImage(i, 0, 0); const all = x.getImageData(0, 0, i.width, i.height).data; let red = 0; for (let p = 0; p < all.length; p += 4) if (all[p] > 200 && all[p + 1] < 20 && all[p + 2] < 20) red++; return { width: i.width, red }; }, url);
  const stored = async () => (await page.request.get(`${page.url().replace(/\/$/, "").replace(/\/edit$/, "")}.json`)).json();

  // 1. A chosen picture: nothing happens to it until somebody presses the button.
  assert.equal(await bar.getByRole("button", { name: "Mark up" }).count(), 0);
  await input.setInputFiles(file); assert.deepEqual(await chosen(), [["Bon de commande.png", "image/png", png.length]]);
  await bar.getByRole("button", { name: "Mark up" }).click(); await dialog.waitFor(); await page.waitForTimeout(300);
  await dialog.getByRole("button", { name: "Cancel" }).click(); await dialog.waitFor({ state: "detached" });
  assert.deepEqual(await chosen(), [["Bon de commande.png", "image/png", png.length]], "canceled changes nothing");
  await page.getByRole("button", { name: "Save" }).click(); await page.waitForURL(/\/\d+/);
  const first = await stored(); assert.ok((await pixel(first.picture)).red > 19000, "stored as it came");

  // 2. The stored picture: covered, and it takes the place of the old one.
  if (shots && name === "chromium") await page.screenshot({ path: `${shots}/stored.png` });
  await bar.getByRole("button", { name: "Mark up" }).click(); await cover();
  if (shots && name === "chromium") await page.screenshot({ path: `${shots}/editor.png` });
  await done.click(); await dialog.waitFor({ state: "detached" });
  assert.equal((await chosen()).length, 1);
  await page.getByRole("button", { name: "Save" }).click(); await page.waitForLoadState("networkidle"); await page.waitForTimeout(500);
  const second = await stored(); assert.notEqual(second.picture, first.picture); assert.deepEqual([(await pixel(second.picture)).width, (await pixel(second.picture)).red < 700], [600, true], `the secret is gone ${JSON.stringify(await pixel(second.picture))}`);
  // Rails deletes the old picture in a background job, so it is given a moment.
  let before = 200; for (let i = 0; i < 40 && before !== 404; i++) { if (i) await page.waitForTimeout(250); before = (await page.request.get(new URL(first.picture, base).href)).status(); }
  assert.equal(before, 404, "the picture from before is gone from the storage");

  // 3. Each picture opens as it is chosen. A canceled one is not added.
  await page.goto(`${base}/first/`);
  await input.setInputFiles(file); await dialog.waitFor(); assert.deepEqual(await chosen(), [], "nothing unmarked stands in the form"); await page.waitForTimeout(300);
  await dialog.getByRole("button", { name: "Cancel" }).click(); await dialog.waitFor({ state: "detached" }); await page.waitForTimeout(100); assert.deepEqual(await chosen(), []);
  await input.setInputFiles(file); await cover(); await done.click(); await dialog.waitFor({ state: "detached" }); await page.waitForTimeout(200); assert.equal((await chosen())[0][0], "Bon de commande.png");
  assert.equal(await dialog.count(), 0, "it does not open again for its own change");

  // 4. A picture of the screen.
  if (name === "chromium") { await bar.getByRole("button", { name: "Take a screenshot" }).click(); await dialog.waitFor(); await page.waitForTimeout(500); await done.click(); await dialog.waitFor({ state: "detached" }); assert.match((await chosen())[0][0], /^screenshot-.*\.png$/); }

  // 5. A file that is no picture stays an ordinary file.
  await page.goto(`${base}/`); await input.setInputFiles({ name: "note.txt", mimeType: "text/plain", buffer: Buffer.from("hello") }); assert.equal(await bar.getByRole("button", { name: "Mark up" }).count(), 0);

  if (process.env.ADMIN) {
    await page.goto(`${base}/admin/`); await page.fill("[name=username]", "admin"); await page.fill("[name=password]", "admin"); await page.click("[type=submit]"); await page.waitForURL(/admin\/$/);
    await page.goto(`${base}/admin/shop/ticket/add/`);
    await page.getByText(/^\s*Add another/).click();
    const row = page.locator("#id_photo_set-0-image"); await row.setInputFiles(file);
    const rowBar = page.locator("#id_photo_set-0-image + .image-annotation"); assert.equal(await rowBar.getByRole("button").count(), 1, "the copied row has one bar");
    await rowBar.getByRole("button").click(); await cover(); if (shots && name === "chromium") await page.screenshot({ path: `${shots}/admin-editor.png` }); await done.click(); await dialog.waitFor({ state: "detached" });
    await page.locator("#id_screenshot").setInputFiles(file); if (shots && name === "chromium") await page.screenshot({ path: `${shots}/admin.png` });
    await page.click("[name=_continue]"); await page.waitForURL(/change/);
    assert.ok((await pixel(await page.locator("#id_photo_set-0-image").evaluate((one) => JSON.parse(one.dataset.imageAnnotation).stored))).red < 700);
  }
  assert.deepEqual(wrong, []); console.log(name, "all passed"); await browser.close();
};
const failed = await Promise.all((engines.length ? engines : ["chromium", "firefox", "webkit"]).map((name) => run(name).then(() => 0, (error) => { console.log(name, "FAIL", String(error.stack).slice(0, 900)); return 1; })));
process.exit(Math.max(...failed));
