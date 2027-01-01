# dropzone-pdf-redaction

Permanent client-side PDF redaction and automatic PII detection plugin for **Dropzone** (v5/v6) and **`react-dropzone`**.

Let users auto-find and permanently black out emails, US SSNs, Luhn payment card numbers, phone numbers, IBANs, and custom text inside PDFs before Dropzone uploads them. Every exported PDF is flattened to clean pixels with zero surviving `/Font` objects, `BT`/`ET` text streams, `/Annots`, or `/Info` metadata, and verified for **0 leaks** locally in the browser.

Live demo and documentation: [https://snapapp.im/annotate/dropzone-pdf](https://snapapp.im/annotate/dropzone-pdf)

## Install

```bash
npm install dropzone-pdf-redaction pdfjs-dist
```

## Quick start: `react-dropzone`

```tsx
import { useDropzone } from "react-dropzone";
import { useDropzonePdfRedaction } from "dropzone-pdf-redaction/react";

export function IntakeDropzone() {
  const { items, onDrop, redact, remove } = useDropzonePdfRedaction({
    openOnDrop: true,
    removeOnCancel: true,
    editor: {
      workerSrc: "/pdf.worker.min.mjs",
      autoDetectPii: true,
      dpi: 150,
    },
  });

  const { getRootProps, getInputProps } = useDropzone({
    accept: { "application/pdf": [".pdf"] },
    onDrop,
  });

  return (
    <div>
      <div {...getRootProps()}>
        <input {...getInputProps()} />
        <p>Drop PDFs here to auto-redact PII before upload</p>
      </div>
      {items.map((item) => (
        <div key={item.id}>
          {item.file.name} {item.verification?.clean ? "(verified 0 leaks)" : ""}
          <button onClick={() => redact(item.id)}>Edit again</button>
          <button onClick={() => remove(item.id)}>Remove</button>
        </div>
      ))}
    </div>
  );
}
```

## Quick start: Dropzone 5 & 6

```ts
import Dropzone from "dropzone";
import { attachPdfRedaction } from "dropzone-pdf-redaction";

const dz = new Dropzone("#upload-form", { url: "/upload" });
attachPdfRedaction(dz, {
  openOnAdd: true,
  removeOnCancel: true,
  editor: {
    workerSrc: "/pdf.worker.min.mjs",
    autoDetectPii: true,
    dpi: 150,
  },
});
```

Or use `createPdfTransformFile(...)` directly in Dropzone's `transformFile` option.

## License

This Dropzone plugin wrapper is MIT-licensed. It wraps `pdf-redaction-editor`, which is free for commercial apps with a small SnapApp badge in the editor footer (exported PDFs are never watermarked). Pass a one-time offline `SA1.*` license key (`$199` one product, `$499` all your products, `$1,490` tools for developers) in `editor: { licenseKey }` to remove the badge.

Licenses and docs: [https://snapapp.im/annotate/dropzone-pdf#license](https://snapapp.im/annotate/dropzone-pdf#license)
