/** Scoped neutral styles for pdf-redaction-editor. Designed for 320px+ viewports with zero horizontal scroll. */
export const EDITOR_CSS = `
.pre-root, .pre-root * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
.pre-root { display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 460px; background: #f8fafc; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; position: relative; }
.pre-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 10px 12px; background: #ffffff; border-bottom: 1px solid #e2e8f0; }
.pre-group { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.pre-sep { width: 1px; height: 22px; background: #e2e8f0; margin: 0 4px; }
.pre-btn { appearance: none; display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-height: 34px; padding: 6px 10px; border: 1px solid #e2e8f0; border-radius: 10px; background: #ffffff; color: #0f172a; font-size: 13px; font-weight: 500; line-height: 1; cursor: pointer; transition: background 0.12s, border-color 0.12s; white-space: nowrap; }
.pre-btn:hover:not(:disabled) { background: #f1f5f9; border-color: #cbd5e1; }
.pre-btn:focus-visible { outline: 2px solid #0f172a; outline-offset: 2px; }
.pre-btn:disabled { opacity: 0.45; cursor: not-allowed; }
.pre-btn[aria-pressed="true"], .pre-btn.pre-active { background: #0f172a; color: #ffffff; border-color: #0f172a; }
.pre-btn-primary { background: #0f172a; color: #ffffff; border-color: #0f172a; font-weight: 600; }
.pre-btn-primary:hover:not(:disabled) { background: #1e293b; border-color: #1e293b; }
.pre-btn-danger { color: #b91c1c; border-color: #fecaca; background: #fef2f2; }
.pre-btn-danger:hover:not(:disabled) { background: #fee2e2; border-color: #fca5a5; }
.pre-spacer { flex: 1 1 8px; }
.pre-search-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 12px; background: #ffffff; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
.pre-input { min-height: 34px; min-width: 140px; flex: 1 1 160px; max-width: 280px; padding: 6px 10px; border: 1px solid #cbd5e1; border-radius: 10px; background: #ffffff; color: #0f172a; font-size: 13px; }
.pre-input:focus { outline: 2px solid #0f172a; outline-offset: 1px; border-color: #0f172a; }
.pre-select { min-height: 34px; padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 10px; background: #ffffff; color: #0f172a; font-size: 13px; font-weight: 500; cursor: pointer; }
.pre-matches { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 12px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; font-size: 12px; }
.pre-pill { display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border-radius: 999px; border: 1px solid #cbd5e1; background: #ffffff; color: #0f172a; font-size: 12px; cursor: pointer; }
.pre-pill:hover { background: #f1f5f9; }
.pre-pill-kind { font-weight: 600; text-transform: uppercase; font-size: 10px; letter-spacing: 0.04em; color: #475569; }
.pre-stage { flex: 1 1 auto; overflow: auto; display: flex; justify-content: center; align-items: flex-start; padding: 16px; position: relative; min-height: 300px; }
.pre-canvas-wrap { position: relative; display: inline-block; background: #ffffff; box-shadow: 0 4px 20px rgba(15, 23, 42, 0.12); border-radius: 4px; touch-action: none; max-width: 100%; }
.pre-canvas { display: block; max-width: 100%; height: auto; cursor: crosshair; user-select: none; border-radius: 4px; }
.pre-canvas.pre-cursor-select { cursor: default; }
.pre-canvas.pre-cursor-text { cursor: text; }
.pre-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; background: #ffffff; border-top: 1px solid #e2e8f0; font-size: 12px; color: #475569; }
.pre-pages { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.pre-page-btn { min-width: 30px; min-height: 30px; padding: 2px 8px; border-radius: 8px; border: 1px solid #e2e8f0; background: #ffffff; color: #0f172a; font-size: 12px; font-weight: 500; cursor: pointer; }
.pre-page-btn.pre-active { background: #0f172a; color: #ffffff; border-color: #0f172a; }
.pre-badge { display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border-radius: 999px; border: 1px solid #e2e8f0; background: #ffffff; color: #334155; font-size: 11px; font-weight: 600; text-decoration: none; }
.pre-badge:hover { background: #f1f5f9; color: #0f172a; }
.pre-status { font-size: 12px; color: #334155; }
.pre-loading { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(248, 250, 252, 0.88); font-size: 14px; font-weight: 500; color: #0f172a; z-index: 10; }
.pre-modal-backdrop { position: fixed; inset: 0; z-index: 99999; background: rgba(15, 23, 42, 0.65); display: flex; align-items: center; justify-content: center; padding: 16px; }
.pre-modal-panel { width: min(1120px, 100%); height: min(92vh, 880px); display: flex; }
@media (max-width: 640px) {
  .pre-sep { display: none; }
  .pre-stage { padding: 10px; }
  .pre-modal-backdrop { padding: 8px; }
}
`;

let stylesInjected = false;

export function ensureStyles(target: Document | ShadowRoot = document): void {
  if (target instanceof Document) {
    if (stylesInjected && target.getElementById("pre-editor-styles")) return;
    const style = target.createElement("style");
    style.id = "pre-editor-styles";
    style.textContent = EDITOR_CSS;
    target.head.appendChild(style);
    stylesInjected = true;
    return;
  }
  if (target.getElementById("pre-editor-styles")) return;
  const style = document.createElement("style");
  style.id = "pre-editor-styles";
  style.textContent = EDITOR_CSS;
  target.appendChild(style);
}
