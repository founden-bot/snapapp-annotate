import { pickImage } from "../../src/source";

/** Listen only on this button. File objects stay in the browser, including on Blazor Server. */
export function bindImageInput(
  button: HTMLButtonElement,
  review: (file: File, signal: AbortSignal) => Promise<void>,
  fail: (message: string) => void,
) {
  const events = new AbortController();
  const { signal } = events;
  let active: AbortController | undefined;
  const enabled = () => !signal.aborted && button.isConnected && !button.matches(":disabled");
  const stop = () => active?.abort();
  async function open(file: File | null) {
    if (!file || active || !enabled()) return;
    if (!file.type.startsWith("image/")) return fail("Choose a picture file.");
    const current = active = new AbortController();
    const observer = new MutationObserver(() => { if (!enabled()) current.abort(); });
    observer.observe(document.documentElement, { childList: true, subtree: true, attributeFilter: ["disabled"] });
    const form = button.form;
    form?.addEventListener("reset", stop);
    try {
      await review(file, current.signal);
    } catch (error) {
      if (!current.signal.aborted && enabled()) fail(error instanceof Error ? error.message : "The image could not be opened.");
    } finally {
      observer.disconnect();
      form?.removeEventListener("reset", stop);
      active = undefined;
    }
  }
  function accept(event: ClipboardEvent | DragEvent) {
    const files = ("clipboardData" in event ? event.clipboardData : event.dataTransfer)?.files;
    if (event.defaultPrevented || !files?.length) return;
    event.preventDefault();
    event.stopPropagation();
    if (!enabled() || active) return;
    if (files.length > 1) return fail("Choose one picture at a time.");
    void open(files[0]);
  }
  button.addEventListener("dragover", event => {
    if (event.dataTransfer?.types.includes("Files")) {
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = enabled() && !active ? "copy" : "none";
    }
  }, { signal });
  button.addEventListener("drop", accept, { signal });
  button.addEventListener("paste", accept, { signal });
  button.addEventListener("click", () => {
    if (enabled() && !active) void pickImage().then(open);
  }, { signal });
  return { open, destroy() { events.abort(); stop(); } };
}
