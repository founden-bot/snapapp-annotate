/**
 * <snapapp-annotate src="/photo.png" tools="arrow,text,redact" language="de"></snapapp-annotate>
 * Importing this file defines the element. It sends `save` (detail: the result), `cancel`, `change` (detail: the drawings)
 * and `error`. In code: `element.load(file)`, `element.editor`.
 */
import { Annotator } from "./editor";
import type { AnnotationState, AnnotatorOptions, ImageSource, RedactStyle, Tool } from "./types";

const Base = (typeof HTMLElement === "undefined" ? class {} : HTMLElement) as typeof HTMLElement;

export class SnapAppAnnotateElement extends Base {
  static observedAttributes = ["src", "tools", "language", "theme", "license-key", "crop-ratio"];
  /** The editor inside, once the element is on the page. */
  editor: Annotator | null = null;
  /** Options that do not fit in an attribute. Set them before the element is put on the page. */
  options: AnnotatorOptions = {};
  private waiting: { image: ImageSource; state?: AnnotationState | null } | null = null;

  connectedCallback(): void { this.start(); }
  disconnectedCallback(): void { this.editor?.destroy(); this.editor = null; }
  attributeChangedCallback(name: string, before: string | null, now: string | null): void {
    if (!this.editor || before === now) return;
    if (name === "src") { if (now) void this.load(now, null).catch(() => {}); } else this.start(this.editor.getState());
  }

  /** Opens a picture: a file, an address, a canvas. */
  async load(image: ImageSource, state?: AnnotationState | null): Promise<void> {
    this.waiting = { image, state };
    await this.editor?.load(image, state);
  }

  private start(state?: AnnotationState) {
    const list = (this.getAttribute("tools") ?? "").split(/[\s,]+/).filter(Boolean) as Tool[], tell = (name: string, detail?: unknown) => this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
    this.editor?.destroy();
    this.editor = new Annotator(this, {
      ...this.options,
      ...(list.length ? { tools: list } : {}),
      ...(this.hasAttribute("language") ? { language: this.getAttribute("language")! } : {}),
      ...(this.hasAttribute("theme") ? { theme: this.getAttribute("theme") as "light" | "dark" | "auto" } : {}),
      ...(this.hasAttribute("license-key") ? { licenseKey: this.getAttribute("license-key")! } : {}),
      ...(this.hasAttribute("crop-ratio") ? { cropRatio: this.getAttribute("crop-ratio")! } : {}),
      ...(this.hasAttribute("redact-style") ? { redactStyle: this.getAttribute("redact-style") as RedactStyle } : {}),
      cancelButton: this.options.cancelButton ?? this.hasAttribute("cancel-button"),
      onSave: (result) => { const saved = this.options.onSave?.(result); tell("save", result); return saved; },
      onCancel: () => { this.options.onCancel?.(); tell("cancel"); },
      onChange: (drawings) => { this.options.onChange?.(drawings); tell("change", drawings); },
      onError: (error) => { this.options.onError?.(error); tell("error", error); },
    });
    const source = this.waiting?.image ?? this.getAttribute("src");
    if (source) void this.editor.load(source, state ?? this.waiting?.state).catch(() => {});
  }
}

if (typeof customElements !== "undefined" && !customElements.get("snapapp-annotate")) customElements.define("snapapp-annotate", SnapAppAnnotateElement);

declare global { interface HTMLElementTagNameMap { "snapapp-annotate": SnapAppAnnotateElement } }
