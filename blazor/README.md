# Blazor.ImageEditor

An image editor for **Blazor**. People draw arrows, boxes and text on a photo or screenshot, number the steps, crop, rotate and cover what is private, and your C# gets the finished picture as bytes.

![The editor open on a screenshot: an arrow, numbered steps and a covered card number](https://raw.githubusercontent.com/founden-bot/snapapp-annotate/main/docs/editor.png)

- **Blazor Server, WebAssembly and Blazor Web Apps**, on .NET 8, 9 and 10. A WebAssembly app can be trimmed.
- **Large pictures work on Blazor Server.** They come as a stream, so you do not have to raise SignalR's 32 KB message limit.
- **Covered is covered.** Blur, mosaic and solid covers are painted new and hold nothing of what was under them.
- **No script tag, no stylesheet.** 25 KB of script, loaded when the editor first opens, and nothing from other servers.
- Mouse, pen and touch. 24 languages, light and dark.

[Try the editor in your browser](https://snapapp.im/annotate) · [License](https://snapapp.im/annotate#license)

## Install

```sh
dotnet add package Blazor.ImageEditor
```

```csharp
// Program.cs. In a Blazor Web App with WebAssembly components, add it to the client project too.
using SnapApp.Blazor;

builder.Services.AddImageEditor();
```

The page has to be interactive (`@rendermode InteractiveServer`, `InteractiveWebAssembly` or `InteractiveAuto` in a Blazor Web App).

## Open it on a picture

```razor
@using SnapApp.Blazor
@using Microsoft.AspNetCore.Components.Forms
@inject ImageEditorService Editor

<InputFile accept="image/*" OnChange="Edit" />
@if (_photo is not null)
{
    <img src="@_photo" alt="Your photo" />
}

@code {
    private string? _photo;

    private async Task Edit(InputFileChangeEventArgs e)
    {
        var image = await ImageSource.FromFileAsync(e.File);
        var result = await Editor.OpenAsync(image); // null when the user cancels
        if (result is not null) _photo = result.ToDataUrl();
    }
}
```

`OpenAsync` takes a web address, a data URL or a `byte[]`. `PickAsync` lets the user choose a picture, or take one on a phone. `CaptureScreenAsync` lets them choose a window or browser tab and opens a picture of it, for a "report a problem" button. Call these two from a click.

## Save it

```csharp
var result = await Editor.OpenAsync(photo.Url, new() { Format = ImageFormat.Jpeg, Quality = 0.85, MaxWidth = 1600 },
    onSave: async image =>
    {
        await blobs.UploadAsync(photo.Name, image.OpenRead()); // or File.WriteAllBytesAsync(path, image.Bytes)
    });
```

The editor waits for `onSave`. When it throws, the editor stays open with everything still there and says so, and Done can be pressed again.

A picture that cannot be opened is told to the user too, and `OpenAsync` throws an `ImageEditorException` once they close the editor.

## Put the editor in your page

Give it a height; the editor fills it.

```razor
<ImageEditor Src="/photos/roof-12.jpg" Options="_options" Saved="Keep" Cancelled="Close" style="height: 600px" />

@code {
    private readonly ImageEditorOptions _options = new() { Tools = [ImageTool.Arrow, ImageTool.Box, ImageTool.Text, ImageTool.Redact] };

    private async Task Keep(EditedImage image) => await File.WriteAllBytesAsync("roof-12-marked.png", image.Bytes);
    private void Close() { /* … */ }
}
```

| Parameter | What it is |
| --- | --- |
| `Src`, `Data` | The picture to open: an address, or the bytes. A new one replaces it |
| `Options` | Every option below. A new object makes the editor anew and keeps what was drawn |
| `Saved` | The user pressed Done: an `EditedImage` with `Bytes`, `ContentType`, `Width`, `Height` and `State` |
| `Cancelled` | The user pressed Cancel |
| `Changed` | Something was drawn, moved or undone: the drawings as JSON |
| `Failed` | What went wrong, such as a picture that cannot be opened |

With `@ref` you have `UndoAsync()`, `RedoAsync()` and `SaveAsync()` for buttons of your own.

## Change the marks later

`EditedImage.State` is what was drawn, as JSON, without the picture. Keep it beside the original photo, and every arrow can still be moved:

```csharp
await Editor.OpenAsync(original, new() { State = saved.State });
```

The original and its `State` together show what was covered. Send others the finished `Bytes`.

## Options

`Tools`, `Tool`, `Colors`, `Color`, `Size`, `RedactStyle`, `CropRatio` (`"1:1"` for a profile picture), `CropRatios`, `Format`, `Quality`, `MaxWidth`, `MaxHeight`, `Language`, `Strings`, `Theme`, `CancelButton`, `DoneButton`, `LicenseKey`, `State`, `MaxResultBytes` (50 MB). Each is described in the editor of your IDE.

A picture from another site opens only when that site allows it (CORS). Fetch it in C# and pass the bytes when it does not.

## Compared

Image editors for Blazor, as their makers' pages showed them on December 27, 2026. We make the last one.

| Package | Made for | Price |
| --- | --- | --- |
| Syncfusion.Blazor.ImageEditor | Photo editing with filters, frames and annotations, in a suite of more than 1,600 components | $1,199 a year per developer for the suite. Free under $1 million in revenue with at most 5 developers and 10 employees |
| Cropper.Blazor | Cropping, turning and flipping | Free (MIT) |
| Blazor.ImageEditor | Marking up, cropping and covering photos and screenshots. No filters or frames | Free with a small mark in the editor, or $199 once per app |

## License

The component is MIT. The editor in it is [SnapApp Annotate](https://snapapp.im/annotate), which is free in any product, commercial ones too, as long as its small SnapApp mark stays in the editor. The finished pictures never have a mark. A license removes it, paid once:

| License | For | Price |
| --- | --- | --- |
| One product | One website or app | $199 once |
| All your products | Every website and app your company makes, client work included | $499 once |
| Tools for developers | A component, template or kit that other developers build with | $1,490 once |

```csharp
await Editor.OpenAsync(image, new() { LicenseKey = "SA1…" });
```

[Get a license](https://snapapp.im/annotate#license): $199 once, the key arrives at once and works offline, and Stripe sends the invoice. Questions: hello@snapapp.im
