import { isRtl, resolveLanguage, stringsFor } from "./i18n";
import { icon, type IconName } from "./icons";
import { readLicense, verifyLicense } from "./license";
import { against, boundsOf, covering, FONT, hit, isLine, isStroke, moved, paint, textLines, turned, turnedRect, upright, type Picture } from "./shapes";
import { decode } from "./source";
import { dress } from "./styles";
import type { AnnotateResult, AnnotationState, AnnotatorOptions, ExportOptions, ImageSource, Rect, RedactStyle, Shape, Strings, TextShape, Tool } from "./types";

export const TOOLS: Tool[] = ["select", "arrow", "line", "box", "ellipse", "pen", "highlight", "text", "step", "redact", "spotlight", "crop"];
export const COLORS = ["#e5322d", "#f59e0b", "#facc15", "#16a34a", "#0075de", "#7c3aed", "#111827", "#ffffff"];
const RATIOS = ["1:1", "4:3", "16:9"];
/** "16:9" as width over height; 0 for anything that is not a shape. */
const ratioOf = (name?: string | null): number => { const [w, h] = (name ?? "").split(":").map(Number); return w > 0 && h > 0 ? w / h : 0; };
const KEYS: Record<string, Tool> = { v: "select", a: "arrow", l: "line", r: "box", o: "ellipse", p: "pen", h: "highlight", t: "text", n: "step", b: "redact", s: "spotlight", c: "crop" };
const KEY_OF = Object.fromEntries(Object.entries(KEYS).map(([key, tool]) => [tool, key.toUpperCase()])) as Record<Tool, string>;
const STYLES: RedactStyle[] = ["solid", "mosaic", "blur"];
const HOME = "https://snapapp.im/annotate?utm_source=editor&utm_medium=mark";

type Point = { x: number; y: number };
type Handle = { x: number; y: number; cursor: string; move: (to: Point, square: boolean) => void };
type Drag =
  | { kind: "draw"; shape: Shape; from: Point }
  | { kind: "move"; shape: Shape; from: Point }
  | { kind: "handle"; handle: Handle }
  | { kind: "crop"; from: Point; was: Rect; fresh: boolean }
  | { kind: "pan"; from: Point; was: Point };

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", ...children: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
};
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
const mac = () => /Mac|iP(hone|ad|od)/.test(navigator.platform || navigator.userAgent);

/** The editor, inside an element of yours. Give that element a height. */
export class Annotator {
  private readonly o: AnnotatorOptions;
  private readonly t: Strings;
  private readonly tools: Tool[];
  private readonly colors: string[];
  private readonly shadow: ShadowRoot;
  private readonly root = el("div", "root");
  private readonly stage = el("div", "stage");
  private readonly canvas = el("canvas");
  private readonly typing = el("textarea");
  private readonly say = el("div", "say");
  private readonly note = el("div", "note");
  private readonly options = el("div", "options");
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private readonly watch: ResizeObserver;
  private readonly dark = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;

  /** The picture as it came, and as it stands: turned `turns` quarters to the right, then mirrored when `flipped`. */
  private source: HTMLCanvasElement | null = null;
  private image: HTMLCanvasElement | null = null;
  private turns = 0;
  private flipped = false;
  private shapes: Shape[] = [];
  private crop: Rect | null = null;
  /** Width over height a crop is held to; 0 is any shape. */
  private ratio = 0;
  /** A crop made by choosing a shape, and the one it was made from: the next shape starts from there, so crops do not shrink. */
  private shaped: { from: Rect | null; to: Rect } | null = null;
  private unit = 1;
  /** The height of the stage, and where the picture stood before a keyboard took a part of it. */
  private high = 0;
  private aside: number | null = null;
  private past: string[] = [];
  private future: string[] = [];
  private settled = "";

  private tool: Tool;
  private color: string;
  /** The highlighter starts yellow and a redaction black, whatever the drawing colour is. */
  private own: Partial<Record<string, string>> = { highlight: "#facc15", redact: "#111827" };
  private level: number;
  private redactStyle: RedactStyle;
  private filled = false;
  private selected: string | null = null;

  private view = { scale: 1, x: 0, y: 0 };
  private fitted = true;
  private pointers = new Map<number, Point>();
  private pinch: { distance: number; scale: number; at: Point } | null = null;
  private drag: Drag | null = null;
  private space = false;
  private writing: { id: string; fresh: boolean } | null = null;
  private frame = 0;
  private loading = 0;
  private gone = false;

  constructor(host: HTMLElement, options: AnnotatorOptions = {}) {
    this.o = options;
    const language = resolveLanguage(options.language ?? (document.documentElement.lang || navigator.language));
    this.t = stringsFor(language, options.strings);
    this.tools = (options.tools?.length ? options.tools : TOOLS).filter((tool, i, all) => TOOLS.includes(tool) && all.indexOf(tool) === i);
    this.colors = options.colors?.length ? options.colors : COLORS;
    this.color = options.color ?? this.colors[0];
    this.level = clamp(Math.round(options.size ?? 2), 1, 4);
    this.redactStyle = options.redactStyle && STYLES.includes(options.redactStyle) ? options.redactStyle : "solid";
    this.ratio = ratioOf(options.cropRatio);
    this.tool = options.tool && this.tools.includes(options.tool) ? options.tool : this.tools.find((tool) => tool !== "select") ?? this.tools[0];

    this.shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
    this.shadow.replaceChildren();
    dress(this.shadow);
    this.root.dir = isRtl(language) ? "rtl" : "ltr";
    this.root.lang = language;
    this.build();
    this.shadow.append(this.root);
    this.retheme();
    this.dark?.addEventListener?.("change", this.retheme);
    this.watch = new ResizeObserver(() => this.resized());
    this.watch.observe(this.root);
    this.resized();
  }

  // The parts ------------------------------------------------------------------------------------------------------

  private button(name: string, label: string, content: IconName | string, press: () => void, className = "", key = ""): HTMLButtonElement {
    const button = el("button", className);
    button.type = "button";
    if (className.includes("word")) button.textContent = content;
    else if (content) button.append(icon(content as IconName));
    if (!className.includes("word")) { button.setAttribute("aria-label", label); button.title = key ? `${label} (${key})` : label; }
    button.addEventListener("click", press);
    this.buttons.set(name, button);
    return button;
  }

  private build() {
    const { t } = this, command = mac() ? "⌘" : "Ctrl+";
    const left = el("div", "left", this.button("undo", t.undo, "undo", () => this.undo(), "", `${command}Z`), this.button("redo", t.redo, "redo", () => this.redo(), "", mac() ? "⇧⌘Z" : "Ctrl+Y"));
    const tools = el("div", "tools", ...this.tools.map((tool) => this.button(tool, t[tool], tool, () => this.setTool(tool), "", KEY_OF[tool])));
    tools.setAttribute("role", "toolbar");
    const right = el("div", "right");
    if (this.o.cancelButton !== false) right.append(this.button("cancel", t.cancel, t.cancel, () => this.o.onCancel?.(), "word"));
    if (this.o.doneButton !== false) right.append(this.button("done", t.done, t.done, () => void this.done(), "word done"));

    this.stage.tabIndex = 0;
    this.stage.setAttribute("role", "application");
    this.stage.setAttribute("aria-label", t.picture);
    this.typing.hidden = true;
    this.typing.setAttribute("aria-label", t.text);
    this.typing.spellcheck = false;
    this.typing.rows = 1;
    this.stage.append(this.canvas, this.typing);
    if (!readLicense(this.o.licenseKey)) this.mark();
    else void verifyLicense(this.o.licenseKey).then((license) => { if (!license && !this.gone) { this.mark(); console.warn("SnapApp Annotate: this license key is not valid. https://snapapp.im/annotate#license"); } });

    this.say.setAttribute("aria-live", "polite");
    this.note.setAttribute("role", "alert");
    this.tell("");
    this.stage.append(this.note);
    this.root.append(left, tools, right, this.stage, this.options, this.say);

    this.stage.addEventListener("pointerdown", this.down);
    this.stage.addEventListener("pointermove", this.move);
    this.stage.addEventListener("pointerup", this.up);
    this.stage.addEventListener("pointercancel", this.up);
    this.stage.addEventListener("dblclick", this.twice);
    this.stage.addEventListener("wheel", this.wheel, { passive: false });
    // Safari draws the keyboard's frame around the picture after a tap as well: it is for people who use the keys.
    this.root.addEventListener("pointerdown", () => this.root.classList.add("hand"), true);
    this.root.addEventListener("keydown", () => this.root.classList.remove("hand"), true);
    this.root.addEventListener("keydown", this.keydown);
    this.root.addEventListener("keyup", (event) => { if (event.key === " ") this.space = false; });
    this.typing.addEventListener("input", () => this.typed());
    this.typing.addEventListener("blur", () => this.write());
    for (const kind of ["pointerdown", "dblclick"]) this.typing.addEventListener(kind, (event) => event.stopPropagation());
    this.refresh();
  }

  /** The SnapApp mark of the free edition. The license asks to leave it as it is; a license key removes it. */
  private mark() {
    const link = el("a", "mark", "SnapApp"), ns = "http://www.w3.org/2000/svg", logo = document.createElementNS(ns, "svg"), shape = document.createElementNS(ns, "path");
    logo.setAttribute("viewBox", "12 6 46 46");
    logo.setAttribute("aria-hidden", "true");
    shape.setAttribute("d", "M15 19H32L42 9L55 22L45 32V49H15ZM22 31L32 21L42 31L32 41Z");
    shape.setAttribute("fill", "#0075de");
    shape.setAttribute("fill-rule", "evenodd");
    shape.setAttribute("stroke", "none");
    logo.append(shape);
    link.prepend(logo);
    link.href = HOME;
    link.title = "SnapApp Annotate - remove this mark with a one-time license";
    link.target = "_blank";
    link.rel = "noopener";
    link.addEventListener("pointerdown", (event) => event.stopPropagation());
    this.stage.append(link);
  }

  private retheme = () => {
    this.root.classList.toggle("dark", this.o.theme === "dark" || ((this.o.theme ?? "auto") === "auto" && Boolean(this.dark?.matches)));
    this.draw();
  };

  /** The row of choices for the tool in hand, or for the shape that is selected. */
  private choices() {
    const { t } = this, shape = this.current(), kind = shape?.kind ?? this.tool, parts: Node[] = [];
    const group = (label: string, ...buttons: HTMLElement[]) => { const node = el("div", "group", ...buttons); node.setAttribute("role", "radiogroup"); node.setAttribute("aria-label", label); return node; };
    const choice = (label: string, on: boolean, className: string, press: () => void, content = "") => {
      const node = this.button(`choice:${label}`, label, content, press, className);
      node.setAttribute("role", "radio");
      node.setAttribute("aria-checked", String(on));
      return node;
    };
    const colored = kind !== "select" && kind !== "crop" && kind !== "spotlight" && !(kind === "redact" && (shape?.kind === "redact" ? shape.style : this.redactStyle) !== "solid");
    if (kind === "redact") parts.push(group(t.redact, ...STYLES.map((style) => choice(t[style], style === (shape?.kind === "redact" ? shape.style : this.redactStyle), "style", () => this.apply({ redactStyle: style }), style))));
    if (kind === "redact" && colored) parts.push(el("div", "gap"));
    if (colored) {
      const now = shape?.color ?? this.own[kind] ?? this.color;
      parts.push(group(t.color, ...this.colors.map((color, i) => { const node = choice(`${t.color} ${i + 1}`, color === now, "swatch", () => this.apply({ color })); node.style.setProperty("--c", color); node.title = ""; return node; })));
    }
    if (colored && kind !== "redact") {
      const level = shape ? this.levelOf(shape) : this.level;
      parts.push(el("div", "gap"), group(t.size, ...[1, 2, 3, 4].map((n) => { const node = choice(`${t.size} ${n}`, n === level, "dot", () => this.apply({ level: n })); node.style.setProperty("--d", `${3 + n * 3}px`); node.title = ""; return node; })));
    }
    if (kind === "box" || kind === "ellipse") {
      const on = shape && (shape.kind === "box" || shape.kind === "ellipse") ? shape.filled : this.filled, node = this.button("filled", t.filled, "filled", () => this.apply({ filled: !on }));
      node.setAttribute("aria-pressed", String(on));
      parts.push(el("div", "gap"), node);
    }
    if (kind === "crop") parts.push(this.button("rotate", t.rotate, "rotate", () => this.rotate()), this.button("flip", t.flip, "flip", () => this.flip()), ...(this.o.cropRatio ? [] : this.o.cropRatios ?? RATIOS).filter(ratioOf).map((name) => {
      const on = Math.abs(ratioOf(name) - this.ratio) < 0.001, node = this.button(`ratio:${name}`, `${t.crop} ${name}`, name, () => this.shapeCrop(on ? null : name), "word ratio");
      node.setAttribute("aria-label", `${t.crop} ${name}`);
      node.setAttribute("aria-pressed", String(on));
      return node;
    }), el("div", "gap"), this.button("cropped", t.crop, t.crop, () => this.leaveCrop(), "word style"));
    if (shape) parts.push(el("div", "gap"), this.button("duplicate", t.duplicate, "duplicate", () => this.duplicate(), "", mac() ? "⌘D" : "Ctrl+D"), this.button("remove", t.remove, "remove", () => this.remove(), "", "⌫"));
    const zooms = el("div", "group zooms", this.button("zoomOut", t.zoomOut, "zoomOut", () => this.zoom(1 / 1.25), "", "-"), this.button("fit", t.fit, "100%", () => this.fit(), "word zoom", "0"), this.button("zoomIn", t.zoomIn, "zoomIn", () => this.zoom(1.25), "", "+"));
    // A choice pressed with the keyboard keeps the focus although the row is made anew.
    const focused = (this.shadow.activeElement as HTMLElement | null)?.getAttribute("aria-label"), inRow = this.options.contains(this.shadow.activeElement);
    this.options.replaceChildren(...parts, el("div", "push"), zooms);
    if (inRow) [...this.options.querySelectorAll("button")].find((node) => node.getAttribute("aria-label") === focused)?.focus();
    this.zoomLabel();
  }

  private zoomLabel() {
    const node = this.buttons.get("fit");
    if (!node) return;
    node.textContent = `${Math.round(this.view.scale * 100)}%`;
    node.setAttribute("aria-label", `${this.t.fit}, ${node.textContent}`);
    node.title = this.t.fit;
  }

  private refresh() {
    for (const tool of this.tools) this.buttons.get(tool)?.setAttribute("aria-pressed", String(tool === this.tool));
    this.reveal();
    const set = (name: string, on: boolean) => { const node = this.buttons.get(name); if (node) node.disabled = !on; };
    set("undo", this.past.length > 0);
    set("redo", this.future.length > 0);
    set("done", Boolean(this.image));
    this.stage.classList.toggle("select", this.tool === "select");
    this.choices();
    this.draw();
  }

  /** On a phone the tools scroll sideways: the one in hand is brought into sight. */
  private reveal() {
    const node = this.buttons.get(this.tool), row = node?.parentElement;
    if (!node || !row || row.scrollWidth <= row.clientWidth) return;
    const a = node.getBoundingClientRect(), b = row.getBoundingClientRect();
    if (a.left < b.left || a.right > b.right) row.scrollLeft += a.left + a.width / 2 - b.left - b.width / 2;
  }

  // The picture ----------------------------------------------------------------------------------------------------

  /** Opens a picture, with nothing drawn on it or with the drawings of an earlier `state`. */
  async load(source: ImageSource, state?: AnnotationState | null): Promise<void> {
    const turn = (this.loading += 1);
    let image: HTMLCanvasElement;
    try { image = await decode(source, this.o.crossOrigin); } catch (error) {
      if (turn === this.loading) { this.tell(this.t.openError); this.o.onError?.(error as Error); }
      throw error;
    }
    if (turn !== this.loading || this.gone) return;
    this.tell("");
    this.write();
    this.source = this.image = image;
    this.unit = clamp(Math.max(image.width, image.height) / 1500, 0.6, 5);
    this.selected = null;
    this.restore(state === undefined ? this.o.state : state);
    this.past = [];
    this.future = [];
    this.settled = this.snapshot();
    this.fit();
    this.refresh();
  }

  private restore(state?: AnnotationState | null) {
    this.shapes = [];
    this.crop = this.shaped = null;
    if (!this.o.cropRatio) this.ratio = 0;
    this.orient(state?.turned ?? 0, Boolean(state?.flipped));
    this.restoreShapes(state);
    this.hold();
  }
  private restoreShapes(state?: AnnotationState | null) {
    if (!state || !this.image) return;
    // A picture that came back at another size keeps its drawings in the same places.
    const sx = this.image.width / (state.width || this.image.width), sy = this.image.height / (state.height || this.image.height), s = Math.sqrt(sx * sy);
    const wide = (r: Rect): Rect => ({ x: r.x * sx, y: r.y * sy, w: r.w * sx, h: r.h * sy });
    this.crop = state.crop ? wide(state.crop) : null;
    this.shapes = copy(state.shapes ?? []).map((shape): Shape => {
      shape.id ||= newId();
      shape.size *= s;
      if (isLine(shape)) return { ...shape, x1: shape.x1 * sx, y1: shape.y1 * sy, x2: shape.x2 * sx, y2: shape.y2 * sy };
      if (isStroke(shape)) return { ...shape, points: shape.points.map((v, i) => v * (i % 2 ? sy : sx)) };
      if (shape.kind === "text" || shape.kind === "step") return { ...shape, x: shape.x * sx, y: shape.y * sy };
      return { ...shape, ...wide(shape) };
    });
  }

  /** What was drawn, as plain data. */
  getState(): AnnotationState {
    this.write();
    return { version: 1, width: this.image?.width ?? 0, height: this.image?.height ?? 0, crop: this.crop && copy(this.crop), shapes: copy(this.shapes), ...(this.turns && { turned: this.turns as 1 | 2 | 3 }), ...(this.flipped && { flipped: true }) };
  }

  /** Replaces what is drawn. It can be undone. */
  setState(state: AnnotationState): void {
    this.write();
    this.restore(state);
    this.selected = null;
    this.commit();
    this.fit();
  }

  /** Sets how the picture stands, from the picture as it came. */
  private orient(turns: number, flipped: boolean) {
    this.turns = turns & 3;
    this.flipped = flipped;
    const { source } = this;
    if (!source || (!this.turns && !flipped)) { this.image = source; return; }
    const image = el("canvas"), ctx = image.getContext("2d")!, aside = this.turns % 2 === 1;
    image.width = aside ? source.height : source.width;
    image.height = aside ? source.width : source.height;
    ctx.translate(image.width / 2, image.height / 2);
    if (flipped) ctx.scale(-1, 1);
    // Whole quarters written out: a sine of 90 degrees is not exactly 1, and the picture would lose its sharpness.
    const [cos, sin] = [[1, 0], [0, 1], [-1, 0], [0, -1]][this.turns];
    ctx.transform(cos, sin, -sin, cos, 0, 0);
    ctx.drawImage(source, -source.width / 2, -source.height / 2);
    this.image = image;
  }
  private turnAll(how: "rotate" | "flip") {
    if (!this.image) return;
    this.write();
    const { width, height } = this.image;
    this.shapes = this.shapes.map((shape) => turned(shape, how, width, height));
    this.crop = this.crop && turnedRect(this.crop, how, width, height);
    // A turn after a mirror is the mirror of a turn the other way.
    this.orient(how === "rotate" ? this.turns + (this.flipped ? 3 : 1) : this.turns, how === "flip" ? !this.flipped : this.flipped);
    this.hold();
    this.commit();
    this.fit();
  }
  /** Turns the picture and what is drawn on it a quarter to the right. It can be undone. */
  rotate(): void { this.turnAll("rotate"); }
  /** Mirrors the picture and what is drawn on it; words stay readable. It can be undone. */
  flip(): void { this.turnAll("flip"); }

  private picture(): Picture { return { image: this.image!, shapes: this.shapes, frame: this.kept(), unit: this.unit }; }
  private kept(): Rect {
    const { width, height } = this.image!;
    if (!this.crop) return { x: 0, y: 0, w: width, h: height };
    const x = clamp(Math.round(this.crop.x), 0, width - 1), y = clamp(Math.round(this.crop.y), 0, height - 1);
    return { x, y, w: clamp(Math.round(this.crop.w), 1, width - x), h: clamp(Math.round(this.crop.h), 1, height - y) };
  }

  /** The finished picture on a canvas. */
  toCanvas(options: ExportOptions = this.o.output ?? {}): HTMLCanvasElement {
    if (!this.image) throw new Error("No picture is open.");
    this.write();
    const frame = this.kept(), full = el("canvas");
    full.width = frame.w;
    full.height = frame.h;
    const ctx = full.getContext("2d")!;
    // A JPEG has no transparency: without this, see-through parts would turn black.
    if (options.type === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, frame.w, frame.h); }
    ctx.translate(-frame.x, -frame.y);
    paint(ctx, this.picture());
    const scale = Math.min(1, (options.maxWidth || Infinity) / frame.w, (options.maxHeight || Infinity) / frame.h);
    if (scale === 1) return full;
    const small = el("canvas"), out = ((small.width = Math.max(1, Math.round(frame.w * scale))), (small.height = Math.max(1, Math.round(frame.h * scale))), small.getContext("2d")!);
    out.imageSmoothingQuality = "high";
    out.drawImage(full, 0, 0, small.width, small.height);
    return small;
  }

  /** The finished picture as a file: a new one, without the camera's or phone's hidden details. */
  async toBlob(options: ExportOptions = this.o.output ?? {}): Promise<Blob> {
    const canvas = this.toCanvas(options);
    return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The browser could not write the picture."))), options.type ?? "image/png", options.quality));
  }

  /** The finished picture and its drawings together, as `onSave` gets them. */
  async result(options: ExportOptions = this.o.output ?? {}): Promise<AnnotateResult> {
    const state = this.getState(), canvas = this.toCanvas(options), blob = await this.toBlob(options);
    return { blob, width: canvas.width, height: canvas.height, state };
  }

  /** Something the user has to know, over the picture. Empty takes it away. */
  private tell(words: string) { this.note.textContent = words; this.note.hidden = !words; }

  private async done() {
    const button = this.buttons.get("done");
    if (!this.image || button?.disabled) return;
    if (button) button.disabled = true;
    this.tell("");
    this.root.setAttribute("aria-busy", "true");
    try { await this.o.onSave?.(await this.result()); } catch (error) {
      this.tell(this.t.saveError);
      this.o.onError?.(error as Error);
    } finally { this.root.removeAttribute("aria-busy"); if (button) button.disabled = false; }
  }

  // Undo -----------------------------------------------------------------------------------------------------------

  private snapshot() { return JSON.stringify({ crop: this.crop, shapes: this.shapes, turns: this.turns, flipped: this.flipped }); }
  private commit() {
    const now = this.snapshot();
    if (now !== this.settled) {
      this.tell("");
      this.past.push(this.settled);
      if (this.past.length > 100) this.past.shift();
      this.future = [];
      this.settled = now;
      this.o.onChange?.(this.getState());
    }
    this.refresh();
  }
  private turn(from: string[], to: string[]) {
    this.write();
    const then = from.pop();
    if (then === undefined) return;
    to.push(this.settled);
    this.settled = then;
    const { crop, shapes, turns, flipped } = JSON.parse(then) as { crop: Rect | null; shapes: Shape[]; turns: number; flipped: boolean }, stood = turns === this.turns && flipped === this.flipped, cropped = !stood || JSON.stringify(crop) !== JSON.stringify(this.crop);
    if (!stood) this.orient(turns, flipped);
    this.crop = crop;
    this.shapes = shapes;
    if (!this.current()) this.selected = null;
    const { w, h } = this.kept();
    if (!this.o.cropRatio && Math.abs(w - h * this.ratio) > 2) this.ratio = 0;
    if (cropped) this.fit();
    this.o.onChange?.(this.getState());
    this.refresh();
  }
  undo(): void { this.turn(this.past, this.future); }
  redo(): void { this.turn(this.future, this.past); }
  /** Whether anything was drawn or cropped since the picture opened. */
  get changed(): boolean { return this.past.length > 0 || Boolean(this.writing && this.typing.value); }

  // Tools ----------------------------------------------------------------------------------------------------------

  setTool(tool: Tool): void {
    if (!this.tools.includes(tool)) return;
    this.write();
    const crops = tool === "crop" || this.tool === "crop";
    if (this.tool === "crop" && tool !== "crop") this.commit();
    this.tool = tool;
    this.selected = null;
    if (crops) this.fit();
    this.refresh();
  }

  /** Crops to a shape such as "16:9", the largest that fits what is kept now. `null` lets go of the shape and leaves the crop. It can be undone. */
  shapeCrop(name: string | null): void {
    if (!this.image) return;
    this.ratio = ratioOf(name ?? this.o.cropRatio);
    this.hold();
    this.commit();
    this.fit();
  }
  /** Brings the crop into the shape it is held to. */
  private hold() {
    if (!this.ratio || !this.image) return;
    const from = this.shaped && JSON.stringify(this.shaped.to) === JSON.stringify(this.crop) ? this.shaped.from : this.crop, r = from ?? { x: 0, y: 0, w: this.image.width, h: this.image.height };
    const w = Math.min(r.w, r.h * this.ratio), h = w / this.ratio;
    this.crop = { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h };
    this.shaped = { from, to: copy(this.crop) };
  }
  /** The crop from one corner towards a point, in the shape it is held to and inside the picture. */
  private cropTo(from: Point, to: Point): Rect {
    const { width, height } = this.image!, a = { x: clamp(from.x, 0, width), y: clamp(from.y, 0, height) }, b = { x: clamp(to.x, 0, width), y: clamp(to.y, 0, height) };
    if (!this.ratio) return upright({ x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y });
    const left = b.x < a.x, up = b.y < a.y, w = Math.min(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y) * this.ratio), left ? a.x : width - a.x, (up ? a.y : height - a.y) * this.ratio), h = w / this.ratio;
    return { x: left ? a.x - w : a.x, y: up ? a.y - h : a.y, w, h };
  }

  private leaveCrop() { this.setTool(this.tools.find((tool) => tool !== "crop") ?? "crop"); this.stage.focus({ preventScroll: true }); }

  private current(): Shape | undefined { return this.shapes.find((shape) => shape.id === this.selected); }
  private change(shape: Shape) { this.shapes = this.shapes.map((other) => (other.id === shape.id ? shape : other)); }

  private sizeFor(kind: Shape["kind"], level: number): number {
    const sizes = { text: [18, 26, 38, 58], step: [13, 18, 25, 36], highlight: [14, 22, 32, 48], pen: [2.5, 4.5, 8, 14] }[kind as string] ?? (kind === "arrow" ? [4, 6.5, 10, 15] : [2.5, 4.5, 7, 11]);
    return sizes[level - 1] * this.unit;
  }
  private levelOf(shape: Shape): number {
    let best = 1;
    for (const level of [2, 3, 4]) if (Math.abs(this.sizeFor(shape.kind, level) - shape.size) < Math.abs(this.sizeFor(shape.kind, best) - shape.size)) best = level;
    return best;
  }

  private apply(wish: { color?: string; level?: number; filled?: boolean; redactStyle?: RedactStyle }) {
    const shape = this.current(), kind = shape?.kind ?? this.tool;
    if (wish.color) { if (kind in this.own) this.own[kind] = wish.color; else this.color = wish.color; }
    if (wish.level) this.level = wish.level;
    if (wish.filled !== undefined) this.filled = wish.filled;
    if (wish.redactStyle) this.redactStyle = wish.redactStyle;
    if (shape) {
      const next = { ...shape } as Shape;
      if (wish.color) next.color = wish.color;
      if (wish.level) next.size = this.sizeFor(shape.kind, wish.level);
      if (wish.filled !== undefined && (next.kind === "box" || next.kind === "ellipse")) next.filled = wish.filled;
      if (wish.redactStyle && next.kind === "redact") next.style = wish.redactStyle;
      this.change(next);
      if (this.writing) { this.placeTyping(); this.refresh(); } else this.commit();
    } else this.refresh();
    if (this.writing) this.typing.focus();
  }

  /** Takes away the selected drawing. */
  remove(): void {
    if (!this.selected) return;
    const gone = this.selected;
    if (this.writing) { this.writing = null; this.typing.hidden = true; }
    this.shapes = this.shapes.filter((shape) => shape.id !== gone);
    this.selected = null;
    this.commit();
  }
  private duplicate() {
    this.write();
    const shape = this.current();
    if (!shape) return;
    const twin = { ...moved(copy(shape), 18 * this.unit, 18 * this.unit), id: newId() } as Shape;
    this.shapes = [...this.shapes, twin];
    this.selected = twin.id;
    this.commit();
  }
  /** Takes away every drawing, the crop and any turn. It can be undone. */
  clear(): void {
    this.write();
    this.shapes = [];
    this.crop = null;
    this.orient(0, false);
    if (!this.o.cropRatio) this.ratio = 0;
    this.hold();
    this.selected = null;
    this.commit();
    this.fit();
  }

  // Where things are -----------------------------------------------------------------------------------------------

  private resized() {
    const { width } = this.root.getBoundingClientRect();
    this.root.classList.toggle("narrow", width < 340 + this.tools.length * 38);
    this.reveal();
    const before = this.view, high = this.stage.clientHeight, lower = high < this.high;
    this.high = high;
    if (this.fitted) this.fit();
    if (this.writing && lower) return this.follow(before);
    if (!this.writing && this.aside !== null) { if (!this.fitted) this.view.y = this.aside; this.aside = null; }
    if (!this.fitted) this.draw();
  }
  /** A phone's keyboard takes half the room: the picture keeps its size, and the words being typed stay in sight. */
  private follow(before: { scale: number; x: number; y: number }) {
    const shape = this.current();
    if (shape?.kind !== "text") return;
    const { scale } = before, r = this.shown(), room = 14, top = r.y * scale, bottom = (r.y + r.h) * scale;
    this.aside ??= before.y;
    let y = this.high / 2 - (shape.y + textLines(shape).h / 2) * scale;
    if (bottom - top > this.high - room * 2) y = clamp(y, this.high - room - bottom, room - top);
    this.view = { ...before, y };
    this.bound();
  }
  private shown(): Rect { return this.tool === "crop" && this.image ? { x: 0, y: 0, w: this.image.width, h: this.image.height } : this.kept(); }

  /** Shows the whole picture. */
  fit(): void {
    if (!this.image) return;
    const width = this.stage.clientWidth, height = this.stage.clientHeight, room = width < 600 ? 14 : 28, r = this.shown();
    if (!width || !height) return;
    const scale = Math.max(0.01, Math.min((width - room * 2) / r.w, (height - room * 2) / r.h, r.w < 320 && r.h < 320 ? 2 : 1));
    this.view = { scale, x: (width - r.w * scale) / 2 - r.x * scale, y: (height - r.h * scale) / 2 - r.y * scale };
    this.fitted = true;
    this.placeTyping();
    this.zoomLabel();
    this.draw();
  }
  private zoom(by: number, at: Point = { x: this.stage.clientWidth / 2, y: this.stage.clientHeight / 2 }) {
    if (!this.image) return;
    const scale = clamp(this.view.scale * by, 0.05, 12), ratio = scale / this.view.scale;
    this.view = { scale, x: at.x - (at.x - this.view.x) * ratio, y: at.y - (at.y - this.view.y) * ratio };
    this.fitted = false;
    this.bound();
  }
  private bound() {
    // Some of the picture always stays in sight.
    const r = this.shown(), { scale } = this.view, keep = 60;
    this.view.x = clamp(this.view.x, keep - (r.x + r.w) * scale, this.stage.clientWidth - keep - r.x * scale);
    this.view.y = clamp(this.view.y, keep - (r.y + r.h) * scale, this.stage.clientHeight - keep - r.y * scale);
    this.placeTyping();
    this.zoomLabel();
    this.draw();
  }
  private local(event: { clientX: number; clientY: number }): Point { const box = this.stage.getBoundingClientRect(); return { x: event.clientX - box.left, y: event.clientY - box.top }; }
  private toImage(p: Point): Point { return { x: (p.x - this.view.x) / this.view.scale, y: (p.y - this.view.y) / this.view.scale }; }

  private handles(): Handle[] {
    if (this.tool === "crop") return this.image ? this.corners(this.kept(), true, (r) => { this.crop = r; }) : [];
    const shape = this.current();
    if (!shape || this.writing) return [];
    if (isLine(shape)) {
      const end = (which: 1 | 2): Handle => {
        const other = which === 1 ? { x: shape.x2, y: shape.y2 } : { x: shape.x1, y: shape.y1 };
        return { x: which === 1 ? shape.x1 : shape.x2, y: which === 1 ? shape.y1 : shape.y2, cursor: "move", move: (to, square) => { const p = square ? straight(other, to) : to; this.change({ ...shape, [`x${which}`]: p.x, [`y${which}`]: p.y } as Shape); } };
      };
      return [end(1), end(2)];
    }
    if (shape.kind === "text") {
      const b = boundsOf(shape);
      return [{ x: b.x + b.w, y: b.y + b.h, cursor: "nwse-resize", move: (to) => this.change({ ...shape, size: clamp(shape.size * Math.max((to.x - b.x) / b.w, (to.y - b.y) / b.h), 6, 900) }) }];
    }
    if (shape.kind === "step") return [{ x: shape.x + shape.size * 0.72, y: shape.y + shape.size * 0.72, cursor: "nwse-resize", move: (to) => this.change({ ...shape, size: clamp(Math.hypot(to.x - shape.x, to.y - shape.y), 5, 600) }) }];
    if (isStroke(shape)) return [];
    return this.corners(upright(shape), false, (r) => this.change({ ...shape, ...r } as Shape));
  }
  private corners(r: Rect, inside: boolean, set: (rect: Rect) => void): Handle[] {
    const out: Handle[] = [], { width, height } = this.image!;
    for (const ax of [0, 0.5, 1]) for (const ay of [0, 0.5, 1]) {
      if (ax === 0.5 && ay === 0.5) continue;
      // The middles of the sides are offered only where they do not crowd the corners, and not for a crop held to a shape.
      if (inside && this.ratio && (ax === 0.5 || ay === 0.5)) continue;
      const wide = r.w * this.view.scale, high = r.h * this.view.scale;
      if ((ax === 0.5 && (wide < 56 || high < 26)) || (ay === 0.5 && (high < 56 || wide < 26))) continue;
      out.push({
        x: r.x + r.w * ax, y: r.y + r.h * ay, cursor: ax === 0.5 ? "ns-resize" : ay === 0.5 ? "ew-resize" : ax === ay ? "nwse-resize" : "nesw-resize",
        move: (to, square) => {
          const p = inside ? { x: clamp(to.x, 0, width), y: clamp(to.y, 0, height) } : to;
          const from = { x: ax === 0 ? r.x + r.w : r.x, y: ay === 0 ? r.y + r.h : r.y };
          if (inside && this.ratio) { const next = this.cropTo(from, p); if (next.w >= 8 && next.h >= 8) set(next); return; }
          let w = ax === 0.5 ? r.w : p.x - from.x, h = ay === 0.5 ? r.h : p.y - from.y;
          if (square && ax !== 0.5 && ay !== 0.5) { const side = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * side; h = Math.sign(h || 1) * side; }
          const next = upright({ x: from.x, y: from.y, w, h });
          if (inside) { next.w = Math.max(8, Math.min(next.w, width - next.x)); next.h = Math.max(8, Math.min(next.h, height - next.y)); }
          set(next);
        },
      });
    }
    return out;
  }
  private handleAt(p: Point, touch: boolean): Handle | undefined {
    const reach = touch ? 24 : 11;
    let best: Handle | undefined, near = reach;
    for (const handle of this.handles()) { const far = Math.hypot(handle.x * this.view.scale + this.view.x - p.x, handle.y * this.view.scale + this.view.y - p.y); if (far <= near) { near = far; best = handle; } }
    return best;
  }
  private shapeAt(p: Point, touch: boolean): Shape | undefined {
    const reach = (touch ? 14 : 6) / this.view.scale;
    // Drawings lie above redactions, as they are painted; an empty box is taken by its inside only when nothing else is there.
    const order = [...this.shapes].sort((a, b) => Number(b.kind === "redact" || b.kind === "spotlight") - Number(a.kind === "redact" || a.kind === "spotlight")).reverse();
    return order.find((shape) => hit(shape, p.x, p.y, reach) === 2) ?? order.find((shape) => hit(shape, p.x, p.y, reach) === 1);
  }

  // Hands ----------------------------------------------------------------------------------------------------------

  private down = (event: PointerEvent) => {
    if (!this.image || (event.button !== 0 && event.button !== 1)) return;
    event.preventDefault();
    const here = this.local(event), touch = event.pointerType === "touch";
    if (this.writing) { this.write(); this.stage.focus({ preventScroll: true }); return; }
    this.stage.focus({ preventScroll: true });
    this.pointers.set(event.pointerId, here);
    try { this.stage.setPointerCapture(event.pointerId); } catch { /* a pointer that is already gone */ }
    if (this.pointers.size === 2) return this.startPinch();
    if (this.pointers.size > 2) return;
    if (this.space || event.button === 1) { this.drag = { kind: "pan", from: here, was: { x: this.view.x, y: this.view.y } }; return; }
    const p = this.toImage(here), handle = this.handleAt(here, touch);
    if (handle) { this.drag = { kind: "handle", handle }; return; }
    if (this.tool === "crop") {
      const r = this.kept(), inside = Boolean(this.crop) && p.x > r.x && p.y > r.y && p.x < r.x + r.w && p.y < r.y + r.h;
      this.drag = { kind: "crop", from: p, was: r, fresh: !inside };
      return;
    }
    const reach = (touch ? 14 : 6) / this.view.scale, chosen = this.current();
    const under = this.tool === "select" ? this.shapeAt(p, touch) : chosen && hit(chosen, p.x, p.y, reach) === 2 ? chosen : undefined;
    if (under) { this.selected = under.id; this.drag = { kind: "move", shape: under, from: p }; this.refresh(); return; }
    if (this.tool === "select") {
      this.selected = null;
      this.refresh();
      this.drag = { kind: "pan", from: here, was: { x: this.view.x, y: this.view.y } };
      return;
    }
    if (this.tool === "text") {
      const text = this.shapeAt(p, touch);
      if (text?.kind === "text") return this.startWriting(text, false);
      const size = this.sizeFor("text", this.level);
      this.pointers.delete(event.pointerId);
      return this.startWriting({ id: newId(), kind: "text", x: p.x, y: p.y - size * 0.62, text: "", color: this.color, size }, true);
    }
    this.selected = null;
    this.drag = { kind: "draw", shape: this.fresh(p), from: p };
    if (this.tool === "step") { this.shapes = [...this.shapes, this.drag.shape]; this.draw(); }
  };

  private fresh(p: Point): Shape {
    const kind = this.tool as Exclude<Tool, "select" | "crop" | "text">, base = { id: newId(), color: this.own[kind] ?? this.color, size: this.sizeFor(kind, this.level) }, area = { x: p.x, y: p.y, w: 0, h: 0 };
    switch (kind) {
      case "arrow": case "line": return { ...base, kind, x1: p.x, y1: p.y, x2: p.x, y2: p.y };
      case "pen": case "highlight": return { ...base, kind, points: [p.x, p.y] };
      case "step": return { ...base, kind, x: p.x, y: p.y };
      case "redact": return { ...base, ...area, kind, style: this.redactStyle };
      case "spotlight": return { ...base, ...area, kind };
      default: return { ...base, ...area, kind, filled: this.filled };
    }
  }

  private move = (event: PointerEvent) => {
    const here = this.local(event);
    if (this.pointers.has(event.pointerId)) this.pointers.set(event.pointerId, here);
    if (this.pinch) return this.movePinch();
    const { drag } = this;
    if (!drag) {
      if (event.pointerType !== "touch" && this.image) {
        const handle = this.handleAt(here, false), p = this.toImage(here), chosen = this.current(), over = this.tool === "select" ? this.shapeAt(p, false) : chosen && hit(chosen, p.x, p.y, 6 / this.view.scale) === 2;
        this.stage.style.cursor = this.space ? "grab" : handle ? handle.cursor : over ? "move" : this.tool === "text" ? "text" : "";
      }
      return;
    }
    const p = this.toImage(here), square = event.shiftKey;
    if (drag.kind === "pan") { this.view.x = drag.was.x + here.x - drag.from.x; this.view.y = drag.was.y + here.y - drag.from.y; this.fitted = false; this.bound(); return; }
    if (drag.kind === "handle") drag.handle.move(p, square);
    if (drag.kind === "move") this.change(moved(drag.shape, p.x - drag.from.x, p.y - drag.from.y));
    if (drag.kind === "crop") {
      const { width, height } = this.image!;
      if (drag.fresh) {
        const r = this.cropTo(drag.from, p);
        if (r.w >= 8 && r.h >= 8) this.crop = r;
      } else this.crop = { ...drag.was, x: clamp(drag.was.x + p.x - drag.from.x, 0, width - drag.was.w), y: clamp(drag.was.y + p.y - drag.from.y, 0, height - drag.was.h) };
    }
    if (drag.kind === "draw") {
      const { shape, from } = drag;
      if (isLine(shape)) { const end = square ? straight(from, p) : p; shape.x2 = end.x; shape.y2 = end.y; }
      else if (isStroke(shape)) {
        // Every place the pointer passed since the last frame, so a fast stroke stays round.
        const passed = (event.getCoalescedEvents?.() ?? []).map((e) => this.toImage(this.local(e)));
        for (const q of passed.length ? passed : [p]) {
          const n = shape.points.length, end = square ? straight(from, q) : q;
          if (square) shape.points = [from.x, from.y, end.x, end.y];
          else if (Math.hypot(end.x - shape.points[n - 2], end.y - shape.points[n - 1]) > 1.5 / this.view.scale) shape.points.push(end.x, end.y);
        }
      } else if (shape.kind === "step" || shape.kind === "text") { shape.x = p.x; shape.y = p.y; }
      else {
        const area = shape as Shape & Rect;
        let w = p.x - from.x, h = p.y - from.y;
        if (square) { const side = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * side; h = Math.sign(h || 1) * side; }
        Object.assign(area, shape.kind === "redact" ? covering({ x: from.x, y: from.y, w, h }, this.unit) : { w, h });
      }
      if (!this.shapes.includes(shape)) this.shapes = [...this.shapes, shape];
    }
    this.draw();
  };

  private up = (event: PointerEvent) => {
    // A busy phone leaves out the last movements: a drawing ends where the finger left the screen.
    if (event.type === "pointerup" && this.drag && !this.pinch) this.move(event);
    this.pointers.delete(event.pointerId);
    if (this.pinch) { if (!this.pointers.size) this.pinch = null; return; }
    const { drag } = this;
    this.drag = null;
    if (!drag) return;
    if (drag.kind === "draw") {
      const { shape } = drag, end = this.toImage(this.local(event)), b = boundsOf(shape);
      // A cover is never thinner than a line of text, so for one the way the pointer went tells a click from a drawing.
      const far = (shape.kind === "redact" ? Math.max(Math.abs(end.x - drag.from.x), Math.abs(end.y - drag.from.y)) : Math.max(b.w, b.h)) * this.view.scale;
      if (shape.kind !== "step" && !isStroke(shape) && far < 5) {
        // A click, not a drawing: it chooses what is under it.
        this.shapes = this.shapes.filter((other) => other !== shape);
        this.selected = event.type === "pointercancel" ? null : this.shapeAt(drag.from, event.pointerType === "touch")?.id ?? null;
        this.refresh();
        return;
      }
      if (event.type === "pointercancel") { this.shapes = this.shapes.filter((other) => other !== shape); this.refresh(); return; }
      if (!this.shapes.includes(shape)) this.shapes = [...this.shapes, shape];
      const done = "w" in shape ? ({ ...shape, ...upright(shape) } as Shape) : { ...shape };
      this.change(done);
      this.selected = isStroke(shape) ? null : shape.id;
    }
    if (drag.kind === "pan") return this.draw();
    this.commit();
  };

  private startPinch() {
    if (this.drag?.kind === "draw") { const { shape } = this.drag; this.shapes = this.shapes.filter((other) => other !== shape); }
    this.drag = null;
    const [a, b] = [...this.pointers.values()], at = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    this.pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, scale: this.view.scale, at };
    this.draw();
  }
  private movePinch() {
    if (this.pointers.size < 2 || !this.pinch) return;
    const [a, b] = [...this.pointers.values()], at = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    this.view.x += at.x - this.pinch.at.x;
    this.view.y += at.y - this.pinch.at.y;
    this.pinch.at = at;
    this.zoom((this.pinch.scale * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.distance / this.view.scale, at);
  }

  private wheel = (event: WheelEvent) => {
    if (!this.image) return;
    const by = event.deltaMode === 1 ? 16 : 1;
    if (event.ctrlKey || event.metaKey) { event.preventDefault(); this.zoom(Math.exp(clamp(-event.deltaY * by, -60, 60) * 0.01), this.local(event)); return; }
    // A picture that fits lets the page under the editor scroll on.
    if (this.fitted) return;
    event.preventDefault();
    this.view.x -= event.deltaX * by;
    this.view.y -= event.deltaY * by;
    this.bound();
  };

  private twice = (event: MouseEvent) => {
    if (!this.image || this.writing) return;
    const shape = this.shapeAt(this.toImage(this.local(event)), false);
    if (shape?.kind === "text") this.startWriting(shape, false);
  };

  // Writing --------------------------------------------------------------------------------------------------------

  private startWriting(shape: TextShape, fresh: boolean) {
    this.drag = null;
    if (fresh) this.shapes = [...this.shapes, shape];
    this.selected = shape.id;
    this.writing = { id: shape.id, fresh };
    this.typing.value = shape.text;
    this.typing.hidden = false;
    this.refresh();
    this.placeTyping();
    this.typing.focus({ preventScroll: true });
  }
  private typed() {
    const shape = this.current();
    if (!this.writing || shape?.kind !== "text") return;
    this.change({ ...shape, text: this.typing.value });
    this.placeTyping();
  }
  private placeTyping() {
    const shape = this.current();
    if (!this.writing || shape?.kind !== "text") return;
    const { scale, x, y } = this.view, { w, h } = textLines(shape), { style } = this.typing;
    style.left = `${shape.x * scale + x}px`;
    style.top = `${shape.y * scale + y}px`;
    style.width = `${(w + shape.size * 0.6) * scale}px`;
    style.height = `${h * scale}px`;
    style.fontSize = `${shape.size * scale}px`;
    style.fontFamily = FONT;
    style.color = shape.color;
    const halo = against(shape.color), r = Math.max(1, shape.size * scale * 0.06);
    style.textShadow = [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]].map(([a, b]) => `${a * r}px ${b * r}px 0 ${halo}`).join(",");
  }
  /** Ends typing: what was typed becomes part of the picture. */
  private write() {
    const { writing } = this;
    if (!writing) return;
    this.writing = null;
    this.typing.hidden = true;
    const shape = this.shapes.find((other) => other.id === writing.id);
    if (shape?.kind === "text") {
      const text = this.typing.value.replace(/\s+$/, "");
      if (text) this.change({ ...shape, text }); else { this.shapes = this.shapes.filter((other) => other !== shape); this.selected = null; }
    }
    this.commit();
  }

  // Keys -----------------------------------------------------------------------------------------------------------

  private keydown = (event: KeyboardEvent) => {
    const command = event.metaKey || event.ctrlKey, key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const used = () => { event.preventDefault(); event.stopPropagation(); };
    if (command && key === "Enter") { used(); this.write(); void this.done(); return; }
    if (this.writing) {
      if (key === "Escape") { used(); this.write(); this.stage.focus({ preventScroll: true }); }
      else if (!command) event.stopPropagation();
      return;
    }
    if (!this.image || event.isComposing) return;
    if (command) {
      if (key === "z") { used(); if (event.shiftKey) this.redo(); else this.undo(); }
      else if (key === "y") { used(); this.redo(); }
      else if (key === "d" && this.selected) { used(); this.duplicate(); }
      else if (key === "=" || key === "+") { used(); this.zoom(1.25); }
      else if (key === "-") { used(); this.zoom(1 / 1.25); }
      else if (key === "0") { used(); this.fit(); }
      return;
    }
    if (key === "Escape") {
      if (this.tool === "crop") { used(); this.leaveCrop(); }
      else if (this.selected) { used(); this.selected = null; this.refresh(); }
      return;
    }
    if (event.altKey && !key.startsWith("Arrow")) return;
    if (key in KEYS && this.tools.includes(KEYS[key]) && !event.shiftKey) { used(); this.setTool(KEYS[key]); this.stage.focus({ preventScroll: true }); return; }
    if (event.target !== this.stage) return;
    const shape = this.current();
    if (key === " ") { used(); this.space = true; }
    else if (key === "Delete" || key === "Backspace") { if (shape) { used(); this.remove(); } }
    else if (key === "Enter") { used(); if (this.tool === "crop") this.leaveCrop(); else if (shape?.kind === "text") this.startWriting(shape, false); else if (!shape) this.addInTheMiddle(); }
    else if (key === "[" || key === "]") {
      if (!this.shapes.length) return;
      used();
      const at = this.shapes.findIndex((other) => other.id === this.selected), next = key === "]" ? at + 1 : at < 0 ? this.shapes.length - 1 : at - 1 + this.shapes.length;
      const chosen = this.shapes[next % this.shapes.length];
      this.selected = chosen.id;
      this.say.textContent = `${this.t[chosen.kind]} ${(next % this.shapes.length) + 1}/${this.shapes.length}`;
      this.refresh();
    } else if (key.startsWith("Arrow") && (shape || this.tool === "crop")) {
      used();
      const far = (event.shiftKey ? 10 : 1) * Math.max(1, this.unit), dx = key === "ArrowLeft" ? -far : key === "ArrowRight" ? far : 0, dy = key === "ArrowUp" ? -far : key === "ArrowDown" ? far : 0;
      if (!shape) {
        const r = this.kept(), { width, height } = this.image;
        this.crop = event.altKey ? this.ratio ? this.cropTo(r, { x: r.x + Math.max(8, r.w + dx + dy * this.ratio), y: r.y }) : { ...r, w: clamp(r.w + dx, 8, width - r.x), h: clamp(r.h + dy, 8, height - r.y) } : { ...r, x: clamp(r.x + dx, 0, width - r.w), y: clamp(r.y + dy, 0, height - r.h) };
      } else if (!event.altKey) this.change(moved(shape, dx, dy));
      else if (isLine(shape)) this.change({ ...shape, x2: shape.x2 + dx, y2: shape.y2 + dy });
      else if ("w" in shape) this.change({ ...shape, w: Math.max(4, shape.w + dx), h: Math.max(4, shape.h + dy) } as Shape);
      this.commit();
    }
  };

  /** Without a mouse: Enter puts the tool's shape in the middle, the arrow keys move it, Alt and the arrow keys size it. */
  private addInTheMiddle() {
    if (this.tool === "select" || this.tool === "crop") return;
    const at = this.toImage({ x: this.stage.clientWidth / 2, y: this.stage.clientHeight / 2 }), r = this.kept(), wide = Math.min(r.w, r.h) * 0.25;
    if (this.tool === "text") { const size = this.sizeFor("text", this.level); return this.startWriting({ id: newId(), kind: "text", x: at.x - wide / 2, y: at.y - size / 2, text: "", color: this.color, size }, true); }
    const shape = this.fresh(at);
    if (isLine(shape)) Object.assign(shape, { x1: at.x - wide, y1: at.y + wide / 2, x2: at.x, y2: at.y });
    else if (isStroke(shape)) shape.points = [at.x - wide, at.y, at.x + wide, at.y];
    else if ("w" in shape) Object.assign(shape, { x: at.x - wide, y: at.y - wide / 2, w: wide * 2, h: wide });
    this.shapes = [...this.shapes, shape];
    this.selected = shape.id;
    this.say.textContent = this.t[shape.kind];
    this.commit();
  }

  // Painting the screen --------------------------------------------------------------------------------------------

  private draw() { if (!this.frame && !this.gone) this.frame = requestAnimationFrame(() => { this.frame = 0; this.paintScreen(); }); }

  private paintScreen() {
    const width = this.stage.clientWidth, height = this.stage.clientHeight, dense = Math.min(3, window.devicePixelRatio || 1), ctx = this.canvas.getContext("2d");
    if (!ctx || !width || !height) return;
    if (this.canvas.width !== Math.round(width * dense) || this.canvas.height !== Math.round(height * dense)) { this.canvas.width = Math.round(width * dense); this.canvas.height = Math.round(height * dense); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.image) return;
    const { scale, x, y } = this.view, r = this.shown(), at = { x: r.x * scale + x, y: r.y * scale + y, w: r.w * scale, h: r.h * scale };
    ctx.setTransform(dense, 0, 0, dense, 0, 0);
    ctx.save();
    ctx.shadowColor = "rgba(15, 23, 42, 0.22)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = "#fff";
    ctx.fillRect(at.x, at.y, at.w, at.h);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(at.x, at.y, at.w, at.h);
    ctx.clip();
    ctx.setTransform(scale * dense, 0, 0, scale * dense, x * dense, y * dense);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    paint(ctx, this.picture(), this.writing?.id);
    ctx.restore();
    ctx.setTransform(dense, 0, 0, dense, 0, 0);
    const accent = getComputedStyle(this.root).getPropertyValue("--accent").trim() || "#0075de";
    if (this.tool === "crop") {
      const c = this.kept(), b = { x: c.x * scale + x, y: c.y * scale + y, w: c.w * scale, h: c.h * scale };
      ctx.fillStyle = "rgba(8, 12, 22, 0.55)";
      ctx.beginPath(); ctx.rect(at.x, at.y, at.w, at.h); ctx.rect(b.x, b.y, b.w, b.h); ctx.fill("evenodd");
      ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const third of [1 / 3, 2 / 3]) { ctx.moveTo(b.x + b.w * third, b.y); ctx.lineTo(b.x + b.w * third, b.y + b.h); ctx.moveTo(b.x, b.y + b.h * third); ctx.lineTo(b.x + b.w, b.y + b.h * third); }
      ctx.stroke();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    }
    const shape = this.current();
    if (shape && !this.writing && !this.drag && shape.kind !== "arrow" && shape.kind !== "line") {
      const b = boundsOf(shape), pad = isStroke(shape) ? shape.size / 2 : shape.kind === "text" ? shape.size * 0.12 : 0;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect((b.x - pad) * scale + x, (b.y - pad) * scale + y, (b.w + pad * 2) * scale, (b.h + pad * 2) * scale);
      ctx.setLineDash([]);
    }
    if (!this.drag || this.drag.kind === "handle") for (const handle of this.handles()) {
      ctx.beginPath();
      ctx.arc(handle.x * scale + x, handle.y * scale + y, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    }
  }

  /** Puts the keyboard on the picture. */
  focus(): void { this.stage.focus({ preventScroll: true }); }

  /** Takes the editor off the page. */
  destroy(): void {
    this.gone = true;
    this.loading += 1;
    cancelAnimationFrame(this.frame);
    this.watch.disconnect();
    this.dark?.removeEventListener?.("change", this.retheme);
    this.shadow.replaceChildren();
    this.source = this.image = null;
    this.shapes = [];
  }
}

/** The nearest point on a line at 0, 45 or 90 degrees, for a drawing made with Shift held. */
function straight(from: Point, to: Point): Point {
  const angle = Math.round(Math.atan2(to.y - from.y, to.x - from.x) / (Math.PI / 4)) * (Math.PI / 4), far = Math.hypot(to.x - from.x, to.y - from.y);
  return { x: from.x + Math.cos(angle) * far, y: from.y + Math.sin(angle) * far };
}
