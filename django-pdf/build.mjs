// Bundles ../pdf/src/field.ts into a single zero-dependency static JS file for Django collectstatic/WhiteNoise.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const here = path.dirname(fileURLToPath(import.meta.url));
const pdfSrc = path.resolve(here, "../pdf/src/field.ts");
const outDir = path.join(here, "src/django_pdf_redaction/static/django_pdf_redaction");
mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, "field.js");

const esbuildBin = [
  path.resolve(here, "../../../../engine/node_modules/esbuild/bin/esbuild"),
  path.resolve(here, "../node_modules/.bin/esbuild"),
].find((p) => existsSync(p));
if (!esbuildBin) throw new Error("esbuild binary not found");

execFileSync(
  esbuildBin,
  [
    pdfSrc,
    "--bundle",
    "--minify",
    "--target=es2020,safari15,chrome100,firefox100",
    "--legal-comments=none",
    "--format=iife",
    "--global-name=PdfRedactionField",
    "--external:pdfjs-dist",
    `--banner:js=/*! django-pdf-redaction 1.0.0 | https://snapapp.im/annotate/django-pdf | free with its mark, license: LICENSE.md */`,
    `--outfile=${out}`,
  ],
  { stdio: "inherit" },
);

const buf = readFileSync(out);
console.log("Built", out, `${(gzipSync(buf).length / 1024).toFixed(1)} KB gzipped`, statSync(out).size, "bytes");
