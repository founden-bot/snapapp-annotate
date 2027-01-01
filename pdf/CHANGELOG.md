# Changelog

## 1.1.0 (2027-01-01)

- Added zero-build HTML form field integration (`pdf-redaction-editor/field` and standalone `<script>` bundle `dist/field.min.js`) for `<input type="file" data-pdf-redaction>` across plain HTML, HTMX, Turbo, Django, Laravel Blade, PHP, and FastAPI forms.
- Supports script-level `data-options`, per-input JSON config, automatic cancel protection (unredacted PDFs are never attached), and `pdf-redaction:saved` / `pdf-redaction:cancelled` events.

## 1.0.0 (2027-01-01)

- Initial release of `pdf-redaction-editor`.
- Interactive multi-page browser PDF redaction and annotation editor (`redactPdf`, `createPdfRedactor`, React bindings, Web Component, and global bundle).
- Automatic client-side PII detection (emails, US SSNs, Luhn-validated payment cards, phone numbers, ISO 13616 Mod-97 IBANs) and multi-page text/regex search.
- Permanent pixel-flattened PDF 1.4 writer with JPEG metadata stripping and zero surviving text streams, fonts, annotations, `/Info` metadata, or XMP packets.
- Built-in binary leak verification (`verifyRedactedPdf`) and offline ECDSA P-256 license key verification (`SA1.*`).
