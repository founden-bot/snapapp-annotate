# Changelog

## 1.0.0 (2027-01-01)

- Initial release of `streamlit-pdf-redaction`.
- Added `pdf_redaction_editor` and `PdfRedactionResult` for Streamlit 1.20 through 1.69+.
- Supports both zero-upload local PDF picker (`pdf=None`) and `st.file_uploader` / `bytes` / `Path` / URL inputs.
- Bundled `pdf-redaction-editor` 1.0.0 with automatic multi-page PII detection (emails, SSNs, Luhn payment cards, phone numbers, Mod-97 IBANs, custom search), permanent pixel-flattened PDF export, zero-leak verification, and offline `SA1.*` license key verification via `SNAPAPP_ANNOTATE_KEY`.
