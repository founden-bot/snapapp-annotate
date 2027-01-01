# rails_pdf_redaction

Permanently redact PII and sensitive text in PDFs inside Rails forms before Active Storage upload. Zero Node or JavaScript bundler required.

- **Never sends unredacted PDFs to Rails:** Choosing a PDF opens the local redaction editor in the user's browser, flattens pages into clean image-only PDFs with zero surviving text streams or `/Author` metadata, and replaces `input.files` before submit.
- **Auto-find PII across every page:** One click locates emails, US SSNs, Luhn-validated payment cards, phone numbers, ISO 13616 Mod-97 IBANs, or custom search text.
- **Built-in leak verification:** Every export verifies `0` surviving text streams, `0` font objects, `0` metadata fields, and `0` forbidden strings before placing the file on the form input.
- **Works with your existing Rails stack:** Active Storage, Direct Uploads, Turbo Drive, Turbo Frames, Simple Form, Active Admin, Propshaft, and Sprockets.

Live demo and documentation: [https://snapapp.im/annotate/rails-pdf](https://snapapp.im/annotate/rails-pdf)

## Install

```bash
bundle add rails_pdf_redaction
```

## Quick start

Replace `form.file_field` with `form.pdf_redaction_field`:

```erb
<%= form_with model: @intake do |form| %>
  <%= form.pdf_redaction_field :statement, auto_detect_pii: true, dpi: 150 %>
  <%= form.submit "Submit clean PDF" %>
<% end %>
```

Your existing Active Storage attachment (`has_one_attached :statement`) receives the verified clean, flattened PDF. If the user clicks Cancel, the original unredacted file is never attached to the form.

## Simple Form or Active Admin

```erb
<%= f.input :statement, as: :file, input_html: pdf_redaction_attributes(auto_detect_pii: true, dpi: 150) %>
<%= pdf_redaction_script %>
```

## Self-hosted PDF.js (Strict CSP / Air-gapped)

By default, `pdfjs-dist` ESM is loaded on demand from jsDelivr when a user selects a PDF. For strict Content-Security-Policy apps, copy `pdf.min.mjs` and `pdf.worker.min.mjs` into `public/` and configure once in `config/initializers/rails_pdf_redaction.rb`:

```ruby
RailsPdfRedaction.pdfjs_src  = "/pdf.min.mjs"
RailsPdfRedaction.worker_src = "/pdf.worker.min.mjs"
```

## Remove the SnapApp corner badge

Free to use in private and commercial Rails apps with a small **SnapApp** badge inside the editor. Exported PDFs are never watermarked.

To remove the badge, set your one-time SnapApp Annotate license key (`$199` one product, `$499` all your products, `$1,490` tools for developers; paid once, verified offline):

```bash
SNAPAPP_ANNOTATE_KEY=SA1....
```

Or in `config/initializers/rails_pdf_redaction.rb`:

```ruby
RailsPdfRedaction.license_key = ENV["SNAPAPP_ANNOTATE_KEY"]
```

Licenses and docs: [https://snapapp.im/annotate/rails-pdf#license](https://snapapp.im/annotate/rails-pdf#license)
