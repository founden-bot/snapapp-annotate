// Builds dist/index.js (Dropzone 5/6) and dist/react.js (react-dropzone hook) plus TypeScript declarations.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const esbuildPath = [
  path.resolve(here, "../../../../engine/node_modules/esbuild"),
  path.resolve(here, "node_modules/esbuild"),
].find((p) => existsSync(p));
if (!esbuildPath) throw new Error("esbuild not found");
const { build } = require(esbuildPath);

rmSync(path.join(here, "dist"), { recursive: true, force: true });
const { version } = JSON.parse(readFileSync(path.join(here, "package.json"), "utf8"));
const banner = {
  js: `/*! dropzone-pdf-redaction ${version} | https://snapapp.im/annotate/dropzone-pdf | MIT, redaction engine: https://snapapp.im/annotate/pdf#license */`,
};

await build({
  entryPoints: [path.join(here, "src/index.ts")],
  outfile: path.join(here, "dist/index.js"),
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2020",
  legalComments: "none",
  logLevel: "warning",
  external: ["pdf-redaction-editor", "dropzone", "pdfjs-dist"],
  banner,
});

await build({
  entryPoints: [path.join(here, "src/react.ts")],
  outfile: path.join(here, "dist/react.js"),
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2020",
  legalComments: "none",
  logLevel: "warning",
  external: ["pdf-redaction-editor", "react", "pdfjs-dist"],
  banner,
});

const tscBin = [
  path.resolve(here, "node_modules/.bin/tsc"),
  path.resolve(here, "../../node_modules/.bin/tsc"),
].find((p) => existsSync(p));
if (!tscBin) throw new Error("tsc not found");
execFileSync(tscBin, ["-p", path.join(here, "tsconfig.json")], { stdio: "inherit" });

for (const file of ["index.js", "react.js"]) {
  console.log(
    `dropzone-pdf-redaction dist/${file}`,
    `${(gzipSync(readFileSync(path.join(here, "dist", file))).length / 1024).toFixed(1)} KB gzipped`,
  );
}
