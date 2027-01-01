require "minitest/autorun"
require "json"
$LOAD_PATH.unshift(File.expand_path("../lib", __dir__))
require "rails_pdf_redaction"

class DummyTemplate
  include RailsPdfRedaction::Helper

  def asset_path(path)
    "/assets/#{path}"
  end

  def javascript_include_tag(path, **opts)
    "<script src=\"/assets/#{path}.js\" defer=\"#{opts[:defer]}\"></script>"
  end
end

class DummyFormBuilder
  include RailsPdfRedaction::FormBuilder

  attr_reader :template

  def initialize(template)
    @template = template
  end

  def file_field(method, **opts)
    data_attr = opts[:data].map { |k, v| "data-#{k.to_s.tr('_', '-')}='#{v}'" }.join(" ")
    "<input type=\"file\" name=\"intake[#{method}]\" accept=\"#{opts[:accept]}\" #{data_attr} />"
  end
end

class RailsPdfRedactionTest < Minitest::Test
  def setup
    RailsPdfRedaction.license_key = nil
    RailsPdfRedaction.pdfjs_src = nil
    RailsPdfRedaction.worker_src = nil
    RailsPdfRedaction.options = {}
    @prev_env = ENV["SNAPAPP_ANNOTATE_KEY"]
    ENV.delete("SNAPAPP_ANNOTATE_KEY")
  end

  def teardown
    ENV["SNAPAPP_ANNOTATE_KEY"] = @prev_env if @prev_env
  end

  def test_version
    assert_equal "1.0.0", RailsPdfRedaction::VERSION
  end

  def test_env_license_key_fallback
    ENV["SNAPAPP_ANNOTATE_KEY"] = "SA1.testpayload.testsig"
    assert_equal "SA1.testpayload.testsig", RailsPdfRedaction.license_key

    tpl = DummyTemplate.new
    attrs = tpl.pdf_redaction_attributes(auto_detect_pii: true, dpi: 200)
    assert_equal "application/pdf,.pdf", attrs[:accept]
    parsed = JSON.parse(attrs[:data][:pdf_redaction])
    assert_equal "/assets/rails_pdf_redaction/editor.js", parsed["editorSrc"]
    assert_equal "SA1.testpayload.testsig", parsed["options"]["licenseKey"]
    assert_equal 200, parsed["options"]["dpi"]
    assert_equal true, parsed["options"]["autoDetectPii"]
  end

  def test_form_builder_renders_input_and_script
    RailsPdfRedaction.pdfjs_src = "/pdf.min.mjs"
    RailsPdfRedaction.worker_src = "/pdf.worker.min.mjs"
    tpl = DummyTemplate.new
    builder = DummyFormBuilder.new(tpl)
    html = builder.pdf_redaction_field(:statement)

    assert_includes html, 'name="intake[statement]"'
    assert_includes html, 'accept="application/pdf,.pdf"'
    assert_includes html, '"/pdf.min.mjs"'
    assert_includes html, '"/pdf.worker.min.mjs"'
    assert_includes html, 'src="/assets/rails_pdf_redaction/field.js"'
  end
end
