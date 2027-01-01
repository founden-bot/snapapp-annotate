import { mkdirSync, readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { build } = require("../../../../engine/node_modules/esbuild");

mkdirSync("app/assets/javascripts/rails_pdf_redaction", { recursive: true });
const banner = {
  js: "/*! rails_pdf_redaction 1.0.0 | https://snapapp.im/annotate/rails-pdf | free with its mark, license: LICENSE.md */",
};

await build({
  entryPoints: ["../pdf/src/global.ts"],
  outfile: "app/assets/javascripts/rails_pdf_redaction/editor.js",
  bundle: true,
  minify: true,
  format: "iife",
  globalName: "PdfRedactionEditor",
  target: ["es2020", "safari15", "chrome100", "firefox100"],
  external: ["pdfjs-dist"],
  legalComments: "none",
  banner,
});

await build({
  entryPoints: ["js/field.ts"],
  outfile: "app/assets/javascripts/rails_pdf_redaction/field.js",
  bundle: true,
  minify: true,
  format: "iife",
  target: ["es2020", "safari15", "chrome100", "firefox100"],
  legalComments: "none",
  banner,
});

for (const file of [
  "app/assets/javascripts/rails_pdf_redaction/editor.js",
  "app/assets/javascripts/rails_pdf_redaction/field.js",
]) {
  const buf = readFileSync(file);
  console.log(file, `${(gzipSync(buf).length / 1024).toFixed(1)} KB gzipped`, statSync(file).size, "bytes");
}
