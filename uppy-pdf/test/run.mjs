// Cross-browser integration test for uppy-pdf-redaction with real @uppy/core + @uppy/dashboard.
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

// Bundle a real browser harness importing Uppy + Dashboard + our built dist/index.js + local pdf-redaction-editor
const built = await esbuild.build({
  stdin: {
    contents: `
      import Uppy from "@uppy/core";
      import Dashboard from "@uppy/dashboard";
      import UppyPdfRedaction from "./dist/index.js";

      window.__setupUppy = async ({ pdfjsUrl, workerUrl }) => {
        const pdfjs = await import(pdfjsUrl);
        window.__events = [];
        const uppy = new Uppy({ autoProceed: false });
        uppy.use(Dashboard, { inline: true, target: "#dash", height: 320 });
        uppy.use(UppyPdfRedaction, {
          openOnAdd: true,
          removeOnCancel: true,
          editor: { pdfjs, workerSrc: workerUrl, autoDetectPii: true, dpi: 150 },
          onRedacted: (res) => window.__events.push({ type: "onRedacted", clean: res.verification.clean, count: res.redactionCount }),
        });
        uppy.on("pdf-redaction:complete", (file, res) => {
          window.__events.push({ type: "complete", name: file.name, clean: res.verification.clean });
        });
        uppy.on("pdf-redaction:cancel", () => {
          window.__events.push({ type: "cancel" });
        });
        window.__uppy = uppy;
        window.__pdfjs = pdfjs;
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
    "UPPY INTAKE DOCUMENT",
    "Email: alice.vance@example.com",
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
    "6 0 obj\n<< /Author (Uppy Secret Author) /Title (Private Claim) >>\nendobj\n",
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
    res.end(`<!doctype html><html><body><div id="dash"></div><script type="module" src="/app.js"></script></body></html>`);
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
    ({ pdfjsUrl, workerUrl }) => window.__setupUppy({ pdfjsUrl, workerUrl }),
    { pdfjsUrl: `${baseUrl}/pdf.min.mjs`, workerUrl: `${baseUrl}/pdf.worker.min.mjs` },
  );

  // 1. Add PDF -> Cancel -> unredacted PDF must be removed from Uppy
  await page.evaluate((b64) => {
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const file = new File([u8], "claim.pdf", { type: "application/pdf" });
    window.__uppy.addFile({ name: file.name, type: file.type, data: file });
  }, sampleB64);

  await page.locator(".pre-matches").waitFor({ state: "visible", timeout: 15000 });
  await page.getByRole("button", { name: /^Cancel$/i }).click();
  await page.waitForFunction(() => window.__uppy.getFiles().length === 0, { timeout: 5000 });

  // 2. Add PDF again -> Redact all (5) -> Export Clean PDF -> verify 0 leaks & 0 PDF.js text items
  await page.evaluate((b64) => {
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const file = new File([u8], "claim.pdf", { type: "application/pdf" });
    window.__uppy.addFile({ name: file.name, type: file.type, data: file });
  }, sampleB64);

  await page.locator(".pre-matches").waitFor({ state: "visible", timeout: 15000 });
  await page.getByRole("button", { name: /Redact all/i }).click();
  await page.getByRole("button", { name: /Export Clean PDF/i }).click();
  await page.waitForFunction(() => window.__events.some((e) => e.type === "complete"), { timeout: 20000 });

  const info = await page.evaluate(async () => {
    const files = window.__uppy.getFiles();
    const f = files[0];
    const buf = new Uint8Array(await f.data.arrayBuffer());
    const size = buf.length;
    let latin1 = "";
    for (let i = 0; i < buf.length; i++) latin1 += String.fromCharCode(buf[i]);
    const doc = await window.__pdfjs.getDocument({ data: buf.slice() }).promise;
    const p1 = await doc.getPage(1);
    const tc = await p1.getTextContent();
    if (typeof doc.destroy === "function") await doc.destroy();
    return {
      count: files.length,
      name: f.name,
      meta: f.meta,
      size,
      textItems: tc.items.length,
      leaked: ["alice.vance@example.com", "123-45-6789", "4532-0151-1283-0366", "555-0199", "DE89370400440532013000", "Uppy Secret Author"].filter((s) => latin1.includes(s)),
      events: window.__events,
    };
  });

  assert.equal(info.count, 1);
  assert(info.size > 5000, `Expected non-empty flattened PDF (>5KB), got ${info.size}`);
  assert.equal(info.meta.pdfRedacted, true);
  assert.equal(info.meta.pdfVerificationClean, true);
  assert(info.meta.pdfRedactionCount >= 5);
  assert.equal(info.textItems, 0);
  assert.deepEqual(info.leaked, []);
  assert.deepEqual(errs, [], `Page errors: ${errs.join("; ")}`);
  console.log(`PASS [${engineName}] uppy-pdf-redaction: Cancel removed file; Export replaced with verified 0-text-item PDF (${info.size} bytes)`);
} finally {
  await browser.close();
  server.close();
}
