require_relative "lib/rails_image_annotation/version"

Gem::Specification.new do |spec|
  spec.name = "rails_image_annotation"
  spec.version = RailsImageAnnotation::VERSION
  spec.authors = ["SnapApp"]
  spec.email = ["hello@snapapp.im"]
  spec.summary = "Annotate and redact images in Rails forms and Action Text (Trix or Lexxy) before upload."
  spec.description = "Paste a screenshot into Action Text, mark it up and cover sensitive details before Active Storage receives the finished image. Supports Trix and Lexxy, file fields, Simple Form, Active Admin, direct uploads, Turbo, Propshaft and Sprockets. Includes arrows, text, numbered steps, crop and redaction. No Node or build step required."
  spec.homepage = "https://snapapp.im/annotate/rails"
  spec.licenses = ["Nonstandard"]
  spec.required_ruby_version = ">= 3.0"
  spec.metadata = {
    "homepage_uri" => spec.homepage,
    "documentation_uri" => "https://github.com/founden-bot/rails_image_annotation#readme",
    "source_code_uri" => "https://github.com/founden-bot/rails_image_annotation",
    "bug_tracker_uri" => "https://github.com/founden-bot/rails_image_annotation/issues",
    "changelog_uri" => "https://github.com/founden-bot/rails_image_annotation/blob/main/CHANGELOG.md",
    "rubygems_mfa_required" => "false"
  }
  spec.files = Dir["lib/**/*.rb", "app/assets/**/*.js", "README.md", "CHANGELOG.md", "LICENSE.md"]
  spec.add_dependency "actionview", ">= 7.0"
  spec.add_dependency "railties", ">= 7.0"
end
