// node test/build.mjs <17|22> : the test app in a fresh folder, with the package from dist/, into test/dist.
import { execFileSync } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const major = process.argv[2] ?? "22", here = path.resolve(import.meta.dirname, ".."), old = Number(major) < 20;
const at = fs.mkdtempSync(path.join(os.tmpdir(), "ngx-")), run = (command, ...args) => execFileSync(command, args, { cwd: at, stdio: "inherit", env: { ...process.env, NG_CLI_ANALYTICS: "false" } });
fs.cpSync(path.join(here, "test/app"), path.join(at, "src"), { recursive: true });
const packed = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", at], { cwd: path.join(here, "dist") }))[0].filename;
fs.writeFileSync(path.join(at, "package.json"), JSON.stringify({ name: "t", private: true }));
const angular = ["core", "common", "compiler", "platform-browser", ...(old ? [] : ["compiler-cli", "build", "cli"])].map((name) => `@angular/${name}@${major}`);
run("npm", "install", "--no-audit", "--no-fund", ...angular, `./${packed}`, "rxjs@7", "tslib", ...(old ? ["zone.js@0.14", "esbuild"] : ["typescript@~6.0"]));
const out = path.join(here, "test/dist"); fs.rmSync(out, { recursive: true, force: true });
if (old) {
  // The oldest Angular, with zone.js, compiled in the browser. async becomes generators, as Angular's own tool makes it for zone.js.
  fs.writeFileSync(path.join(at, "src/tsconfig.json"), JSON.stringify({ compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false, target: "ES2022" } }));
  run("npx", "esbuild", "src/main-zone.ts", "--bundle", "--format=esm", "--supported:async-await=false", `--outfile=${out}/main.js`, "--tsconfig=src/tsconfig.json");
  fs.writeFileSync(path.join(out, "index.html"), fs.readFileSync(path.join(at, "src/index.html"), "utf8").replace("</body>", '<script type="module" src="main.js"></script></body>'));
} else {
  fs.rmSync(path.join(at, "src/main-zone.ts"));
  fs.writeFileSync(path.join(at, "angular.json"), JSON.stringify({ version: 1, projects: { t: { projectType: "application", root: "", sourceRoot: "src", architect: { build: { builder: "@angular/build:application", options: { outputPath: { base: out, browser: "" }, index: "src/index.html", browser: "src/main.ts", tsConfig: "tsconfig.json", outputHashing: "none" } } } } } }));
  fs.writeFileSync(path.join(at, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "ES2022", module: "preserve", moduleResolution: "bundler", lib: ["ES2022", "DOM"], strict: true, skipLibCheck: true, experimentalDecorators: true, importHelpers: true }, angularCompilerOptions: { strictTemplates: true }, files: ["src/main.ts"] }));
  run("npx", "ng", "build");
}
fs.rmSync(at, { recursive: true, force: true });
