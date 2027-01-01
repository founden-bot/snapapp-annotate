# Changelog

## 1.0.1 (2027-01-01)

- Updated RubyGems metadata URIs (`source_code_uri`, `documentation_uri`, `bug_tracker_uri`, `changelog_uri`) to point directly to `https://github.com/founden-bot/snapapp-annotate/tree/main/rails-pdf`.

## 1.0.0 (2027-01-01)

- Initial release of `rails_pdf_redaction`.
- Added `form.pdf_redaction_field`, `pdf_redaction_attributes`, and `pdf_redaction_script` helpers for Rails 7+ and 8+ (Propshaft, Sprockets, Turbo, Active Storage, Simple Form).
- Bundled `pdf-redaction-editor` 1.0.0 with automatic multi-page PII detection, permanent pixel-flattened PDF export, zero metadata/text survival verification, and offline `SA1.*` license key support via `ENV["SNAPAPP_ANNOTATE_KEY"]`.
