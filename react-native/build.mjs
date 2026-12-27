// Builds dist/: the component for iOS and Android with the editor's page inside it as one string, the one for the web, and the types.
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { build } from "esbuild";

rmSync("dist", { recursive: true, force: true });
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const banner = { js: `/*! react-native-image-markup ${version} | https://snapapp.im/annotate/react-native | MIT, the editor in it: https://snapapp.im/annotate#license */` };

// Android's WebView updates by itself, but not on every phone: Chrome 100 is what the editor needs.
const page = await build({ entryPoints: ["src/page.ts"], bundle: true, minify: true, write: false, format: "iife", target: ["es2020", "safari15", "chrome100"], legalComments: "none", logLevel: "warning" });
const script = page.outputFiles[0].text.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");
export const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"><meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';img-src blob: data:"><title>Image editor</title><style>html,body,#editor{height:100%;margin:0;overflow:hidden;overscroll-behavior:none;-webkit-text-size-adjust:100%}</style></head><body><div id="editor"></div><script>${script}</script></body></html>`;

const common = {
  bundle: true, format: "esm", target: "es2020", jsx: "automatic", legalComments: "none", logLevel: "warning", banner,
  external: ["react", "react/jsx-runtime", "react-native", "react-native-webview", "react-native-safe-area-context", "snapapp-annotate"],
  plugins: [{ name: "page", setup(b) {
    b.onResolve({ filter: /\/page-html$/ }, () => ({ path: "page", namespace: "page" }));
    b.onLoad({ filter: /.*/, namespace: "page" }, () => ({ contents: `export default ${JSON.stringify(html)};`, loader: "js" }));
  } }],
};
await build({ ...common, entryPoints: ["src/index.tsx"], outfile: "dist/index.js" });
await build({ ...common, entryPoints: ["src/index.web.tsx"], outfile: "dist/index.web.js" });
writeFileSync("dist/page.html", html);
execFileSync("npx", ["tsc", "-p", "tsconfig.json"], { stdio: "inherit" });
for (const file of ["index.js", "index.web.js"]) console.log(file, `${(gzipSync(readFileSync(`dist/${file}`)).length / 1024).toFixed(1)} KB gzipped`);
