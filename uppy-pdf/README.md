# uppy-pdf-redaction

Permanent client-side PDF redaction and automatic PII detection plugin for Uppy (`@uppy/core` 4, 5, and 6).

Let users auto-find and permanently black out emails, US SSNs, Luhn payment card numbers, phone numbers, IBANs, and custom text inside PDFs before Uppy uploads them to S3, Transloadit, Tus, or your backend. Every exported PDF is flattened to clean pixels with zero surviving `/Font` objects, `BT`/`ET` text streams, `/Annots`, or `/Info` metadata, and verified for **0 leaks** locally in the browser.

Live demo and documentation: [https://snapapp.im/annotate/uppy-pdf](https://snapapp.im/annotate/uppy-pdf)

## Install

```bash
npm install uppy-pdf-redaction pdfjs-dist
```

## Quick start (mandatory redaction before upload)

```ts
import Uppy from "@uppy/core";
import Dashboard from "@uppy/dashboard";
import UppyPdfRedaction from "uppy-pdf-redaction";

const uppy = new Uppy()
  .use(Dashboard, { inline: true, target: "#uploader" })
  .use(UppyPdfRedaction, {
    openOnAdd: true,
    removeOnCancel: true,
    editor: {
      workerSrc: "/pdf.worker.min.mjs",
      autoDetectPii: true,
      dpi: 150,
    },
  });

uppy.on("pdf-redaction:complete", (file, result) => {
  console.log("Verified 0 leaks:", result.verification.clean, file.name);
});
```

- When `openOnAdd: true` is set, every added PDF immediately opens the local redaction editor. If the user clicks Cancel, `removeOnCancel: true` removes the unredacted file so it can never be uploaded by accident.
- When `openOnAdd: false` (default), Uppy Dashboard displays its native Edit button on every PDF file card.

## License

This Uppy plugin wrapper is MIT-licensed. It wraps `pdf-redaction-editor`, which is free for commercial apps with a small SnapApp badge in the editor footer (exported PDFs are never watermarked). Pass a one-time offline `SA1.*` license key (`$199` one product, `$499` all your products, `$1,490` tools for developers) in `editor: { licenseKey }` to remove the badge.

Licenses and docs: [https://snapapp.im/annotate/uppy-pdf#license](https://snapapp.im/annotate/uppy-pdf#license)
