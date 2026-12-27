// Builds the two scripts of the Django and Rails packages: a small one for every page with a form, and the editor, fetched when a picture is opened.
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const common = { bundle: true, minify: true, target: ["es2020", "safari15", "chrome100", "firefox100"], legalComments: "none", logLevel: "warning" };
for (const [name, folder] of [["django-image-annotation", "../django/src/django_image_annotation/static/django_image_annotation/"], ["rails_image_annotation", "../rails/app/assets/javascripts/rails_image_annotation/"]]) {
  mkdirSync(at(folder), { recursive: true });
  const banner = (what) => ({ js: `/*! ${name} | https://snapapp.im/annotate | ${what} */` });
  await build({ ...common, entryPoints: [at("../src/index.ts")], outfile: at(`${folder}editor.js`), format: "esm", banner: banner("SnapApp Annotate, free with its mark, license: LICENSE.md") });
  await build({ ...common, entryPoints: [at("field.ts")], outfile: at(`${folder}field.js`), format: "iife", banner: banner("MIT") });
  for (const file of ["field.js", "editor.js"]) console.log(name, file, statSync(at(folder + file)).size, `${(gzipSync(readFileSync(at(folder + file))).length / 1024).toFixed(1)} KB gzipped`);
}
