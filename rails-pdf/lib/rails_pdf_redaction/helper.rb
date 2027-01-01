require "json"

module RailsPdfRedaction
  module Helper
    # Returns HTML attributes for any file input (standard Rails, Simple Form, Active Admin)
    # so choosing a PDF opens the local permanent redaction editor before upload.
    #
    #   f.input :statement, as: :file, input_html: pdf_redaction_attributes(auto_detect_pii: true, dpi: 150)
    def pdf_redaction_attributes(auto_detect_pii: true, dpi: 150, pii_kinds: nil, pdfjs_src: nil, worker_src: nil, redaction: {})
      settings = pdf_redaction_settings(
        auto_detect_pii: auto_detect_pii,
        dpi: dpi,
        pii_kinds: pii_kinds,
        pdfjs_src: pdfjs_src,
        worker_src: worker_src,
        redaction: redaction,
      )
      {
        accept: "application/pdf,.pdf",
        data: { pdf_redaction: JSON.generate(settings) },
      }
    end

    def pdf_redaction_settings(auto_detect_pii: true, dpi: 150, pii_kinds: nil, pdfjs_src: nil, worker_src: nil, redaction: {})
      opts = {
        licenseKey: RailsPdfRedaction.license_key,
        autoDetectPii: auto_detect_pii,
        dpi: dpi,
        piiKinds: pii_kinds,
        workerSrc: worker_src || RailsPdfRedaction.worker_src,
      }.merge(RailsPdfRedaction.options || {}).merge(redaction || {}).compact

      {
        editorSrc: asset_path("rails_pdf_redaction/editor.js"),
        pdfjsSrc: pdfjs_src || RailsPdfRedaction.pdfjs_src,
        options: opts,
      }.compact
    end

    def pdf_redaction_script
      javascript_include_tag("rails_pdf_redaction/field", defer: true)
    end
  end

  module FormBuilder
    # Drop-in replacement for form.file_field on PDF uploads.
    #
    #   <%= form.pdf_redaction_field :statement %>
    #   <%= form.pdf_redaction_field :statement, auto_detect_pii: true, dpi: 200, direct_upload: true %>
    def pdf_redaction_field(method, auto_detect_pii: true, dpi: 150, pii_kinds: nil, pdfjs_src: nil, worker_src: nil, redaction: {}, **options)
      attributes = @template.pdf_redaction_attributes(
        auto_detect_pii: auto_detect_pii,
        dpi: dpi,
        pii_kinds: pii_kinds,
        pdfjs_src: pdfjs_src,
        worker_src: worker_src,
        redaction: redaction,
      )
      merged_data = attributes[:data].merge(options[:data] || {})
      file_field(method, **attributes, **options, data: merged_data) + @template.pdf_redaction_script
    end
  end
end
