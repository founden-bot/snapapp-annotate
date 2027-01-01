require "rails_pdf_redaction/version"
require "rails_pdf_redaction/helper"
if defined?(Rails::Engine)
  require "rails_pdf_redaction/engine"
end

# Permanent, leak-proof client-side PDF redaction for Rails forms before Active Storage upload.
module RailsPdfRedaction
  class << self
    # Optional SnapApp Annotate license key (`SA1.*`) to remove the editor's SnapApp corner badge.
    # Defaults to ENV["SNAPAPP_ANNOTATE_KEY"]. Verified offline in the browser.
    attr_writer :license_key

    # Optional self-hosted URL to pdf.mjs (pdfjs-dist). When nil, loads pdfjs-dist ESM from jsDelivr.
    attr_accessor :pdfjs_src

    # Optional self-hosted URL to pdf.worker.min.mjs. When nil, loads matching pdf.worker.min.mjs from jsDelivr.
    attr_accessor :worker_src

    # Default editor options applied to every pdf_redaction_field (e.g. { dpi: 150, autoDetectPii: true }).
    attr_accessor :options

    def license_key
      @license_key || ENV["SNAPAPP_ANNOTATE_KEY"]
    end
  end

  self.options = {}
end
