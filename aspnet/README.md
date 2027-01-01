# Image Editor Tag Helper for ASP.NET Core MVC and Razor Pages

Review screenshots in a form before they reach the server. Choose a picture or drop or paste one on the button. Draw arrows, crop, number the steps, or cover private information. **Done** prepares a flattened PNG in the browser. Only submitting the form sends the PNG as an `IFormFile`. Cancel keeps any previously accepted picture.

[Try the field](https://snapapp.im/annotate/aspnet-core?utm_source=nuget&utm_medium=readme#editor-demo) · [License options](https://snapapp.im/annotate/aspnet-core?utm_source=nuget&utm_medium=readme#license)

## Install

Use ASP.NET Core 10 or later. This package targets MVC views and Razor Pages. For a Blazor component, see [the Blazor input](https://snapapp.im/annotate/blazor?utm_source=nuget&utm_medium=readme).

```sh
dotnet add package SnapApp.AspNetCore.ImageEditor
```

In `Pages/_ViewImports.cshtml` for Razor Pages or `Views/_ViewImports.cshtml` for MVC, add this alongside the standard MVC helpers.

```cshtml
@addTagHelper *, SnapApp.AspNetCore.ImageEditor
```

In a Razor Page with a `[BindProperty] public IFormFile? Screenshot { get; set; }` property, or an MVC view whose model has the same property, use a multipart form.

```cshtml
<form method="post" enctype="multipart/form-data">
    <snapapp-image asp-for="Screenshot" />
    <span asp-validation-for="Screenshot"></span>
    <button type="submit">Send report</button>
</form>
```

Use the field in place of the ordinary file picker for that property. Each field takes one picture. Nested names such as `Ticket.Screenshot` work too. The request keeps the field name. The file is called `screenshot.png`, even when the source was a JPEG. Only the rendered image is attached. Source filenames, drawing state and original metadata are left out.

## Running the form

Keep static assets enabled with `app.MapStaticAssets()` or `app.UseStaticFiles()`. The browser module comes from your app under `_content/SnapApp.AspNetCore.ImageEditor/`. The field starts disabled until the module loads. It requires a modern browser with JavaScript. No CDN, npm, image service or Blazor runtime is required in the consuming app.

The picker, paste and drop all open a local review. Focus the button to paste. **Done** updates the file input and fires a bubbling change event. **Remove** clears it. With an ordinary form, nothing is uploaded until submit. If your application uploads on change, that handler receives the reviewed file right away. Keep server-side validation and upload limits. Treat every upload as untrusted. A user can submit an image without covering anything.

Use `choose-text`, `remove-text`, `preview-text` and `button-class` to fit the form. The editor follows the document language.

## Commercial use

The field is MIT licensed. The bundled editor is free with its SnapApp mark, including for commercial use. For an unbranded editor, pass the client license from your [purchase](https://snapapp.im/annotate/aspnet-core?utm_source=nuget&utm_medium=readme#license).

```cshtml
@inject Microsoft.Extensions.Configuration.IConfiguration Config
<snapapp-image asp-for="Screenshot" license-key="@Config["SnapApp:LicenseKey"]" />
```

The client license is visible to the browser. Never put a server secret here. See [LICENSE.md](https://github.com/founden-bot/snapapp-annotate/blob/main/aspnet/LICENSE.md).

[Runnable Razor Pages and MVC examples](https://github.com/founden-bot/snapapp-annotate/tree/main/aspnet/test)
