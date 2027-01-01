import { bindReviewedField } from "./field";

// Also covers new partial views inserted by the host after the initial render.
if (!customElements.get("snapapp-image-field")) {
  customElements.define("snapapp-image-field", class extends HTMLElement {
    private binding?: ReturnType<typeof bindReviewedField>;
    connectedCallback() {
      queueMicrotask(() => {
        if (this.isConnected && !this.binding) this.binding = bindReviewedField(this);
      });
    }
    disconnectedCallback() {
      this.binding?.destroy();
      this.binding = undefined;
    }
  });
}
