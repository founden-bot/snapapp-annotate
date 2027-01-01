module RailsImageAnnotation
  module Helper
    # The attributes that make a file input one whose pictures can be marked up, for inputs that another gem writes:
    #
    #   f.input :photo, as: :file, input_html: image_annotation_attributes(f.object.photo)
    #
    # stored          the picture the record has now (an Active Storage attachment, or an address)
    # tools           which tools to offer, in this order: select, arrow, line, box, ellipse, pen, highlight, text, step,
    #                 redact, spotlight, crop. All of them when left out
    # open_on_add     opens each picture as it is chosen, before it is uploaded. One that is canceled is not added
    # screen_capture  a button that takes a picture of a browser tab, a window or the screen
    # annotation      every other option of the editor: color, colors, size, redactStyle, cropRatio, cropRatios, output, theme, strings
    def image_annotation_attributes(stored = nil, tools: nil, open_on_add: false, screen_capture: false, annotation: {})
      settings = image_annotation_settings(tools, annotation)
      { accept: "image/*", data: { image_annotation: settings.merge(stored: image_annotation_address(stored), openOnAdd: open_on_add, screenCapture: screen_capture) } }
    end

    # Editor settings shared by file fields and rich text attachments.
    def image_annotation_settings(tools, annotation)
      options = { language: I18n.locale.to_s, licenseKey: RailsImageAnnotation.license_key, tools: tools, **RailsImageAnnotation.options, **annotation }.compact
      { src: asset_path("rails_image_annotation/editor.js"), options: options }
    end

    # Both form helpers include this script automatically.
    def image_annotation_script = javascript_include_tag("rails_image_annotation/field", defer: true)

    private

    # Only a picture that is saved and stands alone: the files of has_many_attached are replaced all at once.
    def image_annotation_address(stored)
      return stored if stored.is_a?(String)
      return unless stored.respond_to?(:attached?) && stored.respond_to?(:blob) && stored.attached? && stored.blob.persisted? && stored.blob.image?

      # From the site itself, and not from the bucket behind it, which would have to allow the browser to read it.
      main_app.rails_storage_proxy_path(stored)
    end
  end

  module FormBuilder
    # Keep the composer and its toolbar inert until the file-accept handlers are in place.
    def annotated_rich_text_area(method, tools: nil, annotation: {}, **options, &block)
      settings = @template.image_annotation_settings(tools, annotation)
      data = (options[:data] || {}).merge(annotate_attachments: settings)
      field = rich_text_area(method, **options, data: data, &block)
      @template.content_tag(:div, field, inert: true, data: { annotation_pending: true }) + @template.image_annotation_script
    end

    # form.image_annotation_field :photo
    # form.image_annotation_field :photo, open_on_add: true, tools: %w[arrow text redact], direct_upload: true
    def image_annotation_field(method, tools: nil, open_on_add: false, screen_capture: false, annotation: {}, **options)
      stored = object.public_send(method) if object.respond_to?(method)
      attributes = @template.image_annotation_attributes(stored, tools: tools, open_on_add: open_on_add, screen_capture: screen_capture, annotation: annotation)
      file_field(method, **attributes, **options, data: attributes[:data].merge(options[:data] || {})) + @template.image_annotation_script
    end
  end
end
