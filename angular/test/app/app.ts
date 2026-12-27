// The app of the tests: what the README shows, and a page that counts Angular's checks while somebody draws.
import { Component, inject, signal, type DoCheck } from "@angular/core";
import { ImageMarkup, ImageMarkupComponent, type AnnotateResult, type AnnotatorOptions } from "ngx-image-markup";

/** The license key a test puts in the address. */
const key = () => new URLSearchParams(location.search).get("key") ?? undefined;

@Component({
  selector: "app-root",
  standalone: true,
  imports: [ImageMarkupComponent],
  template: `
    <input type="file" accept="image/*" (change)="pick($event)" />
    <button id="upload" (click)="upload()">Upload</button>
    <button id="page" (click)="shown.set(!shown())">Page</button>
    <button id="other" (click)="photo = '/other.png'; note.set('other')">Other picture</button>
    <button id="tools" (click)="options = { tools: ['arrow', 'box'], cancelButton: true }; note.set('tools')">Other tools</button>
    <button id="same" (click)="options = { tools: ['arrow', 'box'], cancelButton: true }; note.set('same')">Same tools</button>
    <p id="said">{{ said() }}</p><p id="note">{{ note() }}</p><p id="error">{{ error() }}</p><p id="drawn">{{ drawn() }}</p>
    @if (address()) { <img id="result" [src]="address()" alt="Your photo" width="80" height="60" /> }
    @if (shown()) {
      <image-markup #m="imageMarkup" [image]="photo" [options]="options" (saved)="keep($event)" (cancelled)="said.set('cancelled')"
        (changed)="drawn.set($event.shapes.length)" (failed)="error.set($event.message)" style="height: 500px" />
      <button id="undo" (click)="m.editor?.undo()">Undo</button>
    }
  `,
})
export class App implements DoCheck {
  private readonly markup = inject(ImageMarkup);
  readonly address = signal("");
  readonly said = signal("");
  readonly note = signal("");
  readonly error = signal("");
  readonly drawn = signal(-1);
  readonly shown = signal(false);
  photo = "/photo.png";
  options: AnnotatorOptions = { licenseKey: key() };
  tries = 0;

  ngDoCheck() { const w = window as unknown as { checks?: number }; w.checks = (w.checks ?? 0) + 1; }

  async pick(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const result = await this.markup.open(file, { licenseKey: key() });
    if (result) this.address.set(URL.createObjectURL(result.blob));
    this.said.set(result ? `${result.width}x${result.height} ${result.state.shapes.map((shape) => shape.kind).join("+")}` : "nothing");
  }

  async upload() {
    const result = await this.markup.open("/photo.png", {
      onSave: async ({ blob }) => {
        const form = new FormData();
        form.append("photo", blob, "photo.png");
        const answer = await fetch("/upload" + (this.tries++ ? "" : "-fails"), { method: "POST", body: form });
        if (!answer.ok) throw new Error("not sent");
      },
    });
    this.said.set(result ? "uploaded" : "nothing");
  }

  keep({ width, height, state }: AnnotateResult) { this.said.set(`saved ${width}x${height} ${state.shapes.length}`); }
}
