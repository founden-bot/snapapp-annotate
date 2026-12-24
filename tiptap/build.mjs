// Builds dist/: the extension for a bundler, and its types.
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

rmSync("dist", { recursive: true, force: true });
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
await build({ entryPoints: ["src/index.ts"], outfile: "dist/index.js", bundle: true, minify: true, format: "esm", target: "es2020", legalComments: "none", logLevel: "warning", external: ["@tiptap/*", "snapapp-annotate"], banner: { js: `/*! tiptap-image-editor ${version} | https://snapapp.im/annotate/tiptap | MIT */` } });
execFileSync("npx", ["tsc", "-p", "tsconfig.json"], { stdio: "inherit" });
console.log("index.js", `${(gzipSync(readFileSync("dist/index.js")).length / 1024).toFixed(1)} KB gzipped`);
