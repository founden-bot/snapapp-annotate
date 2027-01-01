// Real multi-browser FormData test for rails_pdf_redaction field.js + editor.js.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gemDir = path.resolve(__dirname, "..");
const appDir = path.resolve(gemDir, "..", "..");
const require = createRequire(import.meta.url);
const { chromium, firefox, webkit } = require(path.join(gemDir, "../node_modules/playwright"));

function buildSampleLeakyPdf() {
  const esc = (s) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const lines = [
    "RAILS ACTIVE STORAGE PDF UPLOAD TEST",
    "Email: sarah.chen@acmecorp.example",
    "Card: 4532 0151 1283 0366",
    "SSN: 412-55-8192",
    "Phone: (415) 555-0192",
    "IBAN: DE89 3704 0044 0532 0130 00",
  ];
  let y = 730;
  const ops = ["BT", "/F1 13 Tf"];
  for (const line of lines) {
    ops.push(`1 0 0 1 56 ${y} Tm (${esc(line)}) Tj`);
    y -= 30;
  }
  ops.push("ET");
  const stream = ops.join("\n") + "\n";

  const chunks = [];
  const offsets = [];
  let size = 0;
  const write = (str) => {
    const b = Buffer.from(str, "latin1");
    chunks.push(b);
    size += b.length;
  };
  const obj = (id, body) => {
    offsets[id] = size;
    write(`${id} 0 obj\n${body}\nendobj\n`);
  };
  write("%PDF-1.4\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Count 1 /Kids [5 0 R] >>");
  obj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  obj(4, "<< /Author (Sarah Chen) /Creator (Rails Test) >>");
  obj(5, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R /Resources << /Font << /F1 3 0 R >> >> >>");
  obj(6, `<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
  const xref = size;
  write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i += 1) write(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.concat(chunks);
}

const samplePdf = buildSampleLeakyPdf();
const pdfjsDir = path.join(appDir, "node_modules/pdfjs-dist/build");
const configJson = JSON.stringify({
  editorSrc: "/assets/rails_pdf_redaction/editor.js",
  pdfjsSrc: "/pdfjs/pdf.mjs",
  options: { autoDetectPii: true, dpi: 150, workerSrc: "/pdfjs/pdf.worker.mjs" },
});

const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>rails_pdf_redaction test</title></head>
<body>
  <form id="f">
    <input id="pdf" type="file" name="intake[statement]" accept="application/pdf,.pdf" data-pdf-redaction='${configJson}' />
  </form>
  <script src="/assets/rails_pdf_redaction/field.js" defer></script>
  <script type="module">
    import * as pdfjsLib from "/pdfjs/pdf.mjs";
    pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.mjs";
    window.__inspectSubmitted = async () => {
      const file = new FormData(document.getElementById("f")).get("intake[statement]");
      if (!(file instanceof File) || file.size === 0) return { present: false };
      const bytes = new Uint8Array(await file.arrayBuffer());
      const report = await window.PdfRedactionEditor.verifyRedactedPdf(bytes, [
        "sarah.chen@acmecorp.example",
        "4532 0151 1283 0366",
        "412-55-8192",
        "(415) 555-0192",
        "DE89 3704 0044 0532 0130 00",
        "Sarah Chen",
      ]);
      const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
      let textItems = 0;
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        textItems += (await page.getTextContent()).items.length;
      }
      if (typeof doc.destroy === "function") await doc.destroy();
      return { present: true, name: file.name, size: file.size, report, textItems };
    };
  </script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  if (urlPath === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html);
    return;
  }
  if (urlPath.startsWith("/assets/rails_pdf_redaction/")) {
    const file = path.join(gemDir, "app/assets/javascripts/rails_pdf_redaction", path.basename(urlPath));
    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
    res.end(fs.readFileSync(file));
    return;
  }
  if (urlPath.startsWith("/pdfjs/")) {
    const file = path.join(pdfjsDir, path.basename(urlPath));
    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
    res.end(fs.readFileSync(file));
    return;
  }
  res.writeHead(404);
  res.end("Not found");
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const url = `http://127.0.0.1:${port}`;

try {
  for (const [name, browserType] of [
    ["chromium", chromium],
    ["firefox", firefox],
    ["webkit", webkit],
  ]) {
    console.log(`Testing rails_pdf_redaction in ${name}...`);
    const browser = await browserType.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 860 } });
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    await page.goto(url, { waitUntil: "networkidle" });

    // 1. Choose leaky PDF -> Cancel -> verify FormData stays empty (unredacted file NEVER submitted!)
    await page.setInputFiles("#pdf", { name: "intake.pdf", mimeType: "application/pdf", buffer: samplePdf });
    await page.waitForSelector('[data-action="redact-all-matches"]', { timeout: 15000 });
    await page.click('button:has-text("Cancel")');
    const afterCancel = await page.evaluate(() => window.__inspectSubmitted());
    assert.equal(afterCancel.present, false, `${name}: Cancel must leave FormData empty`);

    // 2. Choose leaky PDF -> Redact all (5) -> Export Clean PDF -> verify FormData holds clean 0-leak PDF!
    await page.setInputFiles("#pdf", { name: "intake.pdf", mimeType: "application/pdf", buffer: samplePdf });
    await page.waitForSelector('[data-action="redact-all-matches"]', { timeout: 15000 });
    await page.click('[data-action="redact-all-matches"]');
    await page.click('[data-action="save"]');
    await page.waitForSelector('[data-pdf-redaction-status="true"]:has-text("verified 0 leaks")', { timeout: 15000 });

    const submitted = await page.evaluate(() => window.__inspectSubmitted());
    assert.equal(errs.length, 0, `${name} had page errors: ${errs.join("; ")}`);
    assert.equal(submitted.present, true, `${name}: FormData must contain clean PDF`);
    assert.equal(submitted.name, "intake-redacted.pdf", `${name}: expected -redacted filename`);
    assert.equal(submitted.report.clean, true, `${name}: FormData PDF must pass binary leak check`);
    assert.equal(submitted.textItems, 0, `${name}: FormData PDF must have 0 extractable PDF.js text items`);
    await browser.close();
    console.log(`  ${name} passed (Cancel safe + FormData clean 0-leak PDF).`);
  }
} finally {
  server.close();
}
console.log("ALL rails_pdf_redaction BROWSER TESTS PASSED.");
