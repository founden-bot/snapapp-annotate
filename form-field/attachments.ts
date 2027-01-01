/** Action Text starts direct uploads as soon as the editor accepts a file. Intervene before that point. */
type Composer = HTMLElement & {
  editor?: { insertFile(file: File): void };
  contents?: { uploadFiles(files: File[], options: { selectLast: boolean }): void };
};

export const canReviewAttachment = (file: File) => /^image\/(png|jpeg|webp)$/i.test(file.type);

export function installAttachments(review: (file: File, settings: string) => Promise<File | null>, root: HTMLElement | Document = document) {
  const events = new AbortController();
  const { signal } = events;
  // Both editors check a file again on insertion. Only our newly rendered file gets through on that pass.
  const finished = new WeakSet<File>();
  const pending = new WeakMap<HTMLFormElement, { count: number }>();
  const messages = new WeakMap<Composer, HTMLElement>();
  let queue = Promise.resolve();
  let generation = 0;
  document.addEventListener("turbo:before-cache", () => { generation++; }, { signal });
  document.addEventListener("reset", (event) => {
    if (event.target instanceof HTMLFormElement) pending.delete(event.target);
  }, { capture: true, signal });
  document.addEventListener("submit", (event) => {
    if (event.target instanceof HTMLFormElement && pending.has(event.target)) event.preventDefault();
  }, { capture: true, signal });

  function accept(event: Event) {
    const target = event.target as Composer;
    if (event.defaultPrevented || !event.cancelable || !(target instanceof HTMLElement)) return;
    const settings = target.dataset.annotateAttachments;
    if (settings === undefined) return;
    const trix = event.type === "trix-file-accept";
    const file: File | undefined = trix ? (event as Event & { file: File }).file : (event as CustomEvent).detail?.file;
    if (!file || finished.has(file) || !canReviewAttachment(file)) return;
    event.preventDefault();
    const form = target.closest("form"), start = generation;
    const batch = form && (pending.get(form) ?? { count: 0 });
    if (form && batch) {
      batch.count++;
      pending.set(form, batch);
    }
    const current = () => !signal.aborted && root.contains(target) && (!form || pending.get(form) === batch) && generation === start && target.isConnected && target.closest("form") === form &&
      target.dataset.annotateAttachments === settings && !target.matches("[disabled], [readonly]");
    // Pasting or dropping several pictures must never stack dialogs or send the result to another field.
    queue = queue.then(async () => {
      try {
        if (!current()) return;
        messages.get(target)?.remove();
        const result = await review(file, settings);
        if (!result || !current()) return;
        finished.add(result);
        target.focus({ preventScroll: true });
        if (trix) target.editor!.insertFile(result);
        else target.contents!.uploadFiles([result], { selectLast: true });
      } catch {
        if (!current()) return;
        const message = document.createElement("p");
        message.setAttribute("role", "alert");
        message.textContent = target.dataset.annotationError || "The image could not be attached. Please try again.";
        target.after(message);
        messages.set(target, message);
      } finally {
        if (form && batch && --batch.count === 0 && pending.get(form) === batch) pending.delete(form);
      }
    });
  }
  root.addEventListener("trix-file-accept", accept, { signal });
  root.addEventListener("lexxy:file-accept", accept, { signal });
  return () => events.abort();
}
