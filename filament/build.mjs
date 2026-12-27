// Builds resources/dist/: a small file for every page (the FilePond plugin), and the editor, fetched when a picture is opened.
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

const { version } = JSON.parse(readFileSync("package.json", "utf8")), entry = fileURLToPath(new URL("js/image-annotation.ts", import.meta.url));
const common = { bundle: true, minify: true, target: ["es2020", "safari15", "chrome100", "firefox100"], legalComments: "none", logLevel: "warning" };
const banner = (what) => ({ js: `/*! filament-image-annotation ${version} | https://snapapp.im/annotate | ${what} */` });
await build({ ...common, entryPoints: ["../src/index.ts"], outfile: "resources/dist/editor.js", format: "esm", banner: banner("SnapApp Annotate, free with its mark, license: LICENSE.md") });
await build({
  ...common, entryPoints: [entry], outfile: "resources/dist/image-annotation.js", format: "iife", banner: banner("MIT"),
  // The plugin's `annotate` is the one that fetches the editor first.
  plugins: [{ name: "later", setup: (now) => { now.onResolve({ filter: /^snapapp-annotate$/ }, () => ({ path: entry })); } }],
});
for (const file of ["image-annotation.js", "editor.js"]) console.log(file, statSync(`resources/dist/${file}`).size, `${(gzipSync(readFileSync(`resources/dist/${file}`)).length / 1024).toFixed(1)} KB gzipped`);
