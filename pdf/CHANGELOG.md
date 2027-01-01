# Changelog

## 1.0.0 (2027-01-01)

- Initial release of `pdf-redaction-editor`.
- Interactive multi-page browser PDF redaction and annotation editor (`redactPdf`, `createPdfRedactor`, React bindings, Web Component, and global bundle).
- Automatic client-side PII detection (emails, US SSNs, Luhn-validated payment cards, phone numbers, ISO 13616 Mod-97 IBANs) and multi-page text/regex search.
- Permanent pixel-flattened PDF 1.4 writer with JPEG metadata stripping and zero surviving text streams, fonts, annotations, `/Info` metadata, or XMP packets.
- Built-in binary leak verification (`verifyRedactedPdf`) and offline ECDSA P-256 license key verification (`SA1.*`).
