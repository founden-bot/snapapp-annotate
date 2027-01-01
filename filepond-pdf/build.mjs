// Builds dist/: the ESM FilePond plugin for bundlers and its TypeScript declarations.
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

await build({
  entryPoints: [path.join(here, "src/index.ts")],
  outfile: path.join(here, "dist/index.js"),
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2020",
  legalComments: "none",
  logLevel: "warning",
  external: ["pdf-redaction-editor", "filepond", "pdfjs-dist"],
  banner: {
    js: `/*! filepond-pdf-redaction ${version} | https://snapapp.im/annotate/filepond-pdf | MIT, redaction engine: https://snapapp.im/annotate/pdf#license */`,
  },
});

const tscBin = [
  path.resolve(here, "node_modules/.bin/tsc"),
  path.resolve(here, "../../node_modules/.bin/tsc"),
].find((p) => existsSync(p));
if (!tscBin) throw new Error("tsc not found");
execFileSync(tscBin, ["-p", path.join(here, "tsconfig.json")], { stdio: "inherit" });

console.log(
  "filepond-pdf-redaction dist/index.js",
  `${(gzipSync(readFileSync(path.join(here, "dist/index.js"))).length / 1024).toFixed(1)} KB gzipped`,
);
