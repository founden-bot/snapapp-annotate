// Builds dist/: the core BlockNote plugin, the React hook/component entry, and TypeScript declarations.
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

rmSync("dist", { recursive: true, force: true });
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const common = {
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2020",
  external: ["snapapp-annotate", "@blocknote/core", "react"],
  legalComments: "none",
  logLevel: "warning",
  banner: {
    js: `/*! blocknote-image-editor ${version} | https://snapapp.im/annotate/blocknote | MIT, the editor in it: https://snapapp.im/annotate#license */`,
  },
};
await build({ ...common, entryPoints: ["src/index.ts"], outfile: "dist/index.js" });
await build({ ...common, entryPoints: ["src/react.ts"], outfile: "dist/react.js" });
execFileSync("npx", ["tsc", "-p", "tsconfig.json"], { stdio: "inherit" });
for (const file of ["index.js", "react.js"]) {
  console.log(file, `${(gzipSync(readFileSync(`dist/${file}`)).length / 1024).toFixed(1)} KB gzipped`);
}
