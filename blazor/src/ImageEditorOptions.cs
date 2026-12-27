using System.Text.Json;
using System.Text.Json.Serialization;

namespace SnapApp.Blazor;

/// <summary>A tool of the editor.</summary>
public enum ImageTool
{
    /// <summary>Move, resize and remove what was drawn.</summary>
    Select,
    /// <summary>An arrow.</summary>
    Arrow,
    /// <summary>A straight line.</summary>
    Line,
    /// <summary>A box.</summary>
    Box,
    /// <summary>A circle or an ellipse.</summary>
    Ellipse,
    /// <summary>Free drawing.</summary>
    Pen,
    /// <summary>A see-through marker.</summary>
    Highlight,
    /// <summary>Text.</summary>
    Text,
    /// <summary>A number that counts up by itself: 1, 2, 3.</summary>
    Step,
    /// <summary>Covers a part so that it cannot be read back.</summary>
    Redact,
    /// <summary>Darkens everything around a part.</summary>
    Spotlight,
    /// <summary>Crop.</summary>
    Crop,
}

/// <summary>How a covered part looks. All three hold nothing of what was under them.</summary>
public enum RedactStyle
{
    /// <summary>One solid color.</summary>
    Solid,
    /// <summary>A pattern of squares.</summary>
    Mosaic,
    /// <summary>A soft blur.</summary>
    Blur,
}

/// <summary>Light, dark, or what the user's device says.</summary>
public enum EditorTheme
{
    /// <summary>What the user's device says.</summary>
    Auto,
    /// <summary>Light.</summary>
    Light,
    /// <summary>Dark.</summary>
    Dark,
}

/// <summary>The kind of file the finished picture is written as.</summary>
public enum ImageFormat
{
    /// <summary>PNG, without loss.</summary>
    Png,
    /// <summary>JPEG. Set <see cref="ImageEditorOptions.Quality"/> for smaller files.</summary>
    Jpeg,
    /// <summary>WebP.</summary>
    WebP,
}

/// <summary>What the editor offers and how it writes the finished picture. Everything has a sensible default.</summary>
public sealed class ImageEditorOptions
{
    /// <summary>The tools to offer, in this order. All of them when left out.</summary>
    public IReadOnlyList<ImageTool>? Tools { get; set; }
    /// <summary>The tool that is ready when the editor opens.</summary>
    public ImageTool? Tool { get; set; }
    /// <summary>The colors to offer, as CSS colors.</summary>
    public IReadOnlyList<string>? Colors { get; set; }
    /// <summary>The color that is ready when the editor opens.</summary>
    public string? Color { get; set; }
    /// <summary>Line and letter size when the editor opens, 1 to 4.</summary>
    public int? Size { get; set; }
    /// <summary>How a covered part looks at first.</summary>
    public RedactStyle? RedactStyle { get; set; }
    /// <summary>Every finished picture gets this shape, such as "1:1" for a profile picture. The user moves and resizes the crop.</summary>
    public string? CropRatio { get; set; }
    /// <summary>The shapes offered while cropping, as "width:height".</summary>
    public IReadOnlyList<string>? CropRatios { get; set; }
    /// <summary>The kind of file. PNG when left out.</summary>
    public ImageFormat? Format { get; set; }
    /// <summary>0 to 1, for JPEG and WebP.</summary>
    public double? Quality { get; set; }
    /// <summary>Makes a wider picture smaller, in pixels.</summary>
    public int? MaxWidth { get; set; }
    /// <summary>Makes a taller picture smaller, in pixels.</summary>
    public int? MaxHeight { get; set; }
    /// <summary>The editor's language, such as "de" or "pt-BR". The page's own when left out. 24 are included.</summary>
    public string? Language { get; set; }
    /// <summary>Your own words for a label, by its name: "done", "cancel", "arrow". The names are at https://snapapp.im/annotate/docs.</summary>
    public IReadOnlyDictionary<string, string>? Strings { get; set; }
    /// <summary>Light, dark, or what the device says.</summary>
    public EditorTheme? Theme { get; set; }
    /// <summary>Shows a Cancel button. True when left out.</summary>
    public bool? CancelButton { get; set; }
    /// <summary>Shows a Done button. True when left out.</summary>
    public bool? DoneButton { get; set; }
    /// <summary>Takes the small SnapApp mark out of the editor: https://snapapp.im/annotate#license</summary>
    public string? LicenseKey { get; set; }
    /// <summary>Drawings to open with: <see cref="EditedImage.State"/> of an earlier result.</summary>
    public string? State { get; set; }
    /// <summary>The largest finished picture the app takes, in bytes. 50 MB when left out.</summary>
    public long MaxResultBytes { get; set; } = 50 * 1024 * 1024;

    internal string ToJson() => JsonSerializer.Serialize(new Wire(
        Tools?.Select(Word).ToArray(), Tool is { } t ? Word(t) : null, Colors?.ToArray(), Color, Size, RedactStyle is { } r ? Word(r) : null, CropRatio, CropRatios?.ToArray(),
        Language, Strings?.ToDictionary(x => x.Key, x => x.Value), Theme is { } h ? Word(h) : null, CancelButton, DoneButton, LicenseKey,
        new WireOutput(Format is { } f ? "image/" + Word(f) : null, Quality, MaxWidth, MaxHeight)), WireContext.Default.Wire);

    private static string Word<T>(T value) where T : struct, Enum => value.ToString().ToLowerInvariant();
}

// Written by generated code, so that nothing is lost when a WebAssembly app is trimmed.
internal sealed record WireOutput(string? Type, double? Quality, int? MaxWidth, int? MaxHeight);
internal sealed record Wire(string[]? Tools, string? Tool, string[]? Colors, string? Color, int? Size, string? RedactStyle, string? CropRatio, string[]? CropRatios,
    string? Language, Dictionary<string, string>? Strings, string? Theme, bool? CancelButton, bool? DoneButton, string? LicenseKey, WireOutput Output);

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase, DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull)]
[JsonSerializable(typeof(Wire))]
internal sealed partial class WireContext : JsonSerializerContext;
