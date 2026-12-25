// Builds dist/: the ESM plugin for bundlers and TypeScript declarations.
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

rmSync("dist", { recursive: true, force: true });
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
await build({
  entryPoints: ["src/index.ts"],
  outfile: "dist/index.js",
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2020",
  external: ["snapapp-annotate", "ckeditor5"],
  legalComments: "none",
  logLevel: "warning",
  banner: {
    js: `/*! ckeditor5-image-editor ${version} | https://snapapp.im/annotate/ckeditor5 | MIT, the editor in it: https://snapapp.im/annotate#license */`,
  },
});
execFileSync("npx", ["tsc", "-p", "tsconfig.json"], { stdio: "inherit" });
console.log("index.js", `${(gzipSync(readFileSync("dist/index.js")).length / 1024).toFixed(1)} KB gzipped`);
