import { Component, inject, signal } from "@angular/core";
import { ImageMarkup, canCaptureScreen, imageFrom, type AnnotateResult, type AnnotationState, type ImageSource } from "ngx-image-markup";

/** The original stays beside the finished picture, so the marks can still be moved. Send only `finished` to other people: it is the one where covered parts are gone. */
interface Photo { id: number; original: ImageSource; marks: AnnotationState | null; finished: Blob; address: string }

@Component({
  selector: "app-root",
  host: { "(document:paste)": "paste($event)" },
  template: `
    <main>
      <h1>Report a problem</h1>
      <p>Choose a picture or paste one, and point at what is wrong. Press it again to change the marks.</p>
      <div class="buttons">
        <label>Choose a picture<input type="file" accept="image/*" (change)="choose($event)" /></label>
        @if (screen) { <button type="button" (click)="capture()">Take a picture of a window</button> }
      </div>
      <ul>
        @for (photo of photos(); track photo.id) {
          <li><button type="button" (click)="change(photo)"><img [src]="photo.address" alt="Picture in this report. Press to change its marks" /></button></li>
        }
      </ul>
    </main>
  `,
})
export class App {
  private readonly markup = inject(ImageMarkup);
  readonly photos = signal<Photo[]>([]);
  readonly screen = canCaptureScreen();

  async choose(event: Event) {
    const input = event.target as HTMLInputElement, file = input.files?.[0];
    input.value = "";
    if (file) await this.add(file);
  }

  async paste(event: ClipboardEvent) {
    const picture = imageFrom(event);
    if (picture) await this.add(picture);
  }

  async capture() {
    const result = await this.markup.openScreen().catch(() => null); // refused, or no window chosen
    // The window itself is not kept: the finished picture is what opens the next time.
    if (result) this.keep(Date.now(), result.blob, { ...result, state: null });
  }

  private async add(original: ImageSource) {
    const result = await this.markup.open(original);
    if (result) this.keep(Date.now(), original, result);
  }

  async change(photo: Photo) {
    const result = await this.markup.open(photo.original, { state: photo.marks });
    if (result) this.keep(photo.id, photo.original, result);
  }

  private keep(id: number, original: ImageSource, { blob, state }: Omit<AnnotateResult, "state"> & { state: AnnotationState | null }) {
    const photo: Photo = { id, original, marks: state, finished: blob, address: URL.createObjectURL(blob) };
    this.photos.update((all) => (all.some((one) => one.id === id) ? all.map((one) => (one.id === id ? photo : one)) : [...all, photo]));
  }
}
