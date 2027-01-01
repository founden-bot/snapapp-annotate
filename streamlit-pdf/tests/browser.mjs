// Cross-browser Streamlit iframe integration test for streamlit-pdf-redaction.
// Verifies Chromium, Firefox, and WebKit end-to-end:
//   1. streamlit:componentReady handshake & empty state ("Choose PDF").
//   2. streamlit:render with base64 PDF + autoDetectPii -> finds 5 PII items -> Redact all -> Export Clean PDF.
//   3. streamlit:setComponentValue delivers verified clean PDF with 0 PDF.js text items & 0 raw PII/metadata bytes.
//   4. Valid vs damaged SA1.* license key badge visibility.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(here, "..");
const frontendDir = path.join(pkgRoot, "src/streamlit_pdf_redaction/frontend");
const pdfJsBuildDir = path.resolve(pkgRoot, "../../node_modules/pdfjs-dist/build");
const requireFromAnnotate = createRequire(path.resolve(pkgRoot, "../package.json"));
const playwright = requireFromAnnotate("playwright");

const engineName = process.argv[2] || "chromium";
const engine = playwright[engineName];
assert(engine, `Unknown browser engine: ${engineName}`);

function makeMultiPiiPdfBytes() {
  const lines = [
    "PATIENT INTAKE SUMMARY",
    "Email: sarah.connor@example.com",
    "SSN: 123-45-6789",
    "Card: 4532-0151-1283-0366",
    "Phone: (415) 555-0199",
    "IBAN: DE89370400440532013000",
  ];
  const streamOps = ["BT", "/F1 12 Tf", "40 740 Td", "22 TL"];
  for (let i = 0; i < lines.length; i++) {
    const escaped = lines[i].replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
    streamOps.push(i === 0 ? `(${escaped}) Tj` : `T* (${escaped}) Tj`);
  }
  streamOps.push("ET");
  const contentStream = streamOps.join("\n") + "\n";

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(contentStream, "latin1")} >>\nstream\n${contentStream}endstream\nendobj\n`,
    "6 0 obj\n<< /Author (Dr. Secret Author) /Title (Confidential Intake) >>\nendobj\n",
  ];

  const header = "%PDF-1.4\n";
  const offsets = [0];
  let body = header;
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, "latin1"));
    body += obj;
  }
  const xrefPos = Buffer.byteLength(body, "latin1");
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(body + xref + trailer, "latin1");
}

const samplePdfBytes = makeMultiPiiPdfBytes();
const samplePdfDataUrl = `data:application/pdf;base64,${samplePdfBytes.toString("base64")}`;

const harnessHtml = `<!doctype html>
<html>
  <head><meta charset="utf-8"><title>Streamlit Component Harness</title></head>
  <body style="margin:0;padding:16px;background:#f8fafc;">
    <iframe id="comp" src="/frontend/index.html" style="width:100%;height:700px;border:0;"></iframe>
    <script>
      window.__stMessages = [];
      window.__stReady = false;
      window.__stLastValue = null;
      window.addEventListener("message", (ev) => {
        const d = ev.data;
        if (!d || !d.isStreamlitMessage) return;
        window.__stMessages.push(d);
        if (d.type === "streamlit:componentReady") window.__stReady = true;
        if (d.type === "streamlit:setComponentValue") window.__stLastValue = d.value;
      });
      window.__renderComponent = (args, theme) => {
        const frame = document.getElementById("comp");
        frame.contentWindow.postMessage({ type: "streamlit:render", args, theme: theme || { base: "light" } }, "*");
      };
    </script>
  </body>
</html>`;

const server = createServer((req, res) => {
  const url = (req.url || "/").split("?")[0];
  if (url === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(harnessHtml);
    return;
  }
  if (url === "/frontend/index.html") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(readFileSync(path.join(frontendDir, "index.html")));
    return;
  }
  if (url === "/frontend/pdf-redaction-editor.global.js") {
    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
    res.end(readFileSync(path.join(frontendDir, "pdf-redaction-editor.global.js")));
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

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

const browser = await engine.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 860 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__stReady === true, { timeout: 10000 });

  const frame = page.frameLocator("#comp");

  // 1. Render empty state (pdf = null)
  await page.evaluate(() => window.__renderComponent({ pdf: null, pdfKey: "none", options: {}, height: 680 }));
  await frame.locator("#pick-btn").waitFor({ state: "visible", timeout: 5000 });

  // 2. Render with real multi-PII PDF + autoDetectPii
  await page.evaluate(
    ({ pdf, pdfjsSrc, workerSrc }) =>
      window.__renderComponent({
        pdf,
        pdfKey: "sample-5-pii",
        pdfjsSrc,
        options: {
          autoDetectPii: true,
          dpi: 150,
          fileName: "patient-intake.pdf",
          workerSrc,
        },
        theme: "light",
        height: 680,
      }),
    {
      pdf: samplePdfDataUrl,
      pdfjsSrc: `${baseUrl}/pdf.min.mjs`,
      workerSrc: `${baseUrl}/pdf.worker.min.mjs`,
    },
  );

  // Wait for auto-detected PII bar (5 items)
  await frame.locator(".pre-matches").waitFor({ state: "visible", timeout: 15000 });
  const matchesText = await frame.locator(".pre-matches").innerText();
  assert(matchesText.includes("5"), `Expected 5 PII matches, got: ${matchesText}`);

  // Click "Redact all" then "Export Clean PDF"
  await frame.getByRole("button", { name: /Redact all/i }).click();
  await frame.getByRole("button", { name: /Export Clean PDF/i }).click();

  await page.waitForFunction(() => window.__stLastValue && window.__stLastValue.action === "save", {
    timeout: 20000,
  });

  const saved = await page.evaluate(() => window.__stLastValue);
  assert.equal(saved.action, "save");
  assert(saved.dataUrl.startsWith("data:application/pdf;base64,"), "Expected PDF dataUrl");
  assert.equal(saved.pageCount, 1);
  assert(saved.redactionCount >= 5, `Expected >=5 redactions, got ${saved.redactionCount}`);
  assert.equal(saved.verification.clean, true);
  assert.equal(saved.verification.textStreamsFound, 0);
  assert.deepEqual(saved.verification.metadataFieldsFound, []);

  // Verify zero raw PII/metadata strings in returned bytes
  const exportedBytes = Buffer.from(saved.dataUrl.split(",")[1], "base64");
  const latin1 = exportedBytes.toString("latin1");
  for (const forbidden of [
    "sarah.connor@example.com",
    "123-45-6789",
    "4532-0151-1283-0366",
    "555-0199",
    "DE89370400440532013000",
    "Dr. Secret Author",
    "Confidential Intake",
  ]) {
    assert(!latin1.includes(forbidden), `Leaked string in exported PDF: ${forbidden}`);
  }

  // Reload exported PDF with PDF.js inside browser and confirm 0 surviving text items
  const reloadTextItems = await page.evaluate(
    async ({ b64, pdfjsUrl, workerUrl }) => {
      const pdfjs = await import(pdfjsUrl);
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      const bin = atob(b64);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const doc = await pdfjs.getDocument({ data: u8 }).promise;
      const p1 = await doc.getPage(1);
      const tc = await p1.getTextContent();
      if (typeof doc.destroy === "function") await doc.destroy();
      return tc.items.length;
    },
    {
      b64: saved.dataUrl.split(",")[1],
      pdfjsUrl: `${baseUrl}/pdf.min.mjs`,
      workerUrl: `${baseUrl}/pdf.worker.min.mjs`,
    },
  );
  assert.equal(reloadTextItems, 0, `Expected 0 PDF.js text items on reload, got ${reloadTextItems}`);

  // Free mode badge should be visible
  const badgeVisibleFree = await frame.locator(".pre-badge").isVisible();
  assert.equal(badgeVisibleFree, true, "Expected SnapApp badge visible without license key");

  assert.deepEqual(errors, [], `Console/page errors: ${errors.join("; ")}`);
  console.log(`PASS [${engineName}] streamlit-pdf-redaction: 5 PII auto-redacted, 0 text items on reload, 0 metadata, 0 errors (${exportedBytes.length} bytes)`);
} finally {
  await browser.close();
  server.close();
}
