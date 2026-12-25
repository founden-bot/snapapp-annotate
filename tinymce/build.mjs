// Builds dist/: the ESM plugin for bundlers, an IIFE bundle for a <script> tag, and TypeScript declarations.
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

rmSync("dist", { recursive: true, force: true });
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const common = {
  bundle: true,
  minify: true,
  target: "es2020",
  legalComments: "none",
  logLevel: "warning",
  banner: {
    js: `/*! tinymce-image-editor ${version} | https://snapapp.im/annotate/tinymce | MIT, the editor in it: https://snapapp.im/annotate#license */`,
  },
};
await build({ ...common, entryPoints: ["src/index.ts"], outfile: "dist/index.js", format: "esm", external: ["snapapp-annotate", "tinymce"] });
await build({ ...common, entryPoints: ["src/global.ts"], outfile: "dist/tinymce-image-editor.min.js", format: "iife" });
execFileSync("npx", ["tsc", "-p", "tsconfig.json"], { stdio: "inherit" });
for (const file of ["index.js", "tinymce-image-editor.min.js"]) {
  console.log(file, `${(gzipSync(readFileSync(`dist/${file}`)).length / 1024).toFixed(1)} KB gzipped`);
}
