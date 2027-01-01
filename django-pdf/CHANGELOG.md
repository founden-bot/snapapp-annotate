# Changelog

## 1.0.0 (2027-01-01)

- Initial release of `django-pdf-redaction`.
- Added `PdfRedactionWidget` (for Django Forms/ModelForms) and `AdminPdfRedactionWidget` (for Django Admin).
- Bundled `pdf-redaction-editor` 1.1.0 zero-build `field.js` static asset with automatic multi-page PII detection, permanent pixel-flattened PDF export, zero-leak verification, and offline `SA1.*` license key support via `settings.PDF_REDACTION`, `settings.IMAGE_ANNOTATION`, or `SNAPAPP_ANNOTATE_KEY`.
