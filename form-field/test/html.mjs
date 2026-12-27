// One script tag and a plain form: node form-field/test/html.mjs [chromium|firefox|webkit ...] after `node build.mjs`.
import assert from "node:assert/strict"; import { createHash } from "node:crypto"; import { readFileSync } from "node:fs"; import { createServer } from "node:http"; import { chromium, firefox, webkit } from "playwright";
const got = [], page1 = `<!doctype html><html lang="de"><script src="/npm/dist/field.js" data-options='{"tools":["arrow","redact"]}' defer></script><form method="post" action="/save" enctype="multipart/form-data"><input name="title" value="x"><input type="file" name="photo" accept="image/*" data-image-annotation></form>`;
const page2 = `<!doctype html><html lang="en"><form method="post" action="/save" enctype="multipart/form-data"><input id="f" type="file" name="photo" accept="image/*" data-image-annotation='{"openOnAdd":true}'></form><script>window.heard=[];for(const k of ["input","change"])f.addEventListener(k,()=>heard.push(f.files[0]?.size??0))</script><script src="/npm/dist/field.js"></script>`;
const server = createServer((ask, answer) => {
  if (ask.url.startsWith("/npm/dist/")) { answer.setHeader("content-type", "text/javascript"); return answer.end(readFileSync(new URL(`../../dist/${ask.url.slice(10)}`, import.meta.url))); }
  if (ask.method === "POST") { const parts = []; ask.on("data", (d) => parts.push(d)).on("end", () => { got.push(Buffer.concat(parts)); answer.setHeader("content-type", "text/html"); answer.end("saved"); }); return; }
  answer.setHeader("content-type", "text/html; charset=utf-8"); answer.end(ask.url === "/2" ? page2 : page1);
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`, kinds = { chromium, firefox, webkit }, names = process.argv.slice(2);
for (const name of names.length ? names : Object.keys(kinds)) {
  const browser = await kinds[name].launch(), page = await browser.newPage({ viewport: { width: 1100, height: 850 } }), wrong = []; page.setDefaultTimeout(15000); page.on("pageerror", (e) => wrong.push(String(e)));
  const picture = Buffer.from(await (await browser.newPage()).screenshot());
  const file = { name: "photo.png", mimeType: "image/png", buffer: picture }, dialog = page.getByRole("dialog");
  const cover = async () => { await dialog.waitFor(); await page.waitForTimeout(400); const c = await dialog.locator("canvas").first().boundingBox(); await page.mouse.move(c.x + c.width * .4, c.y + c.height * .4); await page.mouse.down(); await page.mouse.move(c.x + c.width * .6, c.y + c.height * .6, { steps: 5 }); await page.mouse.up(); };
  await page.goto(`${base}/`); const input = page.locator("input[type=file]"), mark = page.locator(".image-annotation button");
  await input.setInputFiles(file); assert.equal(await mark.textContent(), "Bild markieren", "the page's language");
  await mark.click();
  await cover(); await dialog.locator("button").filter({ hasText: /^Fertig$/ }).click(); await dialog.waitFor({ state: "detached" });
  await page.locator(".image-annotation").evaluate((bar) => bar.remove()); await page.waitForTimeout(100); assert.equal(await mark.count(), 1, "the buttons come back");
  await page.locator("form").evaluate((form) => form.submit()); await page.waitForURL(/save/);
  const sent = got.pop(); assert.ok(sent.includes('name="photo"; filename="photo.png"') && sent.includes("image/png")); assert.ok(!sent.includes(picture), "the open picture is not sent");
  await page.goto(`${base}/2`); await input.setInputFiles(file); await cover(); assert.deepEqual(await page.evaluate(() => heard), [], "nobody hears of the open picture");
  await dialog.locator("button").filter({ hasText: /^Done$/ }).click(); await dialog.waitFor({ state: "detached" }); await page.waitForTimeout(150);
  const heard = await page.evaluate(() => heard); assert.equal(heard.length, 2); assert.ok(heard.every((size) => size > 0 && size !== picture.length));
  assert.deepEqual(wrong, []); console.log(name, "all passed"); await browser.close();
}
server.close();
