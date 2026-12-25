// Builds dist/: the plugin for a bundler, one file with the editor in it for a <script> tag, and the types.
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

rmSync("dist", { recursive: true, force: true });
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const common = { bundle: true, minify: true, target: "es2020", legalComments: "none", logLevel: "warning", banner: { js: `/*! filepond-image-editor ${version} | https://snapapp.im/annotate/filepond | MIT, the editor in it: https://snapapp.im/annotate#license */` } };
await build({ ...common, entryPoints: ["src/index.ts"], outfile: "dist/index.js", format: "esm", external: ["snapapp-annotate", "filepond"] });
await build({ ...common, entryPoints: ["src/global.ts"], outfile: "dist/filepond-image-editor.min.js", format: "iife" });
execFileSync("npx", ["tsc", "-p", "tsconfig.json"], { stdio: "inherit" });
for (const file of ["index.js", "filepond-image-editor.min.js"]) console.log(file, `${(gzipSync(readFileSync(`dist/${file}`)).length / 1024).toFixed(1)} KB gzipped`);
