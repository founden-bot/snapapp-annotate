// Exercise Action Text and the actual Active Storage endpoints, with either editor installed.
import assert from "node:assert/strict";
import * as pw from "playwright";

const [base, editor, engine = "chromium"] = process.argv.slice(2);
const browser = await pw[engine].launch(engine === "chromium" ? { args: ["--mute-audio"] } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  page.setDefaultTimeout(7500);
  const errors = [], uploads = [], writes = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("dialog", async d => { errors.push(d.message()); await d.dismiss(); });
  page.on("request", r => {
    if (r.url().includes("/direct_uploads") && r.method() === "POST") uploads.push(r.postDataJSON().blob);
    if (r.method() === "PUT") writes.push(r.postDataBuffer());
  });
  const field = page.locator(editor + "-editor[data-kind=ticket]"), input = editor === "trix" ? field : field.locator("[contenteditable=true]");
  const dialog = page.getByRole("dialog"), done = dialog.getByRole("button", { name: "Done" });
  const open = async () => {
    await page.goto(base + "/compose");
    await field.waitFor();
    await page.waitForFunction(() => window.imageAnnotationField && document.querySelector("[data-annotate-attachments]")?.editor);
    await input.click();
    await page.keyboard.type("Ticket details");
  };
  const paste = async (drop = false) => input.evaluate(async (el, drop) => {
    const canvas = document.createElement("canvas");
    canvas.width = 600; canvas.height = 400;
    const c = canvas.getContext("2d");
    c.fillStyle = "#fff"; c.fillRect(0, 0, 600, 400);
    c.fillStyle = "#f00"; c.fillRect(200, 150, 200, 100);
    const blob = await new Promise(resolve => canvas.toBlob(resolve));
    const data = new DataTransfer();
    data.items.add(new File([blob], "ticket.png", { type: blob.type }));
    if (drop) {
      const box = el.getBoundingClientRect();
      for (const name of ["dragenter", "dragover", "drop"]) {
        el.dispatchEvent(new DragEvent(name, { bubbles: true, cancelable: true, dataTransfer: data, clientX: box.x + 5, clientY: box.y + 5 }));
      }
    } else {
      const paste = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: data });
      // Firefox may give a constructed paste event an empty clipboard even when supplied with files.
      if (!paste.clipboardData?.files.length) Object.defineProperty(paste, "clipboardData", { value: data });
      if (!paste.clipboardData.files.length) throw new Error("Missing test clipboard file");
      el.dispatchEvent(paste);
    }
    return blob.size;
  }, drop);
  await open();
  await paste();
  await dialog.waitFor();
  assert.equal(uploads.length, 0, "no upload on paste");
  assert.equal(await field.evaluate(e => e.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))), false);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await dialog.waitFor({ state: "detached" });
  assert.equal(uploads.length, 0, "cancel uploaded nothing");
  assert.match(await input.innerText(), /Ticket details/);
  const size = await paste();
  await dialog.getByRole("button", { name: "Redact", exact: true }).click();
  const box = await dialog.getByRole("application").boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x - 115, y - 70);
  await page.mouse.down(); await page.mouse.move(x + 115, y + 70, { steps: 8 }); await page.mouse.up();
  assert.equal(uploads.length, 0, "no original sent while editing");
  const write = page.waitForResponse(r => r.request().method() === "PUT");
  await done.click();
  const response = await write;
  assert.ok(response.ok());
  await page.waitForFunction(() => new FormData(document.querySelector("form")).get("ticket[body]")?.includes("sgid"));
  assert.equal(uploads.length, 1);
  assert.equal(writes.length, 1);
  assert.notEqual(uploads[0].byte_size, size);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForURL(/\/\d+\/edit$/);
  const ticket = await (await page.request.get(page.url().replace(/\/edit$/, ".json"))).json();
  assert.equal(ticket.embeds.length, 1);
  assert.match(ticket.body, /Ticket details/);
  const counts = await page.evaluate(async url => {
    const image = await createImageBitmap(await (await fetch(url)).blob());
    const c = new OffscreenCanvas(image.width, image.height).getContext("2d");
    c.drawImage(image, 0, 0);
    const pixels = c.getImageData(0, 0, image.width, image.height).data;
    let red = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 200 && pixels[i + 1] < 20 && pixels[i + 2] < 20) red++;
    return [image.width, image.height, red];
  }, ticket.embeds[0]);
  assert.deepEqual(counts, [600, 400, 0], "the red block is absent from the stored file");
  // Host filters get first refusal, including on the edited file. A blocked file never opens a dialog.
  await open();
  const accept = editor === "trix" ? "trix-file-accept" : "lexxy:file-accept";
  await field.evaluate((el, name) => el.addEventListener(name, e => e.preventDefault(), { once: true }), accept);
  await paste();
  await page.evaluate(() => new Promise(requestAnimationFrame));
  assert.equal(await dialog.count(), 0);
  assert.equal(uploads.length, 1);

  // Drop a picture, then have the host reject the edited result on re-insertion.
  await paste(true);
  await done.waitFor();
  await field.evaluate((el, name) => el.addEventListener(name, e => e.preventDefault(), { once: true }), accept);
  await done.click();
  await dialog.waitFor({ state: "detached" });
  assert.equal(uploads.length, 1);

  // The host can attach several files at a time. Review them one at a time, in order.
  await field.evaluate(async el => {
    const canvas = document.createElement("canvas");
    const files = await Promise.all(["image/jpeg", "image/png"].map(async type => {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, type));
      return new File([blob], "ticket." + type.split("/")[1], { type });
    }));
    if (el.contents) el.contents.uploadFiles(files, { selectLast: true });
    else el.editor.insertFiles(files);
  });
  const first = await dialog.elementHandle();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await first.waitForElementState("hidden");
  await done.waitFor();
  assert.equal(await dialog.count(), 1);
  // A Turbo visit while the dialog is open invalidates the pending paste.
  await page.evaluate(() => document.dispatchEvent(new Event("turbo:before-cache")));
  await done.click();
  await dialog.waitFor({ state: "detached" });
  assert.equal(await field.evaluate(e => e.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))), true);
  assert.equal(uploads.length, 1);
  assert.equal(writes.length, 1);
  assert.deepEqual(errors, []);
  console.log(editor, engine, "OK: paste, cancel, redact, direct upload, saved ticket, stored pixels, drop, file filter, multiple images and Turbo");
} finally {
  await browser.close();
}
