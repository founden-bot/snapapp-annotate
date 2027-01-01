// Builds dist/: ESM entry points (index, react, element, field), IIFE bundles, and TypeScript declarations.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const esbuildPath = [
  path.resolve(here, "../../../../engine/node_modules/esbuild"),
  path.resolve(here, "../node_modules/esbuild"),
].find((p) => existsSync(p));
if (!esbuildPath) throw new Error("esbuild not found");
const { build } = require(esbuildPath);

rmSync("dist", { recursive: true, force: true });
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const bannerText = `/*! pdf-redaction-editor ${version} | https://snapapp.im/annotate/pdf | free with its mark, license: LICENSE.md */`;

const common = {
  bundle: true,
  minify: true,
  target: ["es2020", "safari15", "chrome100", "firefox100"],
  legalComments: "none",
  logLevel: "warning",
};

await build({
  ...common,
  banner: { js: bannerText },
  entryPoints: ["src/index.ts", "src/element.ts", "src/field.ts"],
  outdir: "dist",
  format: "esm",
  splitting: true,
  chunkNames: "shared-[hash]",
  external: ["pdfjs-dist"],
});

await build({
  ...common,
  entryPoints: ["src/react.tsx"],
  outfile: "dist/react.js",
  format: "esm",
  jsx: "automatic",
  external: ["react", "react-dom", "react/jsx-runtime", "pdfjs-dist", "./index.js"],
  banner: { js: `"use client";\n${bannerText}` },
});

const reactBuilt = readFileSync("dist/react.js", "utf8");
if (!reactBuilt.startsWith('"use client"')) {
  throw new Error('dist/react.js must start with "use client" for Next.js App Router compatibility');
}

await build({
  ...common,
  banner: { js: bannerText },
  entryPoints: ["src/global.ts"],
  outfile: "dist/pdf-redaction-editor.global.js",
  format: "iife",
  globalName: "PdfRedactionEditor",
  external: ["pdfjs-dist"],
});

await build({
  ...common,
  banner: { js: bannerText },
  entryPoints: ["src/field.ts"],
  outfile: "dist/field.min.js",
  format: "iife",
  globalName: "PdfRedactionField",
  external: ["pdfjs-dist"],
});

const tscBin = [
  path.resolve(here, "../node_modules/.bin/tsc"),
  path.resolve(here, "../../node_modules/.bin/tsc"),
].find((p) => existsSync(p));
if (!tscBin) throw new Error("tsc not found");
execFileSync(tscBin, ["-p", "tsconfig.json"], { stdio: "inherit" });

for (const file of readdirSync("dist").filter((name) => name.endsWith(".d.ts"))) {
  const full = `dist/${file}`;
  const updated = readFileSync(full, "utf8").replace(
    /((?:from|import)\s*\(?\s*["'])(\.\.?\/[^"']+?)(["'])/g,
    (all, before, path, after) => (/\.js$/.test(path) ? all : `${before}${path}.js${after}`),
  );
  writeFileSync(full, updated);
}

for (const file of ["index.js", "react.js", "element.js", "field.js", "field.min.js", "pdf-redaction-editor.global.js"]) {
  const buf = readFileSync(`dist/${file}`);
  console.log(file, `${(gzipSync(buf).length / 1024).toFixed(1)} KB gzipped`, statSync(`dist/${file}`).size, "bytes");
}
