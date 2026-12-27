using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;

namespace SnapApp.Blazor;

/// <summary>Opens the editor over the whole page. Register it with <c>builder.Services.AddImageEditor()</c>.</summary>
public sealed class ImageEditorService(IJSRuntime js) : IAsyncDisposable
{
    internal const string Script = "./_content/Blazor.ImageEditor/image-editor.js";
    private Task<IJSObjectReference>? _module;

    /// <summary>
    /// Opens a picture and answers with the finished one once the user presses Done, or null when they cancel.
    /// With <paramref name="onSave"/>, such as an upload, the editor waits for it; when it throws, the editor stays open with
    /// everything still there, tells the user, and Done can be pressed again.
    /// </summary>
    /// <exception cref="ImageEditorException">The picture could not be opened. The user is told so in the editor, and this is thrown once they close it.</exception>
    public Task<EditedImage?> OpenAsync(ImageSource image, ImageEditorOptions? options = null, Func<EditedImage, Task>? onSave = null)
    {
        ArgumentNullException.ThrowIfNull(image);
        return Run("open", options, onSave, image);
    }

    /// <summary>Lets the user choose a picture, or take one on a phone, and opens it. Call it from a click.</summary>
    /// <inheritdoc cref="OpenAsync" path="/exception"/>
    public Task<EditedImage?> PickAsync(ImageEditorOptions? options = null, Func<EditedImage, Task>? onSave = null) => Run("pick", options, onSave, null);

    /// <summary>Lets the user choose a window or browser tab and opens a picture of it: the button of a bug report. Call it from a click. A phone asks for a picture instead.</summary>
    /// <inheritdoc cref="OpenAsync" path="/exception"/>
    public Task<EditedImage?> CaptureScreenAsync(ImageEditorOptions? options = null, Func<EditedImage, Task>? onSave = null) => Run("capture", options, onSave, null);

    private async Task<EditedImage?> Run(string how, ImageEditorOptions? options, Func<EditedImage, Task>? onSave, ImageSource? image)
    {
        options ??= new();
        EditedImage? result = null;
        var module = await (_module ??= js.InvokeAsync<IJSObjectReference>("import", Script).AsTask());
        using var calls = DotNetObjectReference.Create(new EditorCalls(options.MaxResultBytes, async made => { if (onSave is not null) await onSave(made); result = made; }));
        try
        {
            // Without a time limit: a person may draw for longer than the minute Blazor Server gives a call.
            var done = await module.InvokeAsync<bool>(how, Timeout.InfiniteTimeSpan, calls, options.ToJson(), options.State, image?.Url, image?.Bytes);
            return done ? result : null;
        }
        catch (JSException error) { throw new ImageEditorException(error.Message.Split('\n')[0], error); }
    }

    /// <inheritdoc/>
    public async ValueTask DisposeAsync()
    {
        if (_module is not { IsCompletedSuccessfully: true }) return;
        try { await (await _module).DisposeAsync(); } catch (JSDisconnectedException) { /* the page is gone, and the editor with it */ }
    }
}

/// <summary>Adds the editor to your app.</summary>
public static class ImageEditorServices
{
    /// <summary>Lets a component inject <see cref="ImageEditorService"/>. The <see cref="ImageEditor"/> component needs no registration.</summary>
    public static IServiceCollection AddImageEditor(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);
        return services.AddScoped<ImageEditorService>();
    }
}
