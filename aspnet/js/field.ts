import { bindImageInput } from "../../blazor/js/input";
import { annotate } from "../../src/index";

/** Only rendered bytes ever enter the named file input. The original picker is detached. */
export function bindReviewedField(root: HTMLElement, reviewStarted?: (file: File) => {
  edited: () => void;
  saved: (shapes: number) => void;
  cancelled: () => void;
}) {
  const button = root.querySelector<HTMLButtonElement>("button[data-choose]")!;
  const upload = root.querySelector<HTMLInputElement>("input[type=file]")!;
  const preview = root.querySelector<HTMLImageElement>("img")!;
  const remove = root.querySelector<HTMLButtonElement>("button[data-remove]")!;
  const status = root.querySelector<HTMLElement>("[role=status]")!;
  const events = new AbortController();
  const { signal } = events;
  let url: string | undefined;
  const show = () => {
    if (url) URL.revokeObjectURL(url);
    const file = upload.files?.[0];
    url = file ? URL.createObjectURL(file) : undefined;
    if (url) preview.src = url;
    else preview.removeAttribute("src");
    upload.disabled = preview.hidden = remove.hidden = !file;
    status.textContent = file ? file.name : "";
  };
  const publish = () => {
    show();
    upload.dispatchEvent(new Event("input", { bubbles: true }));
    upload.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const chooser = bindImageInput(button, async (file, pending) => {
    status.textContent = "";
    const review = reviewStarted?.(file);
    const result = await annotate(file, {
      tool: "redact",
      redactStyle: "solid",
      licenseKey: root.dataset.licenseKey,
      onChange: review?.edited,
    }, pending);
    if (pending.aborted || signal.aborted || !button.isConnected || button.matches(":disabled")) return;
    if (!result) { show(); review?.cancelled(); return; }
    const files = new DataTransfer();
    files.items.add(new File([result.blob], "screenshot.png", { type: result.blob.type }));
    upload.files = files.files;
    publish();
    review?.saved(result.state.shapes.length);
  }, message => { status.textContent = message; });
  remove.addEventListener("click", () => {
    upload.value = "";
    publish();
    button.focus();
  }, { signal });
  button.form?.addEventListener("reset", () => {
    // A native click can run microtasks before the reset default action.
    // Read the browser's final value, including when a host cancels reset.
    setTimeout(() => { if (!signal.aborted) show(); }, 0);
  }, { signal });
  show();
  button.disabled = false;
  return {
    open: chooser.open,
    destroy() {
      chooser.destroy();
      events.abort();
      button.disabled = true;
      if (url) URL.revokeObjectURL(url);
    },
  };
}
