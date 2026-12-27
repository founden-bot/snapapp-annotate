// Builds dist/: four ES modules that share their code, one script for a <script> tag, and the types.
import { execFileSync } from "node:child_process";
import { readdirSync, rmSync, statSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

rmSync("dist", { recursive: true, force: true });
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const banner = { js: `/*! SnapApp Annotate ${version} | https://snapapp.im/annotate | free with its mark, licence: LICENSE.md */` };
const common = { bundle: true, minify: true, target: ["es2020", "safari15", "chrome100", "firefox100"], legalComments: "none", banner, logLevel: "warning" };
await build({ ...common, entryPoints: ["src/index.ts", "src/element.ts", "src/react.tsx", "src/vue.ts"], outdir: "dist", format: "esm", splitting: true, chunkNames: "shared-[hash]", external: ["react", "react/jsx-runtime", "vue"], jsx: "automatic" });
await build({ ...common, entryPoints: ["src/global.ts"], outfile: "dist/snapapp-annotate.global.js", format: "iife", globalName: "SnapAppAnnotate" });
// For forms that a server renders: one script tag, and every <input type="file" data-image-annotation> gets the editor.
await build({ ...common, entryPoints: ["form-field/field.ts"], outfile: "dist/field.js", format: "iife" });
execFileSync("npx", ["tsc", "-p", "tsconfig.build.json"], { stdio: "inherit" });
// TypeScript with "moduleResolution": "node16" or "nodenext" finds a neighbouring file only by its whole name.
for (const file of readdirSync("dist").filter((name) => name.endsWith(".d.ts"))) writeFileSync(`dist/${file}`, readFileSync(`dist/${file}`, "utf8").replace(/((?:from|import)\s*\(?\s*["'])(\.\.?\/[^"']+?)(["'])/g, (all, before, path, after) => /\.js$/.test(path) ? all : `${before}${path}.js${after}`));
for (const file of ["index.js", "react.js", "vue.js", "element.js", "snapapp-annotate.global.js", "field.js"]) console.log(file, `${(gzipSync(readFileSync(`dist/${file}`)).length / 1024).toFixed(1)} KB gzipped`, statSync(`dist/${file}`).size);
