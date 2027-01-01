module RailsPdfRedaction
  class Engine < ::Rails::Engine
    initializer "rails_pdf_redaction.assets" do |app|
      if app.config.respond_to?(:assets) && app.config.assets.respond_to?(:precompile)
        app.config.assets.precompile += %w[
          rails_pdf_redaction/field.js
          rails_pdf_redaction/editor.js
        ]
      end
    end

    initializer "rails_pdf_redaction.helper" do
      ActiveSupport.on_load(:action_view) do
        include RailsPdfRedaction::Helper
        ActionView::Helpers::FormBuilder.include RailsPdfRedaction::FormBuilder
      end
    end
  end
end
