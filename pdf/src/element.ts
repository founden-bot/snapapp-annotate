/** Standard Web Component: <pdf-redaction-editor src="..." license-key="..." worker-src="..."></pdf-redaction-editor> */
import { createPdfRedactor } from "./editor";
import type { PdfRedactionResult, PdfRedactorInstance, PdfSource } from "./types";

export class PdfRedactionElement extends HTMLElement {
  static observedAttributes = ["src", "license-key", "worker-src", "dpi"];

  private instance: PdfRedactorInstance | null = null;
  private mountEl: HTMLDivElement;
  private currentSource: PdfSource | null = null;

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: "open" });
    this.mountEl = document.createElement("div");
    this.mountEl.style.width = "100%";
    this.mountEl.style.height = "100%";
    shadow.appendChild(this.mountEl);
  }

  get source(): PdfSource | null {
    return this.currentSource;
  }

  set source(value: PdfSource | null) {
    this.currentSource = value;
    this.remount();
  }

  connectedCallback(): void {
    if (!this.style.display) this.style.display = "block";
    if (!this.style.height) this.style.height = "640px";
    const src = this.getAttribute("src");
    if (src && !this.currentSource) this.currentSource = src;
    this.remount();
  }

  disconnectedCallback(): void {
    this.instance?.destroy();
    this.instance = null;
  }

  attributeChangedCallback(name: string, _oldValue: string | null, newValue: string | null): void {
    if (name === "src" && newValue) this.currentSource = newValue;
    if (this.isConnected) this.remount();
  }

  private remount(): void {
    this.instance?.destroy();
    this.instance = null;
    if (!this.currentSource) return;

    this.instance = createPdfRedactor(this.mountEl, this.currentSource, {
      licenseKey: this.getAttribute("license-key") ?? undefined,
      workerSrc: this.getAttribute("worker-src") ?? undefined,
      dpi: Number(this.getAttribute("dpi")) || 150,
      onSave: (result: PdfRedactionResult) => {
        this.dispatchEvent(new CustomEvent("save", { detail: result, bubbles: true, composed: true }));
      },
      onCancel: () => {
        this.dispatchEvent(new CustomEvent("cancel", { bubbles: true, composed: true }));
      },
    });
  }
}

if (typeof customElements !== "undefined" && !customElements.get("pdf-redaction-editor")) {
  customElements.define("pdf-redaction-editor", PdfRedactionElement);
}
