using Microsoft.AspNetCore.Components.Forms;

namespace SnapApp.Blazor;

/// <summary>The finished picture.</summary>
/// <param name="Bytes">The picture file: write it to disk, a database, or an upload.</param>
/// <param name="ContentType">"image/png", "image/jpeg" or "image/webp".</param>
/// <param name="Width">Its width in pixels.</param>
/// <param name="Height">Its height in pixels.</param>
/// <param name="State">What was drawn, as JSON, without the picture. Keep it beside the original and every arrow can still be moved later.</param>
public sealed record EditedImage(byte[] Bytes, string ContentType, int Width, int Height, string State)
{
    /// <summary>The picture as an address for an <c>img</c> tag.</summary>
    public string ToDataUrl() => $"data:{ContentType};base64,{Convert.ToBase64String(Bytes)}";
    /// <summary>The picture as a stream, for an upload.</summary>
    public Stream OpenRead() => new MemoryStream(Bytes, writable: false);
}

/// <summary>A picture to open: an address, or the bytes of a file.</summary>
public sealed class ImageSource
{
    internal string? Url { get; private init; }
    internal byte[]? Bytes { get; private init; }

    /// <summary>A web address on your own site or one that allows it (CORS), or a data URL.</summary>
    public static implicit operator ImageSource(string url) => new() { Url = url };
    /// <summary>The bytes of a picture file.</summary>
    public static implicit operator ImageSource(byte[] bytes) => new() { Bytes = bytes };

    /// <summary>Reads the original file into .NET. On Blazor Server, use <see cref="ImageEditorInput"/> to let the user edit before uploading.</summary>
    public static async Task<ImageSource> FromFileAsync(IBrowserFile file, long maxAllowedSize = 50 * 1024 * 1024, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(file);
        await using var from = file.OpenReadStream(maxAllowedSize, cancellationToken);
        using var to = new MemoryStream();
        await from.CopyToAsync(to, cancellationToken);
        return to.ToArray();
    }
}

/// <summary>The editor could not do what was asked, such as opening a file that is no picture.</summary>
public sealed class ImageEditorException(string message, Exception? inner = null) : Exception(message, inner);
