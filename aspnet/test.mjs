// Exercise a published ASP.NET app using the packed dependency and real multipart form posts.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import * as playwright from "playwright";

const engine = process.argv[2] ?? "chromium";
const app = spawn("dotnet", ["Test.dll", "--urls", "http://127.0.0.1:0"], {
  cwd: "out/site",
  env: { ...process.env, Logging__LogLevel__Default: "Information" },
});
let browser;
try {
  const origin = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Kestrel startup timed out")), 30000);
    app.once("exit", () => { clearTimeout(timeout); reject(new Error("Kestrel stopped")); });
    app.stderr.pipe(process.stderr);
    app.stdout.on("data", chunk => {
      const match = /Now listening on: (http:\/\/127\.0\.0\.1:\d+)/.exec(String(chunk));
      if (match) { clearTimeout(timeout); resolve(match[1]); }
    });
  });
  browser = await playwright[engine].launch(engine === "chromium" ? { args: ["--mute-audio"] } : {});
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  page.setDefaultTimeout(7500);
  const errors = [], sent = [], remote = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", r => {
    if (r.method() !== "GET") sent.push(r.method());
    if (r.url().startsWith("http") && !r.url().startsWith(origin + "/")) remote.push(r.url().split("?")[0]);
  });
  const field = page.locator("snapapp-image-field");
  const choose = field.first().locator("[data-choose]");
  const dialog = page.getByRole("dialog");
  const done = async () => { await dialog.getByRole("button", { name: "Done" }).click(); await dialog.waitFor({ state: "hidden" }); };
  const cancel = async () => { await dialog.getByRole("button", { name: "Cancel" }).click(); await dialog.waitFor({ state: "hidden" }); };
  const receipt = async () => {
    const [post] = await Promise.all([
      page.waitForResponse(r => r.request().method() === "POST"),
      page.getByRole("button", { name: "Send report" }).click(),
    ]);
    assert.equal(post.status(), 200);
    return post.json();
  };
  const pick = async (how, at = 0) => {
    const button = field.nth(at).locator("[data-choose]");
    const data = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 600;
      canvas.height = 400;
      const c = canvas.getContext("2d");
      c.fillStyle = "white"; c.fillRect(0, 0, 600, 400);
      c.fillStyle = "red"; c.fillRect(270, 180, 60, 40);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    if (how === "file") {
      const [picker] = await Promise.all([page.waitForEvent("filechooser"), button.click()]);
      await picker.setFiles({ name: "private-name.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") });
    } else await button.evaluate((target, [method, bytes]) => {
      target.focus();
      const f = new File([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))], "private-name.png", { type: "image/png" });
      const transfer = new DataTransfer();
      transfer.items.add(f);
      const event = method === "paste" ? new ClipboardEvent("paste", { cancelable: true, clipboardData: transfer }) :
        new DragEvent("drop", { cancelable: true, dataTransfer: transfer });
      if (method === "paste" && !event.clipboardData?.files.length) Object.defineProperty(event, "clipboardData", { value: transfer });
      if (target.dispatchEvent(event)) throw new Error("Unclaimed transfer");
    }, [how, data]);
    await dialog.getByRole("application").waitFor();
    await dialog.locator("canvas").first().waitFor();
    await dialog.locator("button.done:enabled").waitFor();
    assert.equal(await dialog.locator("a.mark").count(), process.env.SnapApp__LicenseKey && !at ? 0 : 1);
    return data;
  };
  for (const route of ["/", "/Tickets"]) {
    const start = async () => {
      await page.goto(origin + "/desk" + route);
      await page.waitForSelector("button[data-choose]:enabled");
      await page.locator("input[type=text]").fill("Please review");
      sent.length = 0;
    };
    await start();
    await pick("file");
    await cancel();
    assert.deepEqual(sent, []);
    assert.deepEqual(await receipt(), { total: 0, first: null, second: null, note: "Please review" });
    console.log("PASS", engine, route, "cancel submits no file");
    await start();
    const raw = await pick("paste");
    const box = await dialog.getByRole("application").boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x - 100, y - 70);
    await page.mouse.down(); await page.mouse.move(x + 100, y + 70, { steps: 10 }); await page.mouse.up();
    await done();
    await choose.focus();
    await field.first().locator("img").waitFor();
    await pick("drop"); await cancel();
    if (route === "/") {
      await pick("file", 1); await done();
      await field.last().locator("img").waitFor();
    }
    assert.deepEqual(sent, []);
    const post = await receipt();
    assert.equal(post.note, "Please review");
    assert.equal(post.total, route === "/" ? 2 : 1);
    if (route === "/") assert.equal(post.second.name, "Extra");
    assert.equal(post.first.name, route === "/" ? "Ticket.Screenshot" : "Screenshot");
    assert.equal(post.first.fileName, "screenshot.png");
    assert.equal(post.first.contentType, "image/png");
    assert.notEqual(post.first.bytes, raw);
    // Inspect the actual bytes that IFormFile received in the POST, not the editor preview.
    const red = await page.evaluate(async data => {
      const img = new Image();
      img.src = "data:image/png;base64," + data;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let red = 0;
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 220 && pixels[i + 1] < 30 && pixels[i + 2] < 30) red++;
      return [img.width, img.height, red, ...ctx.getImageData(300, 200, 1, 1).data.slice(0, 3)];
    }, post.first.bytes);
    assert.deepEqual(red.slice(0, 3), [600, 400, 0]);
    assert.ok(red.slice(3).every(value => value < 80), "opaque dark cover");
    console.log("PASS", engine, route, "no early POST, cancel replacement, bound PNG and zero original red pixels");
    await start();
    await pick("drop"); await done();
    await field.first().locator("[data-remove]").click();
    assert.equal(await field.first().locator("input").isDisabled(), true);
    await pick("file"); await done();
    await page.getByRole("button", { name: "Reset" }).click();
    await field.first().locator("img").waitFor({ state: "hidden" });
    assert.equal(await field.first().locator("input").isDisabled(), true);
    await pick("paste");
    await page.locator("form").evaluate(form => form.reset());
    await dialog.waitFor({ state: "hidden" });
    assert.equal((await receipt()).total, 0);
    console.log("PASS", engine, route, "remove, reset and abort open editor");
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(remote, []);
  console.log("PASS no external requests or script errors");
} finally {
  if (app.exitCode === null) app.kill();
  if (browser) await browser.close();
  if (app.exitCode === null && app.signalCode === null) await once(app, "exit");
}
