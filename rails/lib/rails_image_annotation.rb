require "rails"
require "rails_image_annotation/version"
require "rails_image_annotation/helper"
require "rails_image_annotation/engine"

# Uploaded images that people can mark up in your Rails forms.
module RailsImageAnnotation
  class << self
    # Removes the SnapApp mark from the editor: https://snapapp.im/annotate/rails#license
    # The key names your license and is seen by the browser, like the key of a map. It holds no secret.
    attr_writer :license_key

    # Options of the editor for every field: { color: "#0075de", redactStyle: "solid" }
    attr_accessor :options

    def license_key = @license_key || ENV["SNAPAPP_ANNOTATE_KEY"]
  end
  self.options = {}
end
