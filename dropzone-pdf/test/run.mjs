// Cross-browser integration test for dropzone-pdf-redaction (both Dropzone 6 + React hook).
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(here, "..");
const require = createRequire(import.meta.url);
const esbuild = require(path.resolve(pkgRoot, "../../../../engine/node_modules/esbuild"));
const playwright = require(path.resolve(pkgRoot, "node_modules/playwright"));

const engineName = process.argv[2] || "chromium";
const engine = playwright[engineName];
assert(engine, `Unknown browser engine: ${engineName}`);

const pdfJsBuildDir = path.resolve(pkgRoot, "node_modules/pdfjs-dist/build");

const built = await esbuild.build({
  stdin: {
    contents: `
      import React from "react";
      import { createRoot } from "react-dom/client";
      import Dropzone from "dropzone";
      import { attachPdfRedaction } from "./dist/index.js";
      import { useDropzonePdfRedaction } from "./dist/react.js";

      window.__setupAll = async ({ pdfjsUrl, workerUrl }) => {
        const pdfjs = await import(pdfjsUrl);
        window.__pdfjs = pdfjs;
        window.__dzEvents = [];

        // 1. Vanilla Dropzone 6 instance (autoProcessQueue: false so we inspect transformFile output)
        const dz = new Dropzone("#dz-form", { url: "/noop", autoProcessQueue: false });
        const ctrl = attachPdfRedaction(dz, {
          openOnAdd: true,
          removeOnCancel: true,
          editor: { pdfjs, workerSrc: workerUrl, autoDetectPii: true, dpi: 150 },
          onRedacted: (cleanFile, _orig, res) => {
            window.__dzEvents.push({ clean: res.verification.clean, count: res.redactionCount, name: cleanFile.name });
          },
        });
        window.__dz = dz;
        window.__ctrl = ctrl;

        // 2. React hook harness
        function HookApp() {
          const hook = useDropzonePdfRedaction({
            openOnDrop: true,
            removeOnCancel: true,
            editor: { pdfjs, workerSrc: workerUrl, autoDetectPii: true, dpi: 150 },
          });
          window.__reactHook = hook;
          return React.createElement("div", { id: "react-count" }, String(hook.items.length));
        }
        createRoot(document.getElementById("react-root")).render(React.createElement(HookApp));
      };
    `,
    resolveDir: pkgRoot,
    loader: "js",
  },
  bundle: true,
  format: "esm",
  write: false,
  external: ["pdfjs-dist"],
});
const appJs = built.outputFiles[0].text;

function makeMultiPiiPdfBytes() {
  const lines = [
    "DROPZONE INTAKE DOCUMENT",
    "Email: carol.king@example.com",
    "SSN: 123-45-6789",
    "Card: 4532-0151-1283-0366",
    "Phone: (415) 555-0199",
    "IBAN: DE89370400440532013000",
  ];
  const ops = ["BT", "/F1 12 Tf", "40 740 Td", "22 TL"];
  lines.forEach((l, i) => {
    const esc = l.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
    ops.push(i === 0 ? `(${esc}) Tj` : `T* (${esc}) Tj`);
  });
  ops.push("ET");
  const stream = ops.join("\n") + "\n";
  const objs = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}endstream\nendobj\n`,
    "6 0 obj\n<< /Author (Dropzone Secret Author) /Title (Private Record) >>\nendobj\n",
  ];
  let body = "%PDF-1.4\n";
  const offsets = [0];
  for (const o of objs) {
    offsets.push(Buffer.byteLength(body, "latin1"));
    body += o;
  }
  const xrefPos = Buffer.byteLength(body, "latin1");
  let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  return Buffer.from(body + xref + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`, "latin1");
}

const sampleB64 = makeMultiPiiPdfBytes().toString("base64");

const server = createServer((req, res) => {
  const url = (req.url || "/").split("?")[0];
  if (url === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(`<!doctype html><html><body><form id="dz-form"></form><div id="react-root"></div><script type="module" src="/app.js"></script></body></html>`);
    return;
  }
  if (url === "/app.js") {
    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
    res.end(appJs);
    return;
  }
  if (url === "/pdf.min.mjs" || url === "/pdf.worker.min.mjs") {
    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
    res.end(readFileSync(path.join(pdfJsBuildDir, url.slice(1))));
    return;
  }
  res.writeHead(404);
  res.end("Not found");
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const baseUrl = `http://127.0.0.1:${server.address().port}`;

const browser = await engine.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 860 } });
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.evaluate(
    ({ pdfjsUrl, workerUrl }) => window.__setupAll({ pdfjsUrl, workerUrl }),
    { pdfjsUrl: `${baseUrl}/pdf.min.mjs`, workerUrl: `${baseUrl}/pdf.worker.min.mjs` },
  );
  await page.waitForFunction(() => Boolean(window.__reactHook), { timeout: 5000 });

  // 1. Vanilla Dropzone: add PDF -> Cancel -> removed
  await page.evaluate((b64) => {
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    window.__dz.addFile(new File([u8], "record.pdf", { type: "application/pdf" }));
  }, sampleB64);
  await page.locator(".pre-matches").waitFor({ state: "visible", timeout: 15000 });
  await page.getByRole("button", { name: /^Cancel$/i }).click();
  await page.waitForFunction(() => window.__dz.files.length === 0, { timeout: 5000 });

  // 2. Vanilla Dropzone: add PDF -> Redact all -> Export -> verify transformFile returns clean PDF
  await page.evaluate((b64) => {
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    window.__dz.addFile(new File([u8], "record.pdf", { type: "application/pdf" }));
  }, sampleB64);
  await page.locator(".pre-matches").waitFor({ state: "visible", timeout: 15000 });
  await page.getByRole("button", { name: /Redact all/i }).click();
  await page.getByRole("button", { name: /Export Clean PDF/i }).click();
  await page.waitForFunction(() => window.__dzEvents.length === 1, { timeout: 20000 });

  const dzInfo = await page.evaluate(async () => {
    const f = window.__dz.files[0];
    const transformed = await new Promise((resolve) => window.__dz.options.transformFile(f, resolve));
    const buf = new Uint8Array(await transformed.arrayBuffer());
    const size = buf.length;
    let latin1 = "";
    for (let i = 0; i < buf.length; i++) latin1 += String.fromCharCode(buf[i]);
    const doc = await window.__pdfjs.getDocument({ data: buf.slice() }).promise;
    const p1 = await doc.getPage(1);
    const tc = await p1.getTextContent();
    if (typeof doc.destroy === "function") await doc.destroy();
    return {
      size,
      textItems: tc.items.length,
      leaked: ["carol.king@example.com", "123-45-6789", "4532-0151-1283-0366", "555-0199", "DE89370400440532013000", "Dropzone Secret Author"].filter((s) => latin1.includes(s)),
      events: window.__dzEvents,
    };
  });
  assert(dzInfo.size > 5000, `Expected >5KB clean PDF, got ${dzInfo.size}`);
  assert.equal(dzInfo.textItems, 0);
  assert.deepEqual(dzInfo.leaked, []);

  // 3. React hook: onDrop -> Redact all -> Export -> item.redacted === true & verification.clean === true
  await page.evaluate((b64) => {
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    window.__reactHook.onDrop([new File([u8], "react-intake.pdf", { type: "application/pdf" })]);
  }, sampleB64);
  await page.locator(".pre-matches").waitFor({ state: "visible", timeout: 15000 });
  await page.getByRole("button", { name: /Redact all/i }).click();
  await page.getByRole("button", { name: /Export Clean PDF/i }).click();
  await page.waitForFunction(() => window.__reactHook.items.length === 1 && window.__reactHook.items[0].redacted === true, { timeout: 20000 });

  const reactClean = await page.evaluate(() => ({
    redacted: window.__reactHook.items[0].redacted,
    clean: window.__reactHook.items[0].verification?.clean,
    count: window.__reactHook.items[0].redactionCount,
    size: window.__reactHook.items[0].file.size,
  }));
  assert.equal(reactClean.redacted, true);
  assert.equal(reactClean.clean, true);
  assert(reactClean.count >= 5);
  assert(reactClean.size > 5000);
  assert.deepEqual(errs, [], `Page errors: ${errs.join("; ")}`);
  console.log(`PASS [${engineName}] dropzone-pdf-redaction (Dropzone 6 + React hook): 0 text items, 0 leaks (dz=${dzInfo.size}B, react=${reactClean.size}B)`);
} finally {
  await browser.close();
  server.close();
}
