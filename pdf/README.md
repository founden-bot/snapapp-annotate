# pdf-redaction-editor

Permanent, leak-proof client-side PDF redaction and annotation editor for web apps.

- **Zero uploads:** PDFs stay in the user's browser. Nothing is sent to a server.
- **True permanent redaction:** Unlike `pdf-lib` overlays that leave underlying text copy-pasteable, `pdf-redaction-editor` flattens pages into clean image-only PDFs with zero text streams, zero font objects, zero annotations, zero `/Info` metadata, and zero XMP packets.
- **Built-in leak verification:** Every export runs `verifyRedactedPdf()` against the output bytes and proves `0` surviving text streams, `0` metadata fields, and `0` forbidden strings.
- **Auto-find PII & search across all pages:** One click locates emails, US SSNs, Luhn-validated payment cards, phone numbers, ISO 13616 Mod-97 IBANs, or any custom search term or regex.
- **Interactive + headless + React + Web Component:** Full multi-page editor (`redactPdf`, `createPdfRedactor`), React hooks/components (`pdf-redaction-editor/react`), `<pdf-redaction-editor>` web component, and headless pipeline (`detectPdfPii`, `redactPdfPages`).

Live demo and documentation: [https://snapapp.im/annotate/pdf](https://snapapp.im/annotate/pdf)

## Install

```bash
npm install pdf-redaction-editor pdfjs-dist
```

Copy `pdf.worker.min.mjs` from `node_modules/pdfjs-dist/build/pdf.worker.min.mjs` into your static assets folder (for example `/pdf.worker.min.mjs`) and pass `workerSrc: "/pdf.worker.min.mjs"`.

## Quick start (Modal dialog)

```ts
import { redactPdf } from "pdf-redaction-editor";

const result = await redactPdf(file, {
  workerSrc: "/pdf.worker.min.mjs",
  autoDetectPii: true,
  dpi: 150,
});

if (result) {
  console.log(result.verification.clean); // true (0 text streams, 0 metadata, 0 leaked strings)
  // Upload result.file instead of the original PDF
}
```

## React / Next.js

```tsx
"use client";
import { PdfRedactionEditor } from "pdf-redaction-editor/react";

export function DocumentReview({ file }: { file: File }) {
  return (
    <PdfRedactionEditor
      source={file}
      workerSrc="/pdf.worker.min.mjs"
      autoDetectPii
      onSave={(result) => {
        // result.file is a verified leak-proof PDF
        console.log(result.pageCount, result.redactionCount, result.verification);
      }}
      style={{ height: 680 }}
    />
  );
}
```

## Headless automatic PII redaction

```ts
import { detectPdfPii, redactPdfPages } from "pdf-redaction-editor";

const matches = await detectPdfPii(file, {
  workerSrc: "/pdf.worker.min.mjs",
  kinds: ["email", "ssn", "card", "phone", "iban"],
});

const result = await redactPdfPages(
  file,
  matches.map((m) => ({
    id: m.id,
    kind: "redact",
    page: m.page,
    style: "solid-black",
    rect: m.rect,
    matchedText: m.text,
  })),
  { workerSrc: "/pdf.worker.min.mjs", dpi: 200 },
);
```

## Plain HTML form (zero build step)

Drop one `<script>` tag on any HTML, PHP, Laravel, HTMX, or FastAPI form and add `data-pdf-redaction` to your file input:

```html
<form method="post" enctype="multipart/form-data">
  <input type="file" name="statement" accept="application/pdf" data-pdf-redaction />
  <button type="submit">Upload clean PDF</button>
</form>
<script src="https://cdn.jsdelivr.net/npm/pdf-redaction-editor@1/dist/field.min.js" defer></script>
```

Choosing a PDF opens the local redaction editor and replaces `input.files` with the verified, flattened clean PDF before submit. Pressing Cancel never attaches the unredacted file.

## Verify any PDF for redaction leaks

```ts
import { verifyRedactedPdf } from "pdf-redaction-editor";

const report = await verifyRedactedPdf(pdfBytes, ["4532 0151 1283 0366", "412-55-8192"]);
// { clean: true, pageCount: 2, textStreamsFound: 0, fontObjectsFound: 0, annotationsFound: 0, metadataFieldsFound: [], ... }
```

## License

Free to use in private and commercial web apps with a small **SnapApp** badge in the editor corner. Exported PDFs are never watermarked.

To remove the badge from the editor, pass a one-time SnapApp Annotate license key (`$199` one product, `$499` all your products, `$1,490` tools for developers; paid once, verified offline, every later version included):

```ts
await redactPdf(file, {
  workerSrc: "/pdf.worker.min.mjs",
  licenseKey: process.env.NEXT_PUBLIC_SNAPAPP_ANNOTATE_KEY,
});
```

Licenses and documentation: [https://snapapp.im/annotate/pdf#license](https://snapapp.im/annotate/pdf#license)
