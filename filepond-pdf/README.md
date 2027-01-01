# filepond-pdf-redaction

Permanent client-side PDF redaction and automatic PII detection plugin for FilePond 4 (works with vanilla JS, React `react-filepond`, Vue, Svelte, Laravel, and Rails).

Let users auto-find and permanently black out emails, US SSNs, Luhn payment card numbers, phone numbers, IBANs, and custom text inside PDFs before FilePond uploads them. Every exported PDF is flattened to clean pixels with zero surviving `/Font` objects, `BT`/`ET` text streams, `/Annots`, or `/Info` metadata, and verified for **0 leaks** locally in the browser.

Live demo and documentation: [https://snapapp.im/annotate/filepond-pdf](https://snapapp.im/annotate/filepond-pdf)

## Install

```bash
npm install filepond-pdf-redaction pdfjs-dist
```

## Quick start (mandatory redaction before upload)

```ts
import * as FilePond from "filepond";
import FilePondPluginPdfRedaction from "filepond-pdf-redaction";

FilePond.registerPlugin(FilePondPluginPdfRedaction);

const pond = FilePond.create(document.querySelector('input[type="file"]')!, {
  pdfRedactionOpenOnAdd: true,
  pdfRedactionOptions: {
    workerSrc: "/pdf.worker.min.mjs",
    autoDetectPii: true,
    dpi: 150,
  },
  pdfRedactionOnSaved: (result) => {
    console.log("Verified 0 leaks:", result.verification.clean);
  },
});
```

- Set `pdfRedactionOpenOnAdd: true` to force every dropped PDF through the local redaction editor before upload. Clicking Cancel rejects the item so unredacted PDFs are never uploaded.
- Leave `pdfRedactionOpenOnAdd: false` (default) to display a **Redact PDF** button right beside each PDF file row.

## License

This FilePond plugin wrapper is MIT-licensed. It wraps `pdf-redaction-editor`, which is free for commercial apps with a small SnapApp badge in the editor footer (exported PDFs are never watermarked). Pass a one-time offline `SA1.*` license key (`$199` one product, `$499` all your products, `$1,490` tools for developers) in `pdfRedactionOptions: { licenseKey }` to remove the badge.

Licenses and docs: [https://snapapp.im/annotate/filepond-pdf#license](https://snapapp.im/annotate/filepond-pdf#license)
