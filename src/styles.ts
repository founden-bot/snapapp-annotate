export const CSS: string = `
:host{display:block;contain:content}
:host([hidden]){display:none}
.root{--accent:var(--annotate-accent,#0075de);--accent-ink:var(--annotate-accent-text,#fff);--bg:var(--annotate-background,#eef2f7);--panel:var(--annotate-panel,#fff);--ink:var(--annotate-text,#1d2733);--soft:color-mix(in srgb,var(--ink) 9%,transparent);--edge:color-mix(in srgb,var(--ink) 14%,transparent);--round:var(--annotate-radius,10px);
position:relative;display:grid;grid-template:"left tools right" auto "stage stage stage" minmax(0,1fr) "options options options" auto/1fr auto 1fr;width:100%;height:100%;min-height:260px;overflow:hidden;background:var(--bg);color:var(--ink);font:500 13px/1.3 var(--annotate-font,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif);-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;box-sizing:border-box}
.root *{box-sizing:border-box}
.dark{--bg:var(--annotate-background,#12161c);--panel:var(--annotate-panel,#1d232c);--ink:var(--annotate-text,#e9eef5);color-scheme:dark}
.left,.right,.tools,.options{display:flex;align-items:center;gap:2px;min-width:0;background:var(--panel);padding:8px}
.left,.right,.tools{border-bottom:1px solid var(--edge)}
.left{grid-area:left}.right{grid-area:right;justify-content:flex-end;gap:8px}.tools{grid-area:tools;justify-content:center}
.options{grid-area:options;border-top:1px solid var(--edge);gap:6px;min-height:52px}
.options .gap{width:1px;height:22px;background:var(--edge);flex:none;margin:0 4px}
.options .push{flex:1}
button{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;flex:none;min-width:36px;height:36px;border-radius:var(--round);cursor:pointer;color:inherit;font:inherit;position:relative}
button:hover{background:var(--soft)}
button:focus-visible,.stage:focus-visible,a:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.stage:focus-visible{outline-offset:-3px}
.hand .stage:focus-visible{outline:none}
button[aria-pressed=true],button[aria-checked=true].style{background:color-mix(in srgb,var(--accent) 15%,transparent);color:var(--accent)}
button:disabled{opacity:.35;cursor:default;background:none}
button.word{padding:0 14px}
button.ratio{padding:0 9px;font-variant-numeric:tabular-nums}
button.word.style{background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent)}
button.done{background:var(--accent);color:var(--accent-ink)}
button.done:hover{background:color-mix(in srgb,var(--accent) 88%,#000)}
button.done:disabled{opacity:.5}
svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
.solid{fill:currentColor;stroke:none}
.swatch{min-width:30px;width:30px;height:36px}
.swatch::before{content:"";width:20px;height:20px;border-radius:50%;background:var(--c);box-shadow:inset 0 0 0 1px rgba(0,0,0,.18)}
.dark .swatch::before{box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)}
.swatch[aria-checked=true]::after{content:"";position:absolute;width:28px;height:28px;border-radius:50%;border:2px solid var(--accent)}
.dot{min-width:30px;width:30px}
.dot::before{content:"";width:var(--d);height:var(--d);border-radius:50%;background:currentColor;opacity:.55}
.dot[aria-checked=true]::before{opacity:1;background:var(--accent)}
.group{display:flex;align-items:center;flex:none}
.zoom{min-width:52px;font-variant-numeric:tabular-nums}
.stage{grid-area:stage;position:relative;overflow:hidden;touch-action:none;outline:none;cursor:crosshair}
.stage.select{cursor:default}
canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
textarea{position:absolute;margin:0;padding:0;border:0;outline:2px solid var(--accent);outline-offset:4px;border-radius:2px;background:transparent;resize:none;overflow:hidden;white-space:pre;line-height:1.25;font-weight:600;-webkit-user-select:text;user-select:text;touch-action:auto;cursor:text}
textarea[hidden]{display:none}
.mark{position:absolute;inset-block-end:8px;inset-inline-end:8px;display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px 0 6px;border-radius:12px;background:#fff;color:#334155;font-size:11px;font-weight:600;text-decoration:none;box-shadow:0 0 0 1px rgba(15,23,42,.1),0 2px 6px rgba(15,23,42,.12)}
.mark:hover{color:#0075de}
.mark svg{width:14px;height:14px}
.note{position:absolute;inset-block-start:10px;inset-inline:0;width:fit-content;max-width:calc(100% - 20px);margin:0 auto;padding:9px 14px;border-radius:var(--round);background:#b42318;color:#fff;box-shadow:0 4px 14px rgba(8,12,22,.25);pointer-events:none}
.note[hidden]{display:none}
.say{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.narrow{grid-template:"left right" auto "stage stage" minmax(0,1fr) "options options" auto "tools tools" auto/auto 1fr}
.narrow .left,.narrow .right{padding:6px 8px}
.narrow .options{overflow-x:auto;scrollbar-width:none;padding:4px 8px;min-height:48px}
.narrow .options .push{flex:0}
.narrow .tools{border-bottom:0;border-top:1px solid var(--edge);overflow-x:auto;justify-content:flex-start;scrollbar-width:none;padding:4px 8px calc(6px + env(safe-area-inset-bottom,0px))}
.narrow .tools button{min-width:42px;height:42px}
.narrow .zooms{display:none}
dialog{width:100vw;max-width:none;height:100vh;height:100dvh;max-height:none;margin:0;padding:0;border:0;background:none;overflow:hidden}
dialog::backdrop{background:rgba(8,12,22,.55)}
@media (min-width:900px) and (min-height:620px){dialog{width:calc(100vw - 48px);height:calc(100dvh - 48px);margin:auto;border-radius:16px;box-shadow:0 24px 80px rgba(8,12,22,.4)}}
@media (forced-colors:active){button[aria-pressed=true],button[aria-checked=true]{outline:2px solid Highlight}.swatch::before,.dot::before{forced-color-adjust:none}}
`;

let sheet: CSSStyleSheet | null = null;
/** Styles as a constructed sheet, which a strict Content-Security-Policy allows where a <style> element is refused. */
export function dress(root: ShadowRoot): void {
  if ("adoptedStyleSheets" in root && typeof CSSStyleSheet === "function") {
    try {
      if (!sheet) { sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); }
      root.adoptedStyleSheets = [sheet];
      return;
    } catch { /* an older browser: the element below */ }
  }
  const style = document.createElement("style");
  style.textContent = CSS;
  root.append(style);
}
