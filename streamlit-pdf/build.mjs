// Builds the self-contained pdf-redaction-editor IIFE bundle into the Streamlit component frontend folder.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const pdfRoot = path.resolve(here, "../pdf");
const outDir = path.join(here, "src/streamlit_pdf_redaction/frontend");
mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, "pdf-redaction-editor.global.js");

const esbuildCandidates = [
  path.resolve(here, "../../../../engine/node_modules/esbuild/bin/esbuild"),
  path.resolve(here, "../node_modules/.bin/esbuild"),
  path.resolve(pdfRoot, "node_modules/.bin/esbuild"),
];
const esbuildBin = esbuildCandidates.find((p) => existsSync(p));
if (!esbuildBin) {
  throw new Error("esbuild binary not found in workspace");
}

execFileSync(
  esbuildBin,
  [
    path.join(pdfRoot, "src/global.ts"),
    "--bundle",
    "--minify",
    "--target=es2020,safari15,chrome100,firefox100",
    "--legal-comments=none",
    "--format=iife",
    "--global-name=PdfRedactionEditor",
    "--external:pdfjs-dist",
    `--outfile=${out}`,
  ],
  { stdio: "inherit" },
);
console.log("Built", out, statSync(out).size, "bytes");
