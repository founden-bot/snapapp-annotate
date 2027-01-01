# Blazor.ImageEditor

Let people paste, drop or choose a screenshot in a Blazor support form and cover private details **before upload**. Even on Blazor Server, the original stays in the browser. People can also crop, rotate, draw arrows, add text and number steps.

![The editor open on a screenshot: an arrow, numbered steps and a covered card number](https://raw.githubusercontent.com/founden-bot/snapapp-annotate/main/docs/editor.png)

- **Blazor Server, WebAssembly and Blazor Web Apps**, on .NET 8, 9 and 10. A WebAssembly app can be trimmed.
- **Large pictures work on Blazor Server.** They come as a stream, so you do not have to raise SignalR's 32 KB message limit.
- **Redaction.** A solid cover replaces the pixels underneath in the exported picture.
- **No script tag or stylesheet to add.** The package serves the editor from your app.
- Mouse, pen and touch. 24 languages, light and dark.

[Try the editor in your browser](https://snapapp.im/annotate/blazor?utm_source=nuget&utm_medium=package#editor-demo) · [License](https://snapapp.im/annotate/blazor?utm_source=nuget&utm_medium=package#license)

## Install

```sh
dotnet add package Blazor.ImageEditor
```

Use an interactive page (Interactive Server, WebAssembly or Auto). The screenshot input and inline editor need no service registration.

## Attach a screenshot to a ticket

Add this to a Razor component. The Redact tool opens first. Drag over the details you want to cover, then press Done.

```razor
@using SnapApp.Blazor

<ImageEditorInput Saved="Attach" Options="_options">
    Choose or drop a screenshot, or focus here and paste
</ImageEditorInput>
@if (_attachment is not null)
{
    <img src="@_attachment.ToDataUrl()" alt="Screenshot for this ticket" />
}

@code {
    private EditedImage? _attachment;
    private readonly ImageEditorOptions _options = new()
    {
        Tool = ImageTool.Redact,
        RedactStyle = RedactStyle.Solid
    };

    private void Attach(EditedImage image) => _attachment = image;
}
```

- **Choose, drop or paste one image.** Tab to the button before pasting. Pasting in a text box still works as usual.
- **Done** calls `Saved` with the rendered file and drawing state. Blazor Server receives those two streams only then. WebAssembly runs C# in the browser. Keep `image.Bytes` and `image.ContentType` for the ticket. Validate the file and enforce limits on your server as you would for any upload.
- **Cancel** sends no image. A previous attachment stays in place. Optional callbacks are `Cancelled` and `Failed` (an error message). Without a failure handler the message appears beside the button.
- **Disable** with `Disabled="true"`. Disabling the input, resetting the form or removing the input closes a pending edit. The button never submits the form.
- **Existing InputFile code** that calls `ImageSource.FromFileAsync(e.File)` reads the original into .NET. On Blazor Server that transfers the original before editing. Replace that input with `ImageEditorInput` for local review.

## Open an existing picture with the service

```csharp
// Program.cs in each project using the service
using SnapApp.Blazor;
builder.Services.AddImageEditor();
```

```razor
@using SnapApp.Blazor
@inject ImageEditorService Editor

<button type="button" @onclick="Edit">Edit photo</button>

@code {
    private EditedImage? _photo;
    private async Task Edit()
    {
        var result = await Editor.OpenAsync("/photos/roof-12.jpg");
        if (result is not null) _photo = result;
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

Give it a height and the editor fills it.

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
// Pass this to ImageEditorInput or ImageEditor with Options="_options".
private readonly ImageEditorOptions _options = new() { LicenseKey = "SA1…" };
```

[Get a license](https://snapapp.im/annotate/blazor?utm_source=nuget&utm_medium=package#license): $199 once, the key arrives at once and works offline, and Stripe sends the invoice.
