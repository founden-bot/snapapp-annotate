module RailsImageAnnotation
  class Engine < ::Rails::Engine
    # Propshaft and Sprockets find app/assets/javascripts by themselves. Sprockets must also be told what to compile.
    initializer "rails_image_annotation.assets" do |app|
      app.config.assets.precompile += %w[rails_image_annotation/field.js rails_image_annotation/editor.js] if app.config.respond_to?(:assets) && app.config.assets.respond_to?(:precompile)
    end

    initializer "rails_image_annotation.helper" do
      ActiveSupport.on_load(:action_view) do
        include RailsImageAnnotation::Helper
        ActionView::Helpers::FormBuilder.include RailsImageAnnotation::FormBuilder
      end
    end
  end
end
