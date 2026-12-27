require_relative "lib/rails_image_annotation/version"

Gem::Specification.new do |spec|
  spec.name = "rails_image_annotation"
  spec.version = RailsImageAnnotation::VERSION
  spec.authors = ["SnapApp"]
  spec.email = ["hello@snapapp.im"]
  spec.summary = "Image annotation for Rails forms and Active Storage: arrows, boxes, text, numbered steps, crop and redaction on uploaded images."
  spec.description = "A form field for Rails whose pictures can be marked up. People draw arrows, boxes, text and numbered steps on an uploaded photo or screenshot, crop it, and cover what is private. Active Storage stores the finished picture. Works with form_with, Simple Form, Active Admin, direct uploads, Turbo, Propshaft and Sprockets, without Node or a build step."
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
