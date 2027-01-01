using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using Microsoft.AspNetCore.Mvc.Rendering;
using Microsoft.AspNetCore.Mvc.ViewFeatures;
using Microsoft.AspNetCore.Razor.TagHelpers;

namespace SnapApp.AspNetCore.ImageEditor;

/// <summary>A single reviewed PNG for a multipart MVC or Razor Pages form.</summary>
[HtmlTargetElement("snapapp-image", Attributes = "asp-for")]
public sealed class ImageEditorTagHelper(IUrlHelperFactory urls) : TagHelper
{
    /// <summary>The destination IFormFile property. Use a separate field for each image.</summary>
    [HtmlAttributeName("asp-for")]
    public ModelExpression For { get; set; } = null!;

    /// <summary>The current view, including the field prefix of an editor template.</summary>
    [ViewContext, HtmlAttributeNotBound]
    public ViewContext ViewContext { get; set; } = null!;

    /// <summary>Optional public client license. Omit to keep the SnapApp mark.</summary>
    public string? LicenseKey { get; set; }

    /// <summary>The file picker button text.</summary>
    public string ChooseText { get; set; } = "Choose, drop or paste a screenshot";

    /// <summary>The label of the button that clears a finished picture.</summary>
    public string RemoveText { get; set; } = "Remove";

    /// <summary>Alternative text on the finished image.</summary>
    public string PreviewText { get; set; } = "Reviewed screenshot";

    /// <summary>CSS classes for the two buttons, for example btn btn-outline-secondary.</summary>
    public string? ButtonClass { get; set; }

    /// <inheritdoc/>
    public override void Process(TagHelperContext context, TagHelperOutput output)
    {
        if (For.Metadata.ModelType != typeof(IFormFile))
            throw new InvalidOperationException("Use snapapp-image with a single IFormFile property.");
        var name = ViewContext.ViewData.TemplateInfo.GetFullHtmlFieldName(For.Name);
        var id = TagBuilder.CreateSanitizedId(name, "_");
        output.TagName = "snapapp-image-field";
        output.TagMode = TagMode.StartTagAndEndTag;
        if (!string.IsNullOrWhiteSpace(LicenseKey)) output.Attributes.SetAttribute("data-license-key", LicenseKey);
        TagBuilder Button(string action, string text)
        {
            var b = new TagBuilder("button");
            b.Attributes["type"] = "button";
            b.Attributes["data-" + action] = "";
            if (!string.IsNullOrWhiteSpace(ButtonClass)) b.AddCssClass(ButtonClass);
            b.InnerHtml.Append(text);
            return b;
        }
        var choose = Button("choose", ChooseText);
        choose.Attributes["id"] = id;
        choose.Attributes["disabled"] = "";
        var file = new TagBuilder("input") { TagRenderMode = TagRenderMode.SelfClosing };
        file.Attributes["type"] = "file";
        file.Attributes["name"] = name;
        file.Attributes["hidden"] = "";
        file.Attributes["disabled"] = "";
        var image = new TagBuilder("img") { TagRenderMode = TagRenderMode.SelfClosing };
        image.Attributes["alt"] = PreviewText;
        image.Attributes["width"] = "144";
        image.Attributes["hidden"] = "";
        var remove = Button("remove", RemoveText);
        remove.Attributes["hidden"] = "";
        var status = new TagBuilder("span");
        status.Attributes["role"] = "status";
        output.Content.SetHtmlContent(choose).AppendHtml(file).AppendHtml(image).AppendHtml(remove).AppendHtml(status);

        // Browsers evaluate a module URL once even if several fields render it.
        var module = new TagBuilder("script");
        module.Attributes["type"] = "module";
        module.Attributes["src"] = urls.GetUrlHelper(ViewContext).Content("~/_content/SnapApp.AspNetCore.ImageEditor/image-editor.js");
        output.PostElement.AppendHtml(module);
    }
}
