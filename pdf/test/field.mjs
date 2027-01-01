// Cross-browser FormData test for pdf-redaction-editor/dist/field.min.js (zero-build HTML drop-in).
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(here, "..");
const pdfJsBuildDir = path.resolve(pkgRoot, "../../node_modules/pdfjs-dist/build");
const requireFromAnnotate = createRequire(path.resolve(pkgRoot, "../package.json"));
const playwright = requireFromAnnotate("playwright");

const engineName = process.argv[2] || "chromium";
const engine = playwright[engineName];
assert(engine, `Unknown browser engine: ${engineName}`);

function makeMultiPiiPdfBytes() {
  const lines = [
    "HTML FORM INTAKE PDF",
    "Email: dana.park@example.com",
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
    "6 0 obj\n<< /Author (HTML Secret Author) /Title (Private Form) >>\nendobj\n",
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

const sampleBytes = makeMultiPiiPdfBytes();

const server = createServer((req, res) => {
  const url = (req.url || "/").split("?")[0];
  if (url === "/") {
    const dataOpts = JSON.stringify({
      pdfjsSrc: "/pdf.min.mjs",
      workerSrc: "/pdf.worker.min.mjs",
      autoDetectPii: true,
      dpi: 150,
    });
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(`<!doctype html>
<html>
  <body>
    <form id="f" method="post" enctype="multipart/form-data">
      <input id="inp" type="file" name="statement" accept="application/pdf" data-pdf-redaction />
    </form>
    <script src="/field.min.js" data-options='${dataOpts}' defer></script>
  </body>
</html>`);
    return;
  }
  if (url === "/field.min.js") {
    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
    res.end(readFileSync(path.join(pkgRoot, "dist/field.min.js")));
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
  await page.goto(baseUrl, { waitUntil: "networkidle" });

  // 1. Choose PDF -> Cancel -> FormData must have empty file
  await page.setInputFiles("#inp", { name: "statement.pdf", mimeType: "application/pdf", buffer: sampleBytes });
  await page.locator(".pre-matches").waitFor({ state: "visible", timeout: 15000 });
  await page.getByRole("button", { name: /^Cancel$/i }).click();
  const afterCancel = await page.evaluate(() => {
    const f = new FormData(document.getElementById("f")).get("statement");
    return f instanceof File ? f.size : -1;
  });
  assert.equal(afterCancel, 0, `Expected empty FormData file after Cancel, got ${afterCancel}`);

  // 2. Choose PDF -> Redact all (5) -> Export Clean PDF -> FormData holds clean verified PDF
  await page.setInputFiles("#inp", { name: "statement.pdf", mimeType: "application/pdf", buffer: sampleBytes });
  await page.locator(".pre-matches").waitFor({ state: "visible", timeout: 15000 });
  await page.getByRole("button", { name: /Redact all/i }).click();
  await page.getByRole("button", { name: /Export Clean PDF/i }).click();
  await page.locator('[data-pdf-redaction-status="true"]').waitFor({ state: "visible", timeout: 20000 });

  const info = await page.evaluate(async (pdfjsUrl) => {
    const f = new FormData(document.getElementById("f")).get("statement");
    const buf = new Uint8Array(await f.arrayBuffer());
    const size = buf.length;
    let latin1 = "";
    for (let i = 0; i < buf.length; i++) latin1 += String.fromCharCode(buf[i]);
    const pdfjs = await import(pdfjsUrl);
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const doc = await pdfjs.getDocument({ data: buf.slice() }).promise;
    const p1 = await doc.getPage(1);
    const tc = await p1.getTextContent();
    if (typeof doc.destroy === "function") await doc.destroy();
    return {
      name: f.name,
      size,
      textItems: tc.items.length,
      leaked: ["dana.park@example.com", "123-45-6789", "4532-0151-1283-0366", "555-0199", "DE89370400440532013000", "HTML Secret Author"].filter((s) => latin1.includes(s)),
      statusText: document.querySelector('[data-pdf-redaction-status="true"]')?.textContent || "",
    };
  }, `${baseUrl}/pdf.min.mjs`);

  assert(info.size > 5000, `Expected >5KB clean PDF, got ${info.size}`);
  assert.equal(info.textItems, 0);
  assert.deepEqual(info.leaked, []);
  assert(info.statusText.includes("verified 0 leaks"), `Unexpected status: ${info.statusText}`);
  assert.deepEqual(errs, [], `Page errors: ${errs.join("; ")}`);
  console.log(`PASS [${engineName}] pdf-redaction-editor/field.min.js: Cancel empty; Export FormData verified 0 text items, 0 leaks (${info.size} bytes)`);
} finally {
  await browser.close();
  server.close();
}
