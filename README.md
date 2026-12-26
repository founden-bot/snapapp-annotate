# SnapApp Annotate

A screenshot and image editor for your own web app. Your users mark up a picture inside your product with arrows, boxes, text and numbered steps, crop and turn it, and cover what nobody should see. You get the finished file.

![The editor: a payment page with an arrow, two numbered steps, a covered card number and a short note](https://raw.githubusercontent.com/founden-bot/snapapp-annotate/main/docs/editor.png)

- **One package, no dependencies.** 24 KB gzipped, everything included.
- **Redaction that cannot be worked back.** A covered card number is not in the finished picture in any form. [How that works](#redaction)
- **Nothing leaves the browser.** The editor makes no network requests, and runs under the strictest Content-Security-Policy.
- **For everyone who uses your product.** Mouse, touch, pen and keyboard, light and dark, 24 languages including Arabic and Hebrew.
- **JavaScript, React, Vue, or a web component** for Svelte, Angular and plain HTML. TypeScript types included.

[Try it](https://snapapp.im/annotate) · [Documentation](https://snapapp.im/annotate/docs) · [License](https://snapapp.im/annotate#license)

Free in any product, commercial ones too, with a small SnapApp mark in the corner of the editor (never on the finished picture). A license removes the mark: from $199, paid once.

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

## Svelte, Angular, plain HTML

```html
<script type="module">
  import "snapapp-annotate/element";
</script>

<snapapp-annotate src="/photo.png" tools="arrow,text,redact" language="de" style="height: 600px"></snapapp-annotate>
```

It sends the events `save` (`event.detail` is the result), `cancel`, `change` and `error`. Attributes: `src`, `tools`, `language`, `theme`, `redact-style`, `crop-ratio`, `license-key`, `cancel-button`. In code: `element.load(file)`, and `element.editor` is the editor itself.

## Plugins for rich-text editors, uploaders and builders

- [tiptap-image-editor](https://snapapp.im/annotate/tiptap) opens this editor on images in a Tiptap 2 or 3 document: `npm install tiptap-image-editor`.
- [lexical-image-editor](https://snapapp.im/annotate/lexical) adds `<ImageEditorPlugin />` and `EditableImageNode` for Lexical and `@lexical/react`: `npm install lexical-image-editor`.
- [quill-image-editor](https://snapapp.im/annotate/quill) edits images inside Quill 2, Quill 1.3 and `react-quill`: `npm install quill-image-editor`.
- [tinymce-image-editor](https://snapapp.im/annotate/tinymce) replaces the removed `imagetools` plugin in TinyMCE 6, 7 and 8: `npm install tinymce-image-editor`.
- [ckeditor5-image-editor](https://snapapp.im/annotate/ckeditor5) adds self-hosted image editing to CKEditor 5 without CKBox: `npm install ckeditor5-image-editor`.
- [editorjs-image-editor](https://snapapp.im/annotate/editorjs) attaches as a Block Tune to `@editorjs/image` and `@editorjs/simple-image` in Editor.js: `npm install editorjs-image-editor`.
- [filepond-image-editor](https://snapapp.im/annotate/filepond) edits images in a FilePond 4 upload field before upload: `npm install filepond-image-editor`.
- [uppy-image-editor](https://snapapp.im/annotate/uppy) plugs into Uppy 4, 5 and 6 Dashboard's edit button (going beyond crop-and-rotate): `npm install uppy-image-editor`.
- [dropzone-image-editor](https://snapapp.im/annotate/dropzone) edits images before upload in Dropzone 5/6 and `react-dropzone`: `npm install dropzone-image-editor`.
- [grapesjs-image-editor](https://snapapp.im/annotate/grapesjs) replaces the archived `grapesjs-tui-image-editor` in GrapesJS: `npm install grapesjs-image-editor`.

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
| `shapeCrop("16:9")`, `shapeCrop(null)` | Crops to a shape, or lets go of it |
| `setTool(tool)`, `fit()`, `focus()` | |
| `changed` | Whether anything was drawn |
| `destroy()` | Takes the editor off the page |

## Redaction

> Empirical benchmark dataset archived on Zenodo ([DOI 10.5281/zenodo.25636364](https://zenodo.org/records/25636364)): [8 screenshot programs tested](https://snapapp.im/blog/screenshot-tools-blur-tested) · [Interactive browser read-back test](https://snapapp.im/tools/blur-test)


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

## Examples you can run

- [React: annotate and redact a picture before upload](examples/react-upload)
- [Uppy in React, with annotation and redaction](examples/uppy-react)
- [CKEditor 5 in React: crop, annotate and redact without CKBox](examples/ckeditor5-react)
- **Tiptap 3 in-place image annotation & redaction (`tiptap-image-editor`):** [Run live on StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/tiptap-react)
- **Self-hosted QA bug report widget with solid PII redaction & Jira/Linear/GitHub Markdown:** [Run live on StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/bug-report-qa)
- **CI/PR Screenshot & PDF Redaction Leak Check (GitHub Action v1.1.0):** [founden-bot/hide-secrets-in-screenshots](https://github.com/founden-bot/hide-secrets-in-screenshots)
- [Bug report button that files issues in Jira, Linear or GitHub](https://github.com/founden-bot/self-hosted-bug-report-widget) (a repository of its own)

## Using SnapApp on your own Mac or Engineering Team

- **PR & Bug-Report Screenshot Workflow (GitHub, Linear, Jira):** [snapapp.im/pr-bug-screenshots](https://snapapp.im/pr-bug-screenshots?utm_source=github&utm_medium=readme&utm_campaign=annotate-repo) (solid irreversible redaction, 1-2-3 steps, optional PR header bar, and paste-ready Markdown)
- **Local PDF & Screenshot Leak Inspector:** [snapapp.im/tools/redaction-leak-check](https://snapapp.im/tools/redaction-leak-check?utm_source=github&utm_medium=readme&utm_campaign=annotate-repo) · **8-Program Blur Test:** [snapapp.im/tools/blur-test](https://snapapp.im/tools/blur-test?utm_source=github&utm_medium=readme&utm_campaign=annotate-repo)
- **Mac App & Team Licensing (Stripe, Pay Once):** `brew tap founden-bot/tap && brew install --cask snapapp` · [Solo Pro Lifetime ($9.99 once w/ SNAPAPPYE26)](https://snapapp.im/pricing?utm_source=github&utm_medium=readme&utm_campaign=annotate-repo#buy) · [5-Seat Team ($149 once) & Unlimited Org ($299 once)](https://snapapp.im/teams?utm_source=github&utm_medium=readme&utm_campaign=annotate-repo)

## Runnable StackBlitz Examples (Zero Setup)

Each example under [`examples/`](examples/) includes a local Vite upload route so you can test annotation, redaction, and upload end to end right in the browser:

| Example | What it demonstrates | Open live |
| --- | --- | --- |
| [`examples/react-upload`](examples/react-upload) | React file upload with pre-upload arrows, steps, and irreversible redaction | [Open in StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/react-upload) |
| [`examples/uppy-react`](examples/uppy-react) | Uppy Dashboard + `uppy-image-editor@1.0.1` (`@uppy/react` mount fix) | [Open in StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/uppy-react) |
| [`examples/ckeditor5-react`](examples/ckeditor5-react) | CKEditor 5 self-hosted image editing without CKBox (`ckeditor5-image-editor@1.0.1`) | [Open in StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/ckeditor5-react) |

- Ready-made MIT Bug-Report Button + Jira / Linear / GitHub Issues server handlers: [founden-bot/self-hosted-bug-report-widget](https://github.com/founden-bot/self-hosted-bug-report-widget)
- Machine-readable pricing & buyer spec for AI coding/buying agents: [snapapp.im/agents.md](https://snapapp.im/agents.md) | [snapapp.im/llms.txt](https://snapapp.im/llms.txt)

## Open 2027 Benchmark Dataset (CC-BY-4.0)

Measured esbuild gzipped bundle sizes (9 JS image annotation libraries), 3-year self-hosted vs Marker.io/Usersnap/BugHerd bug-report widget costs, and Mac Team TCO are published under CC-BY-4.0 at Zenodo DOI [`10.5281/zenodo.25646011`](https://zenodo.org/records/25646011) and [GitHub Pages](https://founden-bot.github.io/mac-screenshot-benchmarks-2027/web-image-annotation-bug-widget-tco-2027.html).

## Live npm Extension, Zero-Install QA Demo & Mac Team Workflow

- **Tiptap 2 & 3 Image Editor (`tiptap-image-editor@1.0.0`, MIT on npm):** `npm install tiptap-image-editor` | [npm package](https://www.npmjs.com/package/tiptap-image-editor) | [live demo](https://snapapp.im/annotate/tiptap) | [StackBlitz React + Tiptap 3 sandbox](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/tiptap-react).
- **Zero-Install Bug-Report Demo (try in browser now):** [https://snapapp.im/s/demo-bug-report](https://snapapp.im/s/demo-bug-report) (unlocks 20% off Mac Team Lifetime Packs with code `TEAMSHARE20`: 5 Macs for $119.20 once instead of $149).
- **Native macOS Desktop App for Engineering, QA & Docs Teams (v0.3.46, 100% local):** `brew tap founden-bot/tap && brew install --cask snapapp` | [Team Lifetime Packs ($149 / $249 / $299 once)](https://snapapp.im/teams).
- **Instant Free SnapApp Workspace Account:** [https://snapapp.im/login?mode=signup&next=/app](https://snapapp.im/login?mode=signup&next=/app).
