/**
 * Interactive multi-page browser PDF redaction and annotation editor.
 *
 * - Renders pages locally via PDF.js (zero upload).
 * - Supports solid black/white redaction, cryptographic mosaic, box, arrow, highlight, and text callouts.
 * - Built-in automatic PII detection (emails, SSNs, Luhn cards, phones, IBANs) and multi-page text search.
 * - Exports a permanently flattened PDF with zero surviving text streams or metadata and verifies 0 leaks.
 */
import { verifyLicense } from "./license";
import {
  deriveRedactedFileName,
  exportDocumentToCleanPdf,
  markBounds,
  paintMarksOnCanvas,
  readPdfSourceBytes,
  resolvePdfJs,
} from "./pdf-loader";
import { detectMatchesInDocument } from "./pii";
import { ensureStyles } from "./styles";
import type {
  EditorTool,
  NormalizedRect,
  PdfJsDocumentLike,
  PdfJsLike,
  PdfMark,
  PdfRedactionResult,
  PdfRedactorInstance,
  PdfRedactorOptions,
  PdfSource,
  PiiKind,
  PiiMatch,
  RedactionStyle,
} from "./types";

const MAX_HISTORY = 100;

function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

export function createPdfRedactor(
  container: HTMLElement,
  source: PdfSource,
  options: PdfRedactorOptions = {},
): PdfRedactorInstance {
  const rootNode = container.getRootNode();
  ensureStyles(rootNode instanceof ShadowRoot ? rootNode : document);

  let destroyed = false;
  let pdfjs: PdfJsLike | null = null;
  let doc: PdfJsDocumentLike | null = null;
  let sourceName = options.fileName || "document.pdf";
  let currentPage = 1;
  let zoom = 1;
  let dpi = options.dpi ?? 150;
  let activeTool: EditorTool = options.initialTool ?? "redact-black";
  let marks: PdfMark[] = options.initialMarks ? options.initialMarks.map((m) => ({ ...m })) : [];
  let undoStack: PdfMark[][] = [];
  let redoStack: PdfMark[][] = [];
  let selectedId: string | null = null;
  let pendingMatches: PiiMatch[] = [];
  let licensed = false;
  let basePageCanvas: HTMLCanvasElement | null = null;

  // Build DOM shell
  container.innerHTML = "";
  const root = el("div", { class: "pre-root", role: "region", "aria-label": "PDF Redaction Editor" });
  const toolbar = el("div", { class: "pre-toolbar" });
  const searchBar = el("div", { class: "pre-search-bar" });
  const matchesBar = el("div", { class: "pre-matches", style: "display:none" });
  const stage = el("div", { class: "pre-stage" });
  const canvasWrap = el("div", { class: "pre-canvas-wrap" });
  const canvas = el("canvas", { class: "pre-canvas" });
  const footer = el("div", { class: "pre-footer" });
  const loadingOverlay = el("div", { class: "pre-loading" }, "Loading PDF locally...");

  canvasWrap.appendChild(canvas);
  stage.appendChild(canvasWrap);
  root.append(toolbar, searchBar, matchesBar, stage, footer, loadingOverlay);
  container.appendChild(root);

  // Tool buttons
  const toolSpecs: { id: EditorTool; label: string; title: string }[] = [
    { id: "redact-black", label: "Redact", title: "Solid black permanent redaction" },
    { id: "redact-white", label: "Whiteout", title: "Solid white permanent redaction" },
    { id: "mosaic", label: "Mosaic", title: "Cryptographic non-reversible mosaic" },
    { id: "box", label: "Box", title: "Draw red outline box" },
    { id: "arrow", label: "Arrow", title: "Draw pointer arrow" },
    { id: "highlight", label: "Highlight", title: "Highlight area" },
    { id: "text", label: "Text", title: "Add text note" },
    { id: "select", label: "Select", title: "Select and remove marks" },
  ];

  const toolGroup = el("div", { class: "pre-group", role: "group", "aria-label": "Tools" });
  const toolButtons = new Map<EditorTool, HTMLButtonElement>();
  for (const spec of toolSpecs) {
    const btn = el("button", { type: "button", class: "pre-btn", title: spec.title, "data-tool": spec.id }, spec.label);
    btn.addEventListener("click", () => setTool(spec.id));
    toolButtons.set(spec.id, btn);
    toolGroup.appendChild(btn);
  }

  const undoBtn = el("button", { type: "button", class: "pre-btn", title: "Undo (Ctrl/Cmd+Z)" }, "Undo");
  const redoBtn = el("button", { type: "button", class: "pre-btn", title: "Redo (Ctrl/Cmd+Shift+Z)" }, "Redo");
  const deleteBtn = el("button", { type: "button", class: "pre-btn pre-btn-danger", style: "display:none" }, "Delete");
  const dpiSelect = el("select", { class: "pre-select", "aria-label": "Export DPI" });
  for (const val of [150, 200, 300]) {
    const opt = el("option", { value: String(val) }, `${val} DPI`);
    if (val === dpi) opt.selected = true;
    dpiSelect.appendChild(opt);
  }
  dpiSelect.addEventListener("change", () => {
    dpi = Number(dpiSelect.value) || 150;
  });

  const cancelBtn = options.onCancel
    ? el("button", { type: "button", class: "pre-btn" }, options.cancelLabel || "Cancel")
    : null;
  const saveBtn = el("button", { type: "button", class: "pre-btn pre-btn-primary", "data-action": "save" }, options.saveLabel || "Export Clean PDF");

  const historyGroup = el("div", { class: "pre-group" });
  historyGroup.append(undoBtn, redoBtn, deleteBtn);

  const actionGroup = el("div", { class: "pre-group" });
  actionGroup.append(dpiSelect);
  if (cancelBtn) actionGroup.append(cancelBtn);
  actionGroup.append(saveBtn);

  toolbar.append(toolGroup, el("span", { class: "pre-sep" }), historyGroup, el("span", { class: "pre-spacer" }), actionGroup);

  // Search & Auto-PII bar
  const findPiiBtn = el("button", { type: "button", class: "pre-btn", "data-action": "find-pii" }, "Find PII");
  const searchInput = el("input", {
    type: "search",
    class: "pre-input",
    placeholder: "Search text across all pages to redact...",
    "aria-label": "Search text to redact",
  });
  const searchBtn = el("button", { type: "button", class: "pre-btn", "data-action": "search-text" }, "Find");
  const statusEl = el("span", { class: "pre-status" }, "0 redactions");
  searchBar.append(findPiiBtn, searchInput, searchBtn, el("span", { class: "pre-spacer" }), statusEl);

  // Footer: page switcher + zoom + subtle SnapApp badge (removed with valid license key)
  const pagesWrap = el("div", { class: "pre-pages" });
  const zoomGroup = el("div", { class: "pre-group" });
  const zoomOutBtn = el("button", { type: "button", class: "pre-btn", "aria-label": "Zoom out" }, "-");
  const zoomLabel = el("span", { class: "pre-status" }, "100%");
  const zoomInBtn = el("button", { type: "button", class: "pre-btn", "aria-label": "Zoom in" }, "+");
  zoomGroup.append(zoomOutBtn, zoomLabel, zoomInBtn);

  const badge = el(
    "a",
    {
      class: "pre-badge",
      href: "https://snapapp.im/annotate/pdf?utm_source=editor&utm_medium=mark",
      target: "_blank",
      rel: "noopener noreferrer",
      "data-snapapp-mark": "true",
    },
    "SnapApp",
  );
  footer.append(pagesWrap, zoomGroup, badge);

  // Verify offline license asynchronously
  void verifyLicense(options.licenseKey).then((valid) => {
    licensed = Boolean(valid);
    if (licensed && badge.parentElement) {
      badge.remove();
    }
  });

  function setTool(tool: EditorTool): void {
    activeTool = tool;
    if (tool !== "select") selectedId = null;
    for (const [id, btn] of toolButtons.entries()) {
      const active = id === tool;
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      btn.classList.toggle("pre-active", active);
    }
    canvas.classList.toggle("pre-cursor-select", tool === "select");
    canvas.classList.toggle("pre-cursor-text", tool === "text");
    syncToolbarState();
    redrawCanvas();
  }

  function pushUndoSnapshot(): void {
    undoStack.push(marks.map((m) => ({ ...m })));
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack = [];
  }

  function notifyMarksChanged(): void {
    syncToolbarState();
    renderPageNav();
    redrawCanvas();
    options.onChange?.(marks.map((m) => ({ ...m })));
  }

  function syncToolbarState(): void {
    undoBtn.disabled = undoStack.length === 0;
    redoBtn.disabled = redoStack.length === 0;
    deleteBtn.style.display = selectedId ? "inline-flex" : "none";
    const redactionCount = marks.filter((m) => m.kind === "redact").length;
    const annCount = marks.length - redactionCount;
    const pageInfo = doc ? `Page ${currentPage}/${doc.numPages}` : "";
    statusEl.textContent = `${redactionCount} redaction${redactionCount === 1 ? "" : "s"}${annCount ? `, ${annCount} note${annCount === 1 ? "" : "s"}` : ""}${pageInfo ? ` · ${pageInfo}` : ""}`;
  }

  function renderMatchesBar(): void {
    matchesBar.innerHTML = "";
    if (pendingMatches.length === 0) {
      matchesBar.style.display = "none";
      return;
    }
    matchesBar.style.display = "flex";
    const redactAllBtn = el(
      "button",
      { type: "button", class: "pre-btn pre-btn-primary", "data-action": "redact-all-matches" },
      `Redact all (${pendingMatches.length})`,
    );
    redactAllBtn.addEventListener("click", () => {
      redactMatches(pendingMatches);
      pendingMatches = [];
      renderMatchesBar();
    });
    const dismissBtn = el("button", { type: "button", class: "pre-btn" }, "Clear");
    dismissBtn.addEventListener("click", () => {
      pendingMatches = [];
      renderMatchesBar();
      redrawCanvas();
    });

    matchesBar.append(redactAllBtn);
    for (const match of pendingMatches.slice(0, 12)) {
      const pill = el("button", { type: "button", class: "pre-pill", title: `Page ${match.page}: click to redact` });
      pill.append(
        el("span", { class: "pre-pill-kind" }, match.kind),
        document.createTextNode(` ${match.masked} (p.${match.page})`),
      );
      pill.addEventListener("click", () => {
        void goToPage(match.page).then(() => {
          redactMatches([match]);
          pendingMatches = pendingMatches.filter((m) => m.id !== match.id);
          renderMatchesBar();
        });
      });
      matchesBar.append(pill);
    }
    if (pendingMatches.length > 12) {
      matchesBar.append(el("span", { class: "pre-status" }, `+${pendingMatches.length - 12} more`));
    }
    matchesBar.append(el("span", { class: "pre-spacer" }), dismissBtn);
  }

  function renderPageNav(): void {
    pagesWrap.innerHTML = "";
    if (!doc) return;
    const prev = el("button", { type: "button", class: "pre-page-btn", "aria-label": "Previous page" }, "Prev");
    prev.disabled = currentPage <= 1;
    prev.addEventListener("click", () => void goToPage(currentPage - 1));
    pagesWrap.append(prev);

    const maxButtons = Math.min(doc.numPages, 8);
    for (let p = 1; p <= maxButtons; p += 1) {
      const count = marks.filter((m) => m.page === p && m.kind === "redact").length;
      const label = count > 0 ? `${p} (${count})` : String(p);
      const btn = el("button", { type: "button", class: `pre-page-btn${p === currentPage ? " pre-active" : ""}` }, label);
      btn.addEventListener("click", () => void goToPage(p));
      pagesWrap.append(btn);
    }
    if (doc.numPages > maxButtons) {
      pagesWrap.append(el("span", { class: "pre-status" }, `... ${doc.numPages} pages`));
    }

    const next = el("button", { type: "button", class: "pre-page-btn", "aria-label": "Next page" }, "Next");
    next.disabled = currentPage >= doc.numPages;
    next.addEventListener("click", () => void goToPage(currentPage + 1));
    pagesWrap.append(next);
  }

  async function renderCurrentPage(): Promise<void> {
    if (!doc || destroyed) return;
    const page = await doc.getPage(currentPage);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const baseVp = page.getViewport({ scale: 1 });
    const stageWidth = Math.max(280, stage.clientWidth - 36);
    const fitScale = Math.min(1.5, stageWidth / baseVp.width);
    const displayScale = Math.max(0.4, fitScale * zoom);
    const renderViewport = page.getViewport({ scale: displayScale * dpr });

    const offscreen = document.createElement("canvas");
    offscreen.width = Math.max(1, Math.round(renderViewport.width));
    offscreen.height = Math.max(1, Math.round(renderViewport.height));
    const oCtx = offscreen.getContext("2d");
    if (!oCtx) return;
    oCtx.fillStyle = "#ffffff";
    oCtx.fillRect(0, 0, offscreen.width, offscreen.height);
    await page.render({ canvasContext: oCtx, viewport: renderViewport, canvas: offscreen }).promise;

    if (destroyed) return;
    basePageCanvas = offscreen;
    canvas.width = offscreen.width;
    canvas.height = offscreen.height;
    canvas.style.width = `${Math.round(baseVp.width * displayScale)}px`;
    canvas.style.height = `${Math.round(baseVp.height * displayScale)}px`;
    zoomLabel.textContent = `${Math.round(zoom * 100)}%`;

    redrawCanvas();
    renderPageNav();
    syncToolbarState();
  }

  // Interactive drawing state
  let dragStart: { x: number; y: number } | null = null;
  let dragNow: { x: number; y: number } | null = null;

  function redrawCanvas(): void {
    if (!basePageCanvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(basePageCanvas, 0, 0);

    // Highlight unapplied pending PII/search matches on this page with amber dashed outline
    for (const match of pendingMatches) {
      if (match.page !== currentPage) continue;
      ctx.save();
      ctx.fillStyle = "rgba(245, 158, 11, 0.22)";
      ctx.strokeStyle = "#d97706";
      ctx.lineWidth = Math.max(1.5, canvas.width / 450);
      ctx.fillRect(match.rect.x * canvas.width, match.rect.y * canvas.height, match.rect.w * canvas.width, match.rect.h * canvas.height);
      ctx.strokeRect(match.rect.x * canvas.width, match.rect.y * canvas.height, match.rect.w * canvas.width, match.rect.h * canvas.height);
      ctx.restore();
    }

    paintMarksOnCanvas(canvas, marks, currentPage, { highlightSelectedId: selectedId });

    // Live drag preview
    if (dragStart && dragNow) {
      const rx = Math.min(dragStart.x, dragNow.x) * canvas.width;
      const ry = Math.min(dragStart.y, dragNow.y) * canvas.height;
      const rw = Math.abs(dragNow.x - dragStart.x) * canvas.width;
      const rh = Math.abs(dragNow.y - dragStart.y) * canvas.height;
      ctx.save();
      if (activeTool === "redact-black") {
        ctx.fillStyle = "rgba(0, 0, 0, 0.85)";
        ctx.fillRect(rx, ry, rw, rh);
      } else if (activeTool === "redact-white") {
        ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 1.5;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      } else if (activeTool === "mosaic") {
        ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
        ctx.strokeStyle = "#0f172a";
        ctx.setLineDash([5, 4]);
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      } else if (activeTool === "highlight") {
        ctx.fillStyle = "rgba(250, 204, 21, 0.4)";
        ctx.fillRect(rx, ry, rw, rh);
      } else if (activeTool === "box") {
        ctx.strokeStyle = "#dc2626";
        ctx.lineWidth = Math.max(2, canvas.width / 260);
        ctx.strokeRect(rx, ry, rw, rh);
      } else if (activeTool === "arrow") {
        ctx.strokeStyle = "#dc2626";
        ctx.lineWidth = Math.max(2, canvas.width / 260);
        ctx.beginPath();
        ctx.moveTo(dragStart.x * canvas.width, dragStart.y * canvas.height);
        ctx.lineTo(dragNow.x * canvas.width, dragNow.y * canvas.height);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function pointerToNormalized(ev: PointerEvent): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (ev.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.min(1, Math.max(0, (ev.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  }

  canvas.addEventListener("pointerdown", (ev) => {
    if (!doc) return;
    const pt = pointerToNormalized(ev);

    if (activeTool === "select") {
      const unit = Math.max(1, canvas.width / 800);
      const px = pt.x * canvas.width;
      const py = pt.y * canvas.height;
      const pageMarks = marks.filter((m) => m.page === currentPage).reverse();
      const hit = pageMarks.find((m) => {
        const b = markBounds(m, canvas.width, canvas.height, unit);
        return px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
      });
      selectedId = hit ? hit.id : null;
      syncToolbarState();
      redrawCanvas();
      return;
    }

    if (activeTool === "text") {
      const label = window.prompt("Annotation note:");
      if (label && label.trim()) {
        pushUndoSnapshot();
        marks.push({
          id: makeId("txt"),
          kind: "text",
          page: currentPage,
          x: pt.x,
          y: pt.y,
          text: label.trim(),
          color: "#dc2626",
          fontSize: 16,
        });
        notifyMarksChanged();
      }
      return;
    }

    canvas.setPointerCapture(ev.pointerId);
    dragStart = pt;
    dragNow = pt;
    redrawCanvas();
  });

  canvas.addEventListener("pointermove", (ev) => {
    if (!dragStart) return;
    dragNow = pointerToNormalized(ev);
    redrawCanvas();
  });

  canvas.addEventListener("pointerup", (ev) => {
    if (!dragStart || !dragNow) return;
    if (canvas.hasPointerCapture(ev.pointerId)) canvas.releasePointerCapture(ev.pointerId);

    const start = dragStart;
    const end = pointerToNormalized(ev);
    dragStart = null;
    dragNow = null;

    const w = Math.abs(end.x - start.x);
    const h = Math.abs(end.y - start.y);
    if (w < 0.005 && h < 0.005) {
      redrawCanvas();
      return;
    }

    const rect: NormalizedRect = {
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      w,
      h,
    };

    pushUndoSnapshot();
    if (activeTool === "redact-black" || activeTool === "redact-white" || activeTool === "mosaic") {
      const style: RedactionStyle =
        activeTool === "redact-white" ? "solid-white" : activeTool === "mosaic" ? "mosaic" : "solid-black";
      marks.push({ id: makeId("red"), kind: "redact", page: currentPage, style, rect });
    } else if (activeTool === "box") {
      marks.push({ id: makeId("box"), kind: "box", page: currentPage, rect, color: "#dc2626", strokeWidth: 3 });
    } else if (activeTool === "highlight") {
      marks.push({ id: makeId("hl"), kind: "highlight", page: currentPage, rect, color: "rgba(250, 204, 21, 0.38)" });
    } else if (activeTool === "arrow") {
      marks.push({
        id: makeId("arr"),
        kind: "arrow",
        page: currentPage,
        x1: start.x,
        y1: start.y,
        x2: end.x,
        y2: end.y,
        color: "#dc2626",
        strokeWidth: 3,
      });
    }
    notifyMarksChanged();
  });

  function undo(): void {
    const prev = undoStack.pop();
    if (!prev) return;
    redoStack.push(marks.map((m) => ({ ...m })));
    marks = prev;
    selectedId = null;
    notifyMarksChanged();
  }

  function redo(): void {
    const next = redoStack.pop();
    if (!next) return;
    undoStack.push(marks.map((m) => ({ ...m })));
    marks = next;
    selectedId = null;
    notifyMarksChanged();
  }

  function deleteSelected(): void {
    if (!selectedId) return;
    pushUndoSnapshot();
    marks = marks.filter((m) => m.id !== selectedId);
    selectedId = null;
    notifyMarksChanged();
  }

  undoBtn.addEventListener("click", undo);
  redoBtn.addEventListener("click", redo);
  deleteBtn.addEventListener("click", deleteSelected);
  zoomOutBtn.addEventListener("click", () => {
    zoom = Math.max(0.5, Math.round((zoom - 0.2) * 10) / 10);
    void renderCurrentPage();
  });
  zoomInBtn.addEventListener("click", () => {
    zoom = Math.min(2.4, Math.round((zoom + 0.2) * 10) / 10);
    void renderCurrentPage();
  });

  function onKeyDown(ev: KeyboardEvent): void {
    if (destroyed) return;
    const target = ev.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "z") {
      ev.preventDefault();
      if (ev.shiftKey) redo();
      else undo();
    } else if ((ev.key === "Delete" || ev.key === "Backspace") && selectedId) {
      ev.preventDefault();
      deleteSelected();
    }
  }
  window.addEventListener("keydown", onKeyDown);

  async function detectPii(kinds?: Exclude<PiiKind, "custom">[]): Promise<PiiMatch[]> {
    if (!doc) return [];
    statusEl.textContent = "Scanning PDF text locally...";
    const found = await detectMatchesInDocument(doc, {
      kinds: kinds ?? options.piiKinds,
      pdfjs: pdfjs ?? undefined,
    });
    pendingMatches = found;
    renderMatchesBar();
    redrawCanvas();
    syncToolbarState();
    if (found.length === 0) {
      statusEl.textContent = "No built-in PII patterns found. Draw redactions manually or search custom text.";
    }
    return found;
  }

  async function searchText(query: string | RegExp): Promise<PiiMatch[]> {
    if (!doc) return [];
    if (typeof query === "string" && !query.trim()) {
      pendingMatches = [];
      renderMatchesBar();
      redrawCanvas();
      return [];
    }
    const found = await detectMatchesInDocument(doc, {
      kinds: [],
      customPatterns: [query],
      pdfjs: pdfjs ?? undefined,
    });
    pendingMatches = found;
    renderMatchesBar();
    redrawCanvas();
    syncToolbarState();
    if (found.length === 0) {
      statusEl.textContent = `No matches found for "${String(query)}".`;
    }
    return found;
  }

  function redactMatches(matches: PiiMatch[], style: RedactionStyle = "solid-black"): void {
    if (matches.length === 0) return;
    pushUndoSnapshot();
    for (const match of matches) {
      marks.push({
        id: makeId("red"),
        kind: "redact",
        page: match.page,
        style,
        rect: { ...match.rect },
        matchedText: match.text,
        piiKind: match.kind,
      });
    }
    notifyMarksChanged();
  }

  findPiiBtn.addEventListener("click", () => void detectPii());
  searchBtn.addEventListener("click", () => void searchText(searchInput.value));
  searchInput.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      void searchText(searchInput.value);
    }
  });

  async function goToPage(page: number): Promise<void> {
    if (!doc) return;
    const clamped = Math.min(doc.numPages, Math.max(1, page));
    if (clamped === currentPage && basePageCanvas) return;
    currentPage = clamped;
    selectedId = null;
    await renderCurrentPage();
  }

  async function save(): Promise<PdfRedactionResult> {
    if (!doc) throw new Error("PDF document has not finished loading.");
    const redactionCount = marks.filter((m) => m.kind === "redact").length;
    if (options.beforeExport) {
      const allowed = await options.beforeExport({ pageCount: doc.numPages, redactionCount, dpi });
      if (!allowed) {
        throw new Error("EXPORT_BLOCKED_BY_HOST");
      }
    }

    saveBtn.disabled = true;
    const prevLabel = saveBtn.textContent;
    saveBtn.textContent = "Flattening & verifying...";
    try {
      const result = await exportDocumentToCleanPdf(doc, marks, {
        dpi,
        quality: options.quality ?? 0.9,
        fileName: options.fileName ?? deriveRedactedFileName(sourceName),
        forbiddenStrings: options.forbiddenStrings,
        onProgress: (p, total) => {
          saveBtn.textContent = `Flattening ${p}/${total}...`;
        },
      });
      await options.onSave?.(result);
      return result;
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = prevLabel;
    }
  }

  saveBtn.addEventListener("click", () => {
    void save().catch((err) => {
      if (err instanceof Error && err.message === "EXPORT_BLOCKED_BY_HOST") return;
      const e = err instanceof Error ? err : new Error(String(err));
      statusEl.textContent = e.message;
      options.onError?.(e);
    });
  });

  function cancel(): void {
    options.onCancel?.();
  }
  cancelBtn?.addEventListener("click", cancel);

  function addMark(mark: PdfMark): void {
    pushUndoSnapshot();
    marks.push({ ...mark });
    notifyMarksChanged();
  }

  function destroy(): void {
    destroyed = true;
    window.removeEventListener("keydown", onKeyDown);
    void doc?.destroy?.();
    doc = null;
    container.innerHTML = "";
  }

  // Initialize tool selection & load PDF document
  setTool(activeTool);

  void (async () => {
    try {
      pdfjs = await resolvePdfJs(options.pdfjs, options.workerSrc);
      const loaded = await readPdfSourceBytes(source);
      if (destroyed) return;
      if (!options.fileName) sourceName = loaded.name;
      doc = await pdfjs.getDocument({ data: loaded.bytes }).promise;
      if (destroyed) {
        void doc.destroy?.();
        return;
      }
      loadingOverlay.style.display = "none";
      await renderCurrentPage();
      let piiMatches: PiiMatch[] = [];
      if (options.autoDetectPii) {
        piiMatches = await detectPii(options.piiKinds);
      }
      options.onLoaded?.({ pageCount: doc.numPages, piiMatches });
    } catch (err) {
      if (destroyed) return;
      const e = err instanceof Error ? err : new Error("Could not load PDF.");
      loadingOverlay.textContent = `Could not open PDF: ${e.message}`;
      options.onError?.(e);
    }
  })();

  return {
    save,
    cancel,
    detectPii,
    searchText,
    redactMatches,
    goToPage,
    getMarks: () => marks.map((m) => ({ ...m })),
    addMark,
    undo,
    redo,
    setDpi: (nextDpi: number) => {
      dpi = Math.min(300, Math.max(72, nextDpi));
      dpiSelect.value = String(dpi);
    },
    destroy,
  };
}

/**
 * Opens a full-screen modal PDF redaction editor and resolves with the clean redacted PDF (or null on cancel).
 */
export function redactPdf(
  source: PdfSource,
  options: Omit<PdfRedactorOptions, "onSave" | "onCancel"> = {},
): Promise<PdfRedactionResult | null> {
  ensureStyles(document);
  return new Promise<PdfRedactionResult | null>((resolve, reject) => {
    const backdrop = el("div", { class: "pre-modal-backdrop", role: "dialog", "aria-modal": "true" });
    const panel = el("div", { class: "pre-modal-panel" });
    backdrop.appendChild(panel);
    document.body.appendChild(backdrop);

    let instance: PdfRedactorInstance | null = null;
    const cleanup = () => {
      window.removeEventListener("keydown", onEsc);
      instance?.destroy();
      backdrop.remove();
    };
    const onEsc = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        cleanup();
        resolve(null);
      }
    };
    window.addEventListener("keydown", onEsc);

    instance = createPdfRedactor(panel, source, {
      ...options,
      onSave: (result) => {
        cleanup();
        resolve(result);
      },
      onCancel: () => {
        cleanup();
        resolve(null);
      },
      onError: (err) => {
        options.onError?.(err);
        cleanup();
        reject(err);
      },
    });
  });
}
