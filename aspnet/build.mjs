import { build } from "esbuild";
import { readFileSync } from "node:fs";

const project = readFileSync("src/SnapApp.AspNetCore.ImageEditor.csproj", "utf8");
const version = /<Version>(.+)<\/Version>/.exec(project)[1];
await build({
  entryPoints: ["js/register.ts"], outfile: "src/wwwroot/image-editor.js", bundle: true,
  minify: true, format: "esm", target: ["es2020", "safari15", "chrome100", "firefox100"],
  banner: { js: `/*! SnapApp.AspNetCore.ImageEditor ${version} | https://snapapp.im/annotate/aspnet-core | free with the mark, see LICENSE.md */` },
});
