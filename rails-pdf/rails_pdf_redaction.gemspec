require_relative "lib/rails_pdf_redaction/version"

Gem::Specification.new do |spec|
  spec.name = "rails_pdf_redaction"
  spec.version = RailsPdfRedaction::VERSION
  spec.authors = ["SnapApp"]
  spec.email = ["hello@snapapp.im"]
  spec.summary = "Permanently redact PII and sensitive text in PDFs inside Rails forms before Active Storage upload."
  spec.description = "Drop form.pdf_redaction_field into any Rails form to let users auto-find and permanently black out emails, SSNs, Luhn payment cards, phone numbers, IBANs, and custom text locally in the browser before upload. Flattens pages into clean PDFs with zero surviving text streams or /Author metadata and verifies 0 leaks. Works with Active Storage, Direct Uploads, Turbo, Propshaft, and Sprockets with no Node build step."
  spec.homepage = "https://snapapp.im/annotate/rails-pdf"
  spec.licenses = ["Nonstandard"]
  spec.required_ruby_version = ">= 3.0"
  spec.metadata = {
    "homepage_uri" => spec.homepage,
    "documentation_uri" => "https://github.com/founden-bot/snapapp-annotate/tree/main/rails-pdf#readme",
    "source_code_uri" => "https://github.com/founden-bot/snapapp-annotate/tree/main/rails-pdf",
    "bug_tracker_uri" => "https://github.com/founden-bot/snapapp-annotate/issues",
    "changelog_uri" => "https://github.com/founden-bot/snapapp-annotate/blob/main/rails-pdf/CHANGELOG.md",
    "rubygems_mfa_required" => "false"
  }
  spec.files = Dir["lib/**/*.rb", "app/assets/**/*.js", "README.md", "CHANGELOG.md", "LICENSE.md"]
  spec.add_dependency "actionview", ">= 7.0"
  spec.add_dependency "railties", ">= 7.0"
end
