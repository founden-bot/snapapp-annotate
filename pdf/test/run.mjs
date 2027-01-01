// End-to-end verification for pdf-redaction-editor:
// 1. Pure Node unit tests (Luhn, IBAN Mod-97, JPEG metadata strip, leak verifier on leaky vs clean PDFs).
// 2. Real browser tests in Chromium, Firefox, and WebKit via Playwright:
//    - Loads a 2-page PDF containing PII + /Author + /Creator metadata
//    - Auto-detects all 5 PII types across both pages
//    - Applies permanent solid-black redactions + manual annotation
//    - Exports clean PDF, verifies 0 text streams, 0 metadata, 0 forbidden strings
//    - Reloads exported PDF in PDF.js to independently verify 0 extractable text items & solid black pixels
//    - Verifies license mark visibility (no key = visible, damaged key = visible, valid ECDSA key = hidden)
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgDir = path.resolve(__dirname, "..");
const appDir = path.resolve(pkgDir, "..", "..");
const require = createRequire(import.meta.url);
const { chromium, firefox, webkit } = require(path.join(pkgDir, "../node_modules/playwright"));

import {
  buildCleanPdfBytes,
  passesIbanMod97,
  passesLuhn,
  stripJpegMetadata,
  verifyRedactedPdf,
} from "../dist/index.js";

/** Builds a valid 2-page test PDF with extractable text containing 5 PII items + /Info metadata. */
function buildSampleLeakyMultiPagePdf() {
  const esc = (s) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const page1Lines = [
    "ACME HEALTHCARE - CLIENT INTAKE SUMMARY (PAGE 1)",
    "Contact Email: sarah.chen@acmecorp.example",
    "Payment Card: 4532 0151 1283 0366",
    "Tax / SSN: 412-55-8192",
    "Direct Phone: (415) 555-0192",
  ];
  const page2Lines = [
    "ACME HEALTHCARE - WIRE SETTLEMENT DETAILS (PAGE 2)",
    "Beneficiary IBAN: DE89 3704 0044 0532 0130 00",
    "Internal Note: CONFIDENTIAL-PROJECT-ORION",
  ];

  const streamFor = (lines) => {
    let y = 730;
    const ops = ["BT", "/F1 13 Tf"];
    for (const line of lines) {
      ops.push(`1 0 0 1 56 ${y} Tm (${esc(line)}) Tj`);
      y -= 32;
    }
    ops.push("ET");
    return ops.join("\n") + "\n";
  };

  const s1 = streamFor(page1Lines);
  const s2 = streamFor(page2Lines);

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
  obj(2, "<< /Type /Pages /Count 2 /Kids [5 0 R 7 0 R] >>");
  obj(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  obj(4, "<< /Author (Sarah Chen) /Creator (Internal Billing Export) /Title (Client Intake Confidential) >>");
  obj(5, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R /Resources << /Font << /F1 3 0 R >> >> >>");
  obj(6, `<< /Length ${s1.length} >>\nstream\n${s1}endstream`);
  obj(7, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 8 0 R /Resources << /Font << /F1 3 0 R >> >> >>");
  obj(8, `<< /Length ${s2.length} >>\nstream\n${s2}endstream`);

  const xref = size;
  write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i += 1) {
    write(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.concat(chunks);
}

async function runUnitTests() {
  console.log("1. Running pure Node unit tests...");
  assert.equal(passesLuhn("4532015112830366"), true, "Valid Visa Luhn passes");
  assert.equal(passesLuhn("4532015112830365"), false, "Invalid Visa Luhn fails");
  assert.equal(passesIbanMod97("DE89 3704 0044 0532 0130 00"), true, "Valid DE IBAN passes");
  assert.equal(passesIbanMod97("DE89 3704 0044 0532 0130 01"), false, "Invalid DE IBAN fails");

  // JPEG metadata stripping test (inject APP1 EXIF + COM comment)
  const fakeJpeg = new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // APP1 Exif
    0xff, 0xfe, 0x00, 0x06, 0x53, 0x45, 0x43, 0x52, // COM comment "SECR"
    0xff, 0xda, 0x00, 0x02, 0x11, 0x22, // SOS + data
    0xff, 0xd9, // EOI
  ]);
  const stripped = stripJpegMetadata(fakeJpeg);
  assert.equal(Buffer.from(stripped).includes("Exif"), false, "EXIF APP1 stripped");
  assert.equal(Buffer.from(stripped).includes("SECR"), false, "COM comment stripped");
  assert.equal(stripped[0], 0xff);
  assert.equal(stripped[1], 0xd8);
  assert.equal(stripped[stripped.length - 1], 0xd9);

  // Leak verifier catches leaky PDF
  const leaky = buildSampleLeakyMultiPagePdf();
  const leakyReport = await verifyRedactedPdf(leaky, ["4532 0151 1283 0366", "412-55-8192"]);
  assert.equal(leakyReport.clean, false, "Leaky PDF must fail verification");
  assert.ok(leakyReport.textStreamsFound >= 1, "Must detect text streams");
  assert.ok(leakyReport.fontObjectsFound >= 1, "Must detect fonts");
  assert.ok(leakyReport.metadataFieldsFound.includes("Author"), "Must detect Author metadata");
  assert.equal(leakyReport.forbiddenMatchesFound.length, 2, "Must detect both forbidden strings");

  // Clean image-only PDF passes verification
  const cleanBytes = buildCleanPdfBytes([
    { widthPt: 612, heightPt: 792, pixelWidth: 100, pixelHeight: 100, jpegBytes: stripped },
  ]);
  const cleanReport = await verifyRedactedPdf(cleanBytes, ["4532 0151 1283 0366", "Sarah Chen"]);
  assert.equal(cleanReport.clean, true, "Clean image-only PDF must pass verification");
  assert.equal(cleanReport.pageCount, 1);
  assert.equal(cleanReport.textStreamsFound, 0);
  assert.equal(cleanReport.metadataFieldsFound.length, 0);
  console.log("   Unit tests passed.");
}

function makeTestValidLicenseKey() {
  const envPath = path.join(appDir, ".env");
  if (!fs.existsSync(envPath)) return null;
  const line = fs.readFileSync(envPath, "utf8").split("\n").find((l) => l.startsWith("ANNOTATE_LICENSE_PRIVATE_KEY="));
  if (!line) return null;
  let pem = line.slice("ANNOTATE_LICENSE_PRIVATE_KEY=".length).trim().replace(/^["']|["']$/g, "");
  pem = pem.replace(/\\n/g, "\n");
  try {
    const privateKey = crypto.createPrivateKey(pem);
    const payload = Buffer.from(JSON.stringify({ id: "TEST-0001", plan: "product", at: "2027-01-01" })).toString("base64url");
    const signingInput = `SA1.${payload}`;
    const sig = crypto.sign("sha256", Buffer.from(signingInput), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url");
    return `${signingInput}.${sig}`;
  } catch {
    return null;
  }
}

async function runBrowserTests() {
  const samplePdf = buildSampleLeakyMultiPagePdf();
  const pdfjsDir = path.join(appDir, "node_modules/pdfjs-dist/build");
  const validKey = makeTestValidLicenseKey();

  const html = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>pdf-redaction-editor test</title></head>
<body style="margin:0;padding:16px;">
  <div id="host" style="height:680px;max-width:960px;"></div>
  <script type="module">
    import * as pdfjsLib from "/pdfjs/pdf.mjs";
    import { createPdfRedactor, verifyRedactedPdf } from "/dist/index.js";
    window.__pdfjs = pdfjsLib;
    window.__mount = (licenseKey) => new Promise((resolve, reject) => {
      const host = document.getElementById("host");
      const inst = createPdfRedactor(host, "/sample.pdf", {
        pdfjs: pdfjsLib,
        workerSrc: "/pdfjs/pdf.worker.mjs",
        licenseKey,
        dpi: 150,
        onLoaded: (info) => resolve({ inst, info }),
        onError: (err) => reject(err),
      });
    });
    window.__verifyWithPdfJs = async (byteArray) => {
      const bytes = new Uint8Array(byteArray);
      const report = await verifyRedactedPdf(bytes, [
        "sarah.chen@acmecorp.example",
        "4532 0151 1283 0366",
        "412-55-8192",
        "(415) 555-0192",
        "DE89 3704 0044 0532 0130 00",
        "CONFIDENTIAL-PROJECT-ORION",
        "Sarah Chen",
      ]);
      const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
      let totalTextItems = 0;
      let darkPixelVerified = false;
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const tc = await page.getTextContent();
        totalTextItems += tc.items.length;
        if (p === 1) {
          const vp = page.getViewport({ scale: 1 });
          const c = document.createElement("canvas");
          c.width = Math.round(vp.width);
          c.height = Math.round(vp.height);
          const ctx = c.getContext("2d");
          await page.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;
          const img = ctx.getImageData(0, 0, c.width, c.height).data;
          let solidBlackPixels = 0;
          for (let i = 0; i < img.length; i += 4) {
            if (img[i] < 15 && img[i + 1] < 15 && img[i + 2] < 15) solidBlackPixels += 1;
          }
          darkPixelVerified = solidBlackPixels > 500;
        }
      }
      if (typeof doc.destroy === "function") await doc.destroy();
      return { report, numPages: doc.numPages, totalTextItems, darkPixelVerified };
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
    if (urlPath === "/sample.pdf") {
      res.writeHead(200, { "Content-Type": "application/pdf" });
      res.end(samplePdf);
      return;
    }
    if (urlPath.startsWith("/dist/")) {
      const filePath = path.join(pkgDir, urlPath);
      if (fs.existsSync(filePath)) {
        res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
        res.end(fs.readFileSync(filePath));
        return;
      }
    }
    if (urlPath.startsWith("/pdfjs/")) {
      const rel = urlPath.slice("/pdfjs/".length);
      const filePath = path.join(pdfjsDir, rel);
      if (fs.existsSync(filePath)) {
        res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
        res.end(fs.readFileSync(filePath));
        return;
      }
    }
    res.writeHead(404);
    res.end("Not found");
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    for (const [name, browserType] of [
      ["chromium", chromium],
      ["firefox", firefox],
      ["webkit", webkit],
    ]) {
      console.log(`2. Testing in ${name}...`);
      const browser = await browserType.launch();
      const page = await browser.newPage({ viewport: { width: 1100, height: 860 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));

      await page.goto(baseUrl, { waitUntil: "networkidle" });

      // Free mode (no license key -> SnapApp mark visible)
      const outcome = await page.evaluate(async () => {
        const { inst, info } = await window.__mount(undefined);
        const markFree = Boolean(document.querySelector('[data-snapapp-mark="true"]'));

        const pii = await inst.detectPii();
        inst.redactMatches(pii);

        const custom = await inst.searchText("CONFIDENTIAL-PROJECT-ORION");
        inst.redactMatches(custom);

        const result = await inst.save();
        const check = await window.__verifyWithPdfJs(Array.from(result.bytes));
        inst.destroy();
        return {
          loadedPages: info.pageCount,
          markFree,
          piiKinds: pii.map((m) => m.kind).sort(),
          customCount: custom.length,
          resultPages: result.pageCount,
          redactionCount: result.redactionCount,
          resultClean: result.verification.clean,
          check,
        };
      });

      assert.equal(errors.length, 0, `${name} had page errors: ${errors.join("; ")}`);
      assert.equal(outcome.loadedPages, 2, `${name}: should load 2 pages`);
      assert.equal(outcome.markFree, true, `${name}: free mode must show SnapApp mark`);
      assert.deepEqual(
        outcome.piiKinds,
        ["card", "email", "iban", "phone", "ssn"],
        `${name}: must detect all 5 PII types`,
      );
      assert.equal(outcome.customCount, 1, `${name}: must detect custom search string`);
      assert.equal(outcome.redactionCount, 6, `${name}: 5 PII + 1 custom redaction`);
      assert.equal(outcome.resultClean, true, `${name}: result.verification.clean must be true`);
      assert.equal(outcome.check.report.clean, true, `${name}: independent binary check must be clean`);
      assert.equal(outcome.check.totalTextItems, 0, `${name}: PDF.js must extract 0 text items from redacted PDF`);
      assert.equal(outcome.check.darkPixelVerified, true, `${name}: exported page 1 must render solid black redaction boxes`);

      // Verify damaged license key keeps the mark; real ECDSA key removes it
      const licenseOutcome = await page.evaluate(async (realKey) => {
        const { inst: badInst } = await window.__mount("SA1.eyJpZCI6ImJhZCIsInBsYW4iOiJwcm9kdWN0IiwiYXQiOiIyMDI3LTAxLTAxIn0.AAAA");
        await new Promise((r) => setTimeout(r, 80));
        const markDamaged = Boolean(document.querySelector('[data-snapapp-mark="true"]'));
        badInst.destroy();

        let markValid = null;
        if (realKey) {
          const { inst: goodInst } = await window.__mount(realKey);
          await new Promise((r) => setTimeout(r, 120));
          markValid = Boolean(document.querySelector('[data-snapapp-mark="true"]'));
          goodInst.destroy();
        }
        return { markDamaged, markValid };
      }, validKey);

      assert.equal(licenseOutcome.markDamaged, true, `${name}: damaged key must keep SnapApp mark`);
      if (validKey) {
        assert.equal(licenseOutcome.markValid, false, `${name}: valid ECDSA key must remove SnapApp mark`);
      }

      // Check 320px mobile viewport has zero horizontal scroll
      await page.setViewportSize({ width: 320, height: 700 });
      const mobileOverflow = await page.evaluate(async () => {
        const { inst } = await window.__mount(undefined);
        const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        inst.destroy();
        return overflow;
      });
      assert.ok(mobileOverflow <= 1, `${name}: 320px viewport overflowed by ${mobileOverflow}px`);

      await browser.close();
      console.log(`   ${name} passed (5/5 PII + custom search + 0 text leaks + license + 320px mobile).`);
    }
  } finally {
    server.close();
  }
}

await runUnitTests();
await runBrowserTests();
console.log("ALL pdf-redaction-editor TESTS PASSED.");
