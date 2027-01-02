# SnapApp Annotate

A screenshot and image editor for your own web app. Your users mark up a picture inside your product with arrows, boxes, text and numbered steps, crop and turn it, and cover what nobody should see. You get the finished file.

![The editor: a payment page with an arrow, two numbered steps, a covered card number and a short note](https://raw.githubusercontent.com/founden-bot/snapapp-annotate/main/docs/editor.png)

- **One package, no dependencies.** 24 KB gzipped, everything included.
- **Redaction that cannot be worked back.** A covered card number is not in the finished picture in any form. [How that works](#redaction)
- **Nothing leaves the browser.** The editor makes no network requests, and runs under the strictest Content-Security-Policy.
- **For everyone who uses your product.** Mouse, touch, pen and keyboard, light and dark, 24 languages including Arabic and Hebrew.
- **JavaScript, React, Vue, Angular, Blazor, ASP.NET Core MVC and Razor Pages, Laravel Filament, Django, Rails, or a web component** for Svelte and plain HTML. TypeScript types included.

[Try it](https://snapapp.im/annotate) · [Interactive Playground](https://snapapp.im/annotate#playground) · [Documentation](https://snapapp.im/annotate/docs) · [Commercial License ($199 once)](https://snapapp.im/annotate#license)

Free in any product, commercial ones too, with a small SnapApp mark in the corner of the editor (never on the finished picture). A one-time commercial license removes the mark across unlimited developers and users ($199 One product, $499 All your products, $1,490 Tools for developers / OEM) with an instant Stripe VAT/EIN invoice and a downloadable 1-page Security & Procurement Brief PDF on the license page.

## Permanent Client-Side PDF Redaction (`pdf-redaction-editor`)

Need permanent, zero-upload **PDF redaction** in your web app or directly in the browser (destroying `/FlateDecode` text streams, fonts, annotations, and `/Author` / XMP metadata instead of drawing leaky black boxes)?

- **JavaScript / TypeScript / React / Plain HTML (`v1.3.0`):** `npm install pdf-redaction-editor` ([docs & live demo](https://snapapp.im/annotate/pdf?utm_source=github&utm_medium=readme&utm_campaign=annotate_pdf))
- **Upload & Framework Wrappers (7 packages, 100% local):** `uppy-pdf-redaction`, `filepond-pdf-redaction`, `dropzone-pdf-redaction` (npm), `django-pdf-redaction`, `streamlit-pdf-redaction` (PyPI), and `rails_pdf_redaction` (RubyGems).
- **Auto-Detected PII (US, EU & Japan):** US SSN, EIN, ABA bank routing/account, HIPAA MRN, Medicare MBI, plus checksum-validated German Steuer-ID, French NIR, Spanish DNI/NIE, Italian Codice Fiscale, and Japanese My Number.
- **Standalone Offline Browser Redactor (for tax, legal, HR & HIPAA teams):** [snapapp.im/tools/redact-pdf](https://snapapp.im/tools/redact-pdf?utm_source=github&utm_medium=readme&utm_campaign=annotate_pdf) · [Compare vs Adobe Acrobat Pro ($239.88/yr)](https://snapapp.im/redact-pdf-offline?utm_source=github&utm_medium=readme&utm_campaign=annotate_pdf) · [Byte-level leak benchmark](https://github.com/founden-bot/snapapp/tree/main/benchmarks/offline-pdf-redaction-2027)

## Install

```sh
npm install snapapp-annotate
```

Or without a build step:

```html
<script src="https://cdn.jsdelivr.net/npm/snapapp-annotate@1"></script>
<script>
  // window.SnapAppAnnotate has everything below, and <snapapp-annotate> is defined
</script>
```

## Open a picture

`annotate` opens the editor over the page and answers when your user presses Done. It answers `null` when they cancel.

```js
import { annotate } from "snapapp-annotate";

const result = await annotate(file);

if (result) {
  const form = new FormData();
  form.append("screenshot", result.blob, "screenshot.png");
  await fetch("/api/upload", { method: "POST", body: form });
}
```

The picture can be a `File` or `Blob`, an address, a data URL, or an image, canvas or video element on your page. A picture from another site needs that site's permission to be read (CORS), as for any canvas. When a picture cannot be opened, the editor says so, and `annotate()` rejects once the user has closed it.

## A "Report a problem" button

`annotateScreen` asks the browser for a picture of the tab, a window or the screen, and opens it in the editor. Call it from a click. On a phone, where a page cannot take a picture of the screen, it asks for a photo or a screenshot instead.

```js
import { annotateScreen } from "snapapp-annotate";

button.addEventListener("click", async () => {
  const report = await annotateScreen({ tool: "arrow" });
  if (report) await sendReport(report.blob);
});
```

## Take a pasted or dropped picture

```js
import { annotate, imageFrom } from "snapapp-annotate";

textarea.addEventListener("paste", async (event) => {
  const picture = imageFrom(event);
  if (!picture) return;
  event.preventDefault();
  const result = await annotate(picture);
  if (result) attach(result.blob);
});
```

## Put the editor in your page

Give the element a height; the editor fills it.

```js
import { createAnnotator } from "snapapp-annotate";

const editor = createAnnotator(document.querySelector("#editor"), "/photos/roof-12.jpg", {
  tools: ["arrow", "box", "text", "redact"],
  cancelButton: false,
  onSave: ({ blob, state }) => save(blob, state),
});
```

## A profile picture

`cropRatio` holds every result to one shape. The picture opens cropped to it, and your user moves the crop or makes it smaller.

```js
const result = await annotate(file, {
  tools: ["crop"],
  cropRatio: "1:1",
  output: { type: "image/jpeg", quality: 0.9, maxWidth: 512 },
});
```

## React

```jsx
import { Annotator } from "snapapp-annotate/react";

export function Editor({ photo, onSaved }) {
  return (
    <Annotator
      image={photo}
      style={{ height: 600 }}
      onSave={({ blob, state }) => onSaved(blob, state)}
    />
  );
}
```

Every option below is a prop. The ref holds the editor (`ref.current.toBlob()`, `ref.current.undo()`). `annotate` and `annotateScreen` work in React too, from any click handler. The package can be imported on the server; the editor itself starts in the browser.

## Vue

```vue
<script setup>
import { ref } from "vue";
import { Annotator } from "snapapp-annotate/vue";

defineProps({ file: File });
const annotator = ref(null);

async function upload({ blob }) {
  await fetch("/api/screenshots", { method: "POST", body: blob });
}
</script>

<template>
  <Annotator ref="annotator" :image="file" :options="{ fileName: 'report' }" style="height: 640px" @save="upload" />
</template>
```

For Vue 3. `options` takes every option below; the events are `save`, `cancel`, `change` and `error`. The template ref holds the editor (`annotator.value.editor.toBlob()`).

## Angular

```sh
npm install ngx-image-markup
```

```ts
private readonly markup = inject(ImageMarkup);

async pick(file: File) {
  const result = await this.markup.open(file);
  if (result) await this.upload(result.blob);
}
```

[ngx-image-markup](https://www.npmjs.com/package/ngx-image-markup) is a package of its own, for Angular 17 and later, Ionic and Capacitor. It has this service and an `<image-markup>` component, and keeps the editor outside Angular's zone while somebody draws.

## Blazor (.NET 8, 9 and 10)

```sh
dotnet add package Blazor.ImageEditor
```

```razor
@using SnapApp.Blazor
<ImageEditorInput Saved="Attach" />

@code {
    private EditedImage? _attachment;
    private void Attach(EditedImage image) => _attachment = image;
}
```

[Blazor.ImageEditor](https://www.nuget.org/packages/Blazor.ImageEditor) lets someone paste, drop or choose a screenshot and cover private details before upload. Even on Blazor Server only the finished picture and drawing state go to C# on Done. Also includes the inline `<ImageEditor>` and `ImageEditorService`. [Try the screenshot input](https://snapapp.im/annotate/blazor?utm_source=github&utm_medium=readme#editor-demo) · [Blazor examples](blazor/README.md)

## ASP.NET Core MVC and Razor Pages (.NET 10+)

```sh
dotnet add package SnapApp.AspNetCore.ImageEditor
```

Add `@addTagHelper *, SnapApp.AspNetCore.ImageEditor` in `_ViewImports.cshtml`. For an `IFormFile? Screenshot` property, use this in your view.

```cshtml
<form method="post" enctype="multipart/form-data">
    <snapapp-image asp-for="Screenshot" />
    <button type="submit">Send report</button>
</form>
```

Done prepares a flattened PNG locally. Only the form submit sends it. Cancel leaves any previous attachment in place. [Try a screenshot](https://snapapp.im/annotate/aspnet-core?utm_source=github&utm_medium=readme#editor-demo) · [Runnable forms](aspnet/test) · [Installation](aspnet/README.md) · [Remove the editor mark](https://snapapp.im/annotate/aspnet-core?utm_source=github&utm_medium=readme#license)

## Laravel Filament (3, 4 and 5)

```sh
composer require snapapp/filament-image-annotation
```

```php
ImageAnnotation::make('screenshot')->disk('public')->directory('screenshots')
```

[snapapp/filament-image-annotation](https://packagist.org/packages/snapapp/filament-image-annotation) is Filament's own `FileUpload` with a pencil on every picture, for panels, action windows and Livewire forms. No npm and no build step. [Try it](https://snapapp.im/annotate/filament) · [Its README](filament/README.md)

## Django (4.2 to 6.1)

```sh
pip install django-image-annotation
```

```python
formfield_overrides = {models.ImageField: {"widget": AdminImageAnnotation}}
```

[django-image-annotation](https://pypi.org/project/django-image-annotation/) is Django's own file input with the editor on every picture, for your forms and the admin. No migration, no npm and no build step. [Try it](https://snapapp.im/annotate/django) · [Its README](django/README.md)

## Ruby on Rails (7.0 and newer)

```sh
bundle add rails_image_annotation
```

```erb
<%= form.annotated_rich_text_area :body %>
<%= form.image_annotation_field :screenshot %>
```

[rails_image_annotation](https://rubygems.org/gems/rails_image_annotation) adds local image editing to Action Text (Trix or Lexxy) and file fields. Use either helper on your existing form. No Node and no build step. [Try it](https://snapapp.im/annotate/rails) · [Its README](rails/README.md)

## Trix and Lexxy attachments

Add `data-annotate-attachments` to an existing editor and load the field script once. For example, in a page that already loads Trix and handles uploads:

```html
<script src="https://cdn.jsdelivr.net/npm/snapapp-annotate@1.5.0/dist/field.js" defer></script>
<trix-editor data-annotate-attachments></trix-editor>
```

For Lexxy, put the same attribute on `<lexxy-editor>`. Pasted, dropped and selected PNG, JPEG and WebP files open in the editor before the usual upload. Done inserts the rendered file. Cancel adds nothing. Other file types, existing images and remote URLs keep their normal behavior. Keep the editor inert until the field script has loaded if review is essential. The [Rails helper](https://snapapp.im/annotate/rails?utm_source=npm&utm_medium=readme&utm_campaign=action-text) handles this automatically.

## Any HTML form (Spring Boot, ASP.NET MVC, PHP, Go, htmx)

```html
<script src="https://cdn.jsdelivr.net/npm/snapapp-annotate@1.5.0/dist/field.js" defer></script>

<form method="post" enctype="multipart/form-data">
  <input type="file" name="photo" accept="image/*" data-image-annotation>
</form>
```

The input stays an ordinary file input: a button beside it opens the chosen picture in the editor, and the form sends the finished picture under the same name. Your server code does not change. Options go in the attribute as JSON:

```html
<input type="file" name="photo" accept="image/*" data-image-annotation='{
  "openOnAdd": true,
  "screenCapture": true,
  "stored": "/uploads/photo-12.png",
  "options": { "tools": ["arrow", "box", "text", "redact"] }
}'>
```

`openOnAdd` opens each picture as it is chosen, so nothing unmarked is ever uploaded. `screenCapture` adds a button that takes a picture of the screen. `stored` is the picture the record has now. Options for every field on the page, such as your license key, go on the script: `data-options='{"licenseKey":"SA1..."}'`. Fields that arrive later, with htmx or Turbo, are found by themselves. To host the files yourself, copy the package's `dist` folder.

## Svelte, plain HTML

```html
<script type="module">
  import "snapapp-annotate/element";
</script>

<snapapp-annotate src="/photo.png" tools="arrow,text,redact" language="de" style="height: 600px"></snapapp-annotate>
```

It sends the events `save` (`event.detail` is the result), `cancel`, `change` and `error`. Attributes: `src`, `tools`, `language`, `theme`, `redact-style`, `crop-ratio`, `license-key`, `cancel-button`. In code: `element.load(file)`, and `element.editor` is the editor itself.

## React Native, and plugins for rich-text editors, uploaders and builders

- [react-image-annotation-editor](https://snapapp.im/annotate/react) is this editor for React 17 to 19 and Next.js, as a hook, a dialog and a component that give a `File` back: `npm install react-image-annotation-editor`.
- [react-native-image-markup](https://snapapp.im/annotate/react-native) is this editor for React Native and Expo apps, on iOS, Android and web: `npx expo install react-native-image-markup react-native-webview react-native-safe-area-context`.
- [streamlit-image-editor](https://snapapp.im/annotate/streamlit) is this editor as a zero-CDN Python component for Streamlit 1.20 through 1.69+ (replaces broken `streamlit-drawable-canvas`, returns PNG bytes and normalized bounding boxes): `pip install streamlit-image-editor`.
- [tiptap-image-editor](https://snapapp.im/annotate/tiptap) opens this editor on images in a Tiptap 2 or 3 document: `npm install tiptap-image-editor`.
- [prosemirror-image-editor](https://snapapp.im/annotate/prosemirror) edits images inside any ProseMirror schema with collab-safe `tr.mapping` tracking and one-step history undo: `npm install prosemirror-image-editor`.
- [lexical-image-editor](https://snapapp.im/annotate/lexical) adds `<ImageEditorPlugin />` and `EditableImageNode` for Lexical and `@lexical/react`: `npm install lexical-image-editor`.
- [slate-image-editor](https://snapapp.im/annotate/slate) adds `<EditableImage />`, `useImageEditor()` and `withImageEditor()` for Slate and `slate-react`: `npm install slate-image-editor`.
- [blocknote-image-editor](https://snapapp.im/annotate/blocknote) adds `<BlockNoteImageEditor />` and automatic `editor.uploadFile` reuse for BlockNote: `npm install blocknote-image-editor`.
- [quill-image-editor](https://snapapp.im/annotate/quill) edits images inside Quill 2, Quill 1.3 and `react-quill`: `npm install quill-image-editor`.
- [tinymce-image-editor](https://snapapp.im/annotate/tinymce) replaces the removed `imagetools` plugin in TinyMCE 6, 7 and 8: `npm install tinymce-image-editor`.
- [toast-ui-react-editor-maintained](https://github.com/founden-bot/toast-ui-react-editor-maintained) is TOAST UI Editor for React 17 to 19 and Next.js. Give it `editImage={(picture) => annotate(picture)}` and this editor opens on every pasted picture.
- [ckeditor5-image-editor](https://snapapp.im/annotate/ckeditor5) adds self-hosted image editing to CKEditor 5 without CKBox: `npm install ckeditor5-image-editor`.
- [editorjs-image-editor](https://snapapp.im/annotate/editorjs) attaches as a Block Tune to `@editorjs/image` and `@editorjs/simple-image` in Editor.js: `npm install editorjs-image-editor`.
- [filepond-image-editor](https://snapapp.im/annotate/filepond) edits images in a FilePond 4 upload field before upload: `npm install filepond-image-editor`.
- [uppy-image-editor](https://snapapp.im/annotate/uppy) plugs into Uppy 4, 5 and 6 Dashboard's edit button (going beyond crop-and-rotate): `npm install uppy-image-editor`.
- [dropzone-image-editor](https://snapapp.im/annotate/dropzone) edits images before upload in Dropzone 5/6 and `react-dropzone`: `npm install dropzone-image-editor`.
- [grapesjs-image-editor](https://snapapp.im/annotate/grapesjs) replaces the archived `grapesjs-tui-image-editor` in GrapesJS: `npm install grapesjs-image-editor`.
- [discourse-image-editor](https://github.com/founden-bot/discourse-image-editor) puts this editor in the composer of a Discourse forum, as a theme component, in the Markdown and the rich text editor.

Already using TOAST UI Image Editor, on its own or through GrapesJS or Froala? [tui-image-editor-maintained](https://github.com/founden-bot/tui-image-editor-maintained) is that same editor kept working for React 18 and 19, Vue 3 and server rendering, on the same license keys.

## Options

| Option | What it does | Default |
| --- | --- | --- |
| `tools` | The tools to offer, in this order: `select`, `arrow`, `line`, `box`, `ellipse`, `pen`, `highlight`, `text`, `step`, `redact`, `spotlight`, `crop` | all of them |
| `tool` | The tool that is ready at the start | the first drawing tool |
| `colors`, `color` | The colors to offer, and the one that is ready | eight colors, red |
| `size` | Line and letter size at the start, 1 to 4 | `2` |
| `redactStyle` | `"solid"`, `"mosaic"` or `"blur"`. All three are equally safe | `"solid"` |
| `cropRatios` | The shapes offered while cropping. `[]` offers none | `["1:1", "4:3", "16:9"]` |
| `cropRatio` | The one shape every finished picture gets, such as `"1:1"` | any |
| `state` | Drawings to open with, from an earlier result | none |
| `language` | `"de"`, `"pt-BR"`, `"zh-Hant"` and so on | the page's `lang` |
| `strings` | Your own words for any label, such as `{ done: "Send" }` | |
| `theme` | `"light"`, `"dark"` or `"auto"` | `"auto"` |
| `cancelButton`, `doneButton` | Whether the editor shows them | `true` |
| `output` | `{ type, quality, maxWidth, maxHeight }` of the finished picture | PNG, full size |
| `licenseKey` | Removes the SnapApp mark | |
| `onSave`, `onCancel`, `onChange`, `onError` | Called with the result, nothing, the drawings, an `Error` | |

## Uploading

Return a promise from `onSave` and the editor waits for it, with Done switched off. When the upload fails, the editor stays open with everything in it, tells the user in their language, and Done can be pressed again. `annotate()` closes only after the picture is saved.

```js
await annotate(file, {
  onSave: async ({ blob }) => {
    const answer = await fetch("/upload", { method: "POST", body: blob });
    if (!answer.ok) throw new Error(`Upload failed: ${answer.status}`);
  },
});
```

## The result

`onSave` and `annotate` give `{ blob, width, height, state }`.

`blob` is a new picture file. The hidden details of the original (where a photo was taken, with which phone) are not in it.

`state` is what was drawn, as plain JSON, without the picture. Keep it beside the original to let someone change their marks later:

```js
await annotate(original, { state: saved });
```

Someone who may not see what was covered should get `blob`, never the original with `state`.

## The editor in code

`createAnnotator`, the React ref and `element.editor` give the same object:

| Method | What it does |
| --- | --- |
| `load(image, state?)` | Opens another picture |
| `result(options?)` | The finished picture and its drawings |
| `toBlob(options?)`, `toCanvas(options?)` | The finished picture |
| `getState()`, `setState(state)` | The drawings |
| `rotate()`, `flip()` | Turns the picture a quarter, or mirrors it, with what is drawn on it |
| `undo()`, `redo()`, `remove()`, `clear()` | `clear()` also takes away the crop and the turn |
| `shapeCrop("16:9")`, `shapeCrop(null)` | Crops to a shape; `null` frees the crop from the shape and keeps it |
| `setTool(tool)`, `fit()`, `focus()` | |
| `changed` | Whether anything was drawn |
| `destroy()` | Takes the editor off the page |

## Redaction

An ordinary blur or mosaic is worked out from the pixels under it, so a program can try each digit, cover it the same way and see which one matches. [We measured it](https://snapapp.im/blog/read-back-a-pixelated-card-number): in PNG pictures it read the whole card number from an ordinary mosaic in 89 of 90 tries, from an ordinary blur in 60 of 60, and from the covers of this editor in 0 of 60. The test is `research/read-back.mjs` in the source.

Here a covered area is painted new. The editor reads two colors from it, the background and the text, rounds both, and fills the area with random squares between the two. The random numbers come from the browser's cryptographic source and are kept nowhere. Every pixel of the area is replaced, up to its edge.

This is tested with every release: with the random numbers held still, two different card numbers covered the same way give the same pixels.

What stays visible is that something is covered there, how large it is, and its two colors.

## Your look

Set these on the element, or on any element around it:

```css
.my-editor {
  --annotate-accent: #7c3aed;
  --annotate-background: #f4f4f5;
  --annotate-panel: #ffffff;
  --annotate-text: #18181b;
  --annotate-radius: 6px;
  --annotate-font: Inter, sans-serif;
}
```

## Keyboard

Every tool has a letter: `V` select, `A` arrow, `L` line, `R` box, `O` ellipse, `P` pen, `H` highlight, `T` text, `N` step number, `B` redact, `S` spotlight, `C` crop. Rotate and Flip appear once Crop is chosen.

Without a mouse: `Enter` puts the shape in the middle of the picture, the arrow keys move it, `Alt` with the arrow keys changes its size, `[` and `]` go to the previous and next drawing, `Delete` removes it. `Shift` keeps lines straight and boxes square. `Ctrl` or `⌘` with `Z` is undo, with `D` duplicate, with `Enter` done.

## Security policy

The editor needs no inline styles, no inline scripts, no `eval`, and works with Trusted Types. Pictures are read as `blob:` addresses, so a policy with `img-src` needs `blob:` in it.

## Browsers

Chrome and Edge 100, Safari 15.4, Firefox 100, and later, on computers, phones and tablets. Each release is tested in the engines of all three.

## License

Free in any product, commercial ones too, as long as the SnapApp mark in the editor stays as it is. A license key removes it:

| License | Covers | Price |
| --- | --- | --- |
| One product | One website or app | $199 once |
| All your products | Every website and app your company makes, client work included | $499 once |
| Tools for developers | Inside something other developers build with | $1,490 once |

Every later version is included, and you get your money back within 30 days if you ask. [Get a license](https://snapapp.im/annotate#license)

```js
annotate(picture, { licenseKey: "SA1…" });
```

The key is checked in the browser, against a public key inside the package. Nothing is sent anywhere, so it is fine that the key is visible in your JavaScript.

The full text is in LICENSE.md. Questions: hello@snapapp.im

## Partner, Framework Author & Creator Program (30% Commission)

Maintaining a React, Vue, Svelte, Laravel Filament, Rails, Django, Blazor, or design-system starter kit, agency boilerplate, or developer newsletter?

- **Self-serve 30% Partner Commission:** Earn **30%** on every referred website license (60-day cookie, instant email-verified link, $25 min payout): **$59.70** per One Product license ($199), **$149.70** per Studio license ($499), and **$447** per Tools for Developers license ($1,490), plus 30% on SnapApp Pro & Mac Team packs. Generate your trackable `/r/<code>` link at [snapapp.im/creators](https://snapapp.im/creators?utm_source=github&utm_medium=readme&utm_campaign=snapapp-annotate-partner).
- **Agency & SaaS Bundles:** Need a dedicated perk code for your community, accelerator, or UI kit customers? Contact `hello@snapapp.im`.


## Native macOS App & Workflow Integrations (SnapApp v0.3.54)

Looking for the same irreversible solid redaction natively on macOS 14+ (5.9 MB Apple-notarized Swift, zero cloud uploads)? [Download SnapApp v0.3.54 for Mac](https://snapapp.im/download) (`brew tap founden-bot/tap && brew install --cask snapapp`): uses on-device Apple Vision OCR to auto-detect Stripe, AWS, GitHub, Slack, and Google API keys, JWTs, emails, and SSNs for 1-click solid blackout.

- **Interactive Visual Proof (Exposed vs. Blur vs. Solid Redact):** https://founden-bot.github.io/mac-screenshot-benchmarks-2027/macos-workflow-redaction-demo-2027.html
- **Double-Click Launcher Integrations (Keyboard Maestro, Alfred 5, PopClip, BetterTouchTool, Raycast):** https://github.com/founden-bot/snapapp/tree/main/integrations/macos-workflows
- **Pro Lifetime ($12.99 once through Jan 15, 2027 with `SNAPAPP2027`):** https://snapapp.im/pro | **Team Packs ($51.35 / 5 Macs):** https://snapapp.im/teams
