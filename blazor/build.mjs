// Builds the browser half into src/wwwroot/, which the package carries as _content/Blazor.ImageEditor/image-editor.js.
import { readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

const version = /<Version>(.+)<\/Version>/.exec(readFileSync("src/Blazor.ImageEditor.csproj", "utf8"))[1];
const outfile = "src/wwwroot/image-editor.js";
await build({
  entryPoints: ["js/image-editor.ts"], outfile, bundle: true, minify: true, format: "esm", target: ["es2020", "safari15", "chrome100", "firefox100"], legalComments: "none", logLevel: "warning",
  banner: { js: `/*! Blazor.ImageEditor ${version} | https://snapapp.im/annotate/blazor | free with its mark, licence: LICENSE.md */` },
});
console.log(outfile, statSync(outfile).size, `${(gzipSync(readFileSync(outfile)).length / 1024).toFixed(1)} KB gzipped`);
