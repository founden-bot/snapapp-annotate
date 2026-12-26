# uppy-image-editor

An image editor plugin for [Uppy](https://uppy.io) (v4, v5, and v6) powered by [SnapApp Annotate](https://snapapp.im/annotate).

Uppy's built-in `@uppy/image-editor` crops and rotates. `uppy-image-editor` adds arrows, boxes, ellipses, freehand drawing, highlights, text, numbered steps, crop, rotate, flip, and real redaction that paints over sensitive details before the file is uploaded.

Live demo: [snapapp.im/annotate/uppy](https://snapapp.im/annotate/uppy)

## Install

```bash
npm install uppy-image-editor
```

`@uppy/core` is a peer dependency (`>=4.0.0 <7.0.0`). `snapapp-annotate` is installed alongside this package.

## Quick start with Uppy Dashboard

```js
import Uppy from "@uppy/core";
import Dashboard from "@uppy/dashboard";
import UppyImageEditor from "uppy-image-editor";

import "@uppy/core/css/style.min.css";
import "@uppy/dashboard/css/style.min.css";

const uppy = new Uppy()
  .use(Dashboard, { inline: true, target: "#uploader" })
  .use(UppyImageEditor, { target: Dashboard });
```

Uppy Dashboard automatically adds its pencil button to every image file. Clicking the pencil opens SnapApp Annotate. Clicking **Done** replaces the file in Uppy and updates its preview thumbnail before upload.

## React

Add the plugin to the Uppy instance and leave `target` out. It attaches itself to the `<Dashboard>` component when that appears.

```jsx
import { useState } from "react";
import Uppy from "@uppy/core";
import Dashboard from "@uppy/react/dashboard"; // Uppy 4: import { Dashboard } from "@uppy/react"
import UppyImageEditor from "uppy-image-editor";

export function Uploader() {
  const [uppy] = useState(() => new Uppy().use(UppyImageEditor));
  return <Dashboard uppy={uppy} />;
}
```

A whole app to run or open in the browser: [examples/uppy-react](https://github.com/founden-bot/snapapp-annotate/tree/main/examples/uppy-react).

## Open automatically on file add (avatar / profile photo)

```js
const uppy = new Uppy({ restrictions: { maxNumberOfFiles: 1, allowedFileTypes: ["image/*"] } })
  .use(Dashboard, { inline: true, target: "#avatar-uploader" })
  .use(UppyImageEditor, {
    target: Dashboard,
    openOnAdd: true,
    editor: {
      tools: ["crop"],
      cropRatio: "1:1",
      output: { maxWidth: 512 },
    },
  });
```

When `openOnAdd` is `true`, each newly added image opens in the editor one after another. Canceling removes the file (`removeOnCancel: true` by default).

## Programmatic editing (without Dashboard)

```js
const editor = uppy.getPlugin("UppyImageEditor");
await editor.edit(file.id);
```

## Options

| Option | Default | Description |
| --- | --- | --- |
| `target` | auto-detected Dashboard | Dashboard plugin class, instance, or plugin id. |
| `editor` | `{}` | Any `snapapp-annotate` option (`tools`, `cropRatio`, `cropRatios`, `language`, `colors`, `licenseKey`, `output`). |
| `openOnAdd` | `false` | Open each newly added image in the editor automatically. |
| `removeOnCancel` | `true` | Remove a file added via `openOnAdd` if the user cancels. |
| `filter` | local images except SVG/GIF | Decide which files can be edited. |
| `onError` | none | Called if an image cannot be opened. |

## Privacy and redaction

Everything runs locally in the browser with zero network requests. When a user re-opens an edited image, the plugin remembers the original so crops and annotations stay adjustable. As soon as a **Redact** shape is drawn, the original is discarded so covered pixels are never kept in memory or uploaded.

## License

This plugin is MIT licensed. It opens `snapapp-annotate`, which is free in commercial and non-commercial apps with a small SnapApp mark in the editor corner (exported images never carry a watermark). A one-time license key removes the mark: [snapapp.im/annotate#license](https://snapapp.im/annotate#license).
