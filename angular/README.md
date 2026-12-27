# ngx-image-markup

An image editor for **Angular**. People draw arrows, boxes and text on a photo or screenshot, number the steps, crop, rotate and cover what is private, and your app gets the finished picture back.

![The editor open on a screenshot: an arrow, numbered steps and a covered card number](https://raw.githubusercontent.com/founden-bot/snapapp-annotate/main/docs/editor.png)

- **A service and a component**, both standalone. Angular 17 and later, with zone.js or without it, and with server rendering.
- **Fast while drawing.** The editor runs outside Angular's zone, so a moving finger does not start change detection.
- **Covered is covered.** Blur, mosaic and solid covers are painted new and hold nothing of what was under them.
- **Ionic and Capacitor** apps use the same package. It works by touch and without a connection.
- 24 languages, light and dark, and nothing loaded from other servers.

[Try it in your browser](https://snapapp.im/annotate/angular) · [Open in StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/angular-photos) · [License](https://snapapp.im/annotate/angular#license)

## Install

```sh
npm install ngx-image-markup
```

There is no stylesheet and no module to import.

## Open it on a picture

```ts
import { Component, inject, signal } from "@angular/core";
import { ImageMarkup } from "ngx-image-markup";

@Component({
  selector: "app-photo",
  template: `
    <input type="file" accept="image/*" (change)="pick($event)" />
    @if (address()) { <img [src]="address()" alt="Your photo" /> }
  `,
})
export class PhotoComponent {
  private readonly markup = inject(ImageMarkup);
  readonly address = signal("");

  async pick(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const result = await this.markup.open(file); // null when the user cancels
    if (result) this.address.set(URL.createObjectURL(result.blob));
  }
}
```

`open()` takes a file, a blob, a web address, a data URL, or an `<img>` or `<canvas>` on the page. `openScreen()` lets the user choose a window or tab and opens a picture of it. Call it from a click.

## Upload it

Return a promise from `onSave` and the editor waits for it. When the upload fails, it stays open with everything still there and says so, and Done can be pressed again.

```ts
import { HttpClient } from "@angular/common/http";
import { firstValueFrom } from "rxjs";

await this.markup.open(file, {
  onSave: ({ blob }) => {
    const form = new FormData();
    form.append("photo", blob, "photo.png");
    return firstValueFrom(this.http.post("/api/photos", form));
  },
});
```

## Put the editor in your page

Give it a height; the editor fills it.

```ts
import { Component } from "@angular/core";
import { ImageMarkupComponent, type AnnotateResult, type AnnotatorOptions } from "ngx-image-markup";

@Component({
  selector: "app-editor",
  imports: [ImageMarkupComponent],
  template: `<image-markup [image]="photo" [options]="options" (saved)="keep($event)" (cancelled)="close()" style="height: 600px" />`,
})
export class EditorComponent {
  photo = "/photos/roof-12.jpg";
  options: AnnotatorOptions = { tools: ["arrow", "box", "text", "redact"] };
  keep({ blob, state }: AnnotateResult) { /* … */ }
  close() { /* … */ }
}
```

In Angular 17 and 18, write `standalone: true` in your own component.

| Input or output | What it is |
| --- | --- |
| `[image]` | The picture to open. A new one replaces it |
| `[options]` | Every option below. A change makes the editor anew and keeps what was drawn |
| `(saved)` | The user pressed Done: `{ blob, width, height, state }` |
| `(cancelled)` | The user pressed Cancel |
| `(changed)` | Something was drawn, moved or undone. The drawings as plain data |
| `(failed)` | An `Error`, such as a picture that cannot be opened |

A template variable gives you the editor itself: `<image-markup #m="imageMarkup" />`, then `m.editor?.toBlob()` or `m.editor?.undo()`.

## Ionic and Capacitor

```ts
import { Camera, CameraResultType } from "@capacitor/camera";

const photo = await Camera.getPhoto({ resultType: CameraResultType.Uri });
const result = await this.markup.open(photo.webPath!);
```

## Change the marks later

`result.state` is what was drawn, as plain JSON, without the picture. Keep it beside the original photo, and every arrow can still be moved:

```ts
await this.markup.open(original, { state });
```

## Options

The common ones: `tools`, `colors`, `cropRatio` (`"1:1"` for a profile picture), `output` (`{ type, quality, maxWidth, maxHeight }`), `language`, `strings`, `theme`, `licenseKey`. [All of them](https://snapapp.im/annotate/docs).

## Compared

Image editors for Angular, with prices as their makers showed them on December 27, 2026. We make the last one.

| Editor | Made for | Price |
| --- | --- | --- |
| Syncfusion Image Editor | Photo editing with filters and frames, in a suite of more than 1,600 components | $1,199 a year per developer for the suite. Free under $1 million in revenue with at most 5 developers and 10 employees |
| Pintura | Photo editing with filters and stickers | €749 a year per developer |
| marker.js 3 | Arrows, measurements and callouts, no crop. You write the Angular part | Free with a logo, or $499 once |
| ngx-image-cropper | Cropping and turning only | Free (MIT) |
| ngx-image-markup | Marking up, cropping and covering photos and screenshots. No filters or stickers | Free with a mark, or $199 once per app |

[Ten JavaScript editors compared, with their sizes](https://snapapp.im/blog/javascript-image-annotation-libraries)

## License

The component is MIT. The editor in it is [SnapApp Annotate](https://snapapp.im/annotate), which is free in any product, commercial ones too, as long as its small SnapApp mark stays in the editor. The finished pictures never have a mark. A license removes it, paid once:

| License | For | Price |
| --- | --- | --- |
| One product | One website or app | $199 once |
| All your products | Every website and app your company makes, client work included | $499 once |
| Tools for developers | A component, template or kit that other developers build with | $1,490 once |

```ts
this.markup.open(file, { licenseKey: "SA1…" });
```

[Get a license ($199 once, instant offline key & Stripe invoice)](https://snapapp.im/annotate/angular#license). Questions: hello@snapapp.im
