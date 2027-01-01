using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.JSInterop;

namespace SnapApp.Blazor;

/// <summary>
/// A button for choosing, dropping or pasting a picture to edit before upload. Even on Blazor Server,
/// the original file stays in the browser. Use an interactive render mode.
/// <code>&lt;ImageEditorInput Saved="Attach"&gt;Add screenshot&lt;/ImageEditorInput&gt;</code>
/// </summary>
public sealed class ImageEditorInput : ComponentBase, IAsyncDisposable
{
    [Inject] private IJSRuntime Js { get; set; } = default!;

    /// <summary>The button label. Include a hint to focus the button before pasting.</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }
    /// <summary>Editor settings for the next image. Each starts with no drawings and always has Cancel and Done.</summary>
    [Parameter] public ImageEditorOptions? Options { get; set; }
    /// <summary>Disable choosing, pasting and dropping.</summary>
    [Parameter] public bool Disabled { get; set; }
    /// <summary>The user pressed Done. A failed handler keeps the editor open for another attempt.</summary>
    [Parameter, EditorRequired] public EventCallback<EditedImage> Saved { get; set; }
    /// <summary>The editor was cancelled without sending image bytes.</summary>
    [Parameter] public EventCallback Cancelled { get; set; }
    /// <summary>An image could not be opened. Without a handler a message appears beside the button.</summary>
    [Parameter] public EventCallback<string> Failed { get; set; }
    /// <summary>Additional attributes, such as class and id, go on the button.</summary>
    [Parameter(CaptureUnmatchedValues = true)] public IReadOnlyDictionary<string, object>? Attributes { get; set; }

    private ElementReference _button;
    private IJSObjectReference? _module, _input;
    private DotNetObjectReference<EditorCalls>? _calls;
    private string? _error;
    private bool _gone;

    /// <inheritdoc/>
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        builder.OpenElement(0, "button");
        builder.AddMultipleAttributes(1, Attributes);
        builder.AddAttribute(2, "type", "button");
        builder.AddAttribute(3, "disabled", Disabled || _input is null);
        // Deliver settings in the same render as the button, without a second server round trip.
        builder.AddAttribute(4, "data-editor-options", (Options ?? new()).ToJson());
        builder.AddElementReferenceCapture(5, element => _button = element);
        if (ChildContent is null) builder.AddContent(6, "Choose or drop an image, or focus here and paste");
        else builder.AddContent(7, ChildContent);
        builder.CloseElement();
        if (_error is not null)
        {
            builder.OpenElement(8, "span");
            builder.AddAttribute(9, "role", "alert");
            builder.AddContent(10, _error);
            builder.CloseElement();
        }
    }

    private Task Notify(Func<Task> callback, string? error = null) => InvokeAsync(async () =>
    {
        if (_gone || Disabled) return;
        _error = error;
        StateHasChanged();
        await callback();
    });

    /// <inheritdoc/>
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_gone) return;
        if (firstRender)
        {
            _module = await Js.InvokeAsync<IJSObjectReference>("import", ImageEditorService.Script);
            if (_gone) { await Release(); return; }
            var options = Options ?? new();
            _calls = DotNetObjectReference.Create(new EditorCalls(options.MaxResultBytes,
                made => Notify(() => Saved.InvokeAsync(made)),
                () => Notify(() => Cancelled.InvokeAsync()),
                fail: message => Notify(() => Failed.InvokeAsync(message), Failed.HasDelegate ? null : message)));
            _input = await _module.InvokeAsync<IJSObjectReference>("input", _button, _calls);
            if (_gone) { await Release(); return; }
            StateHasChanged();
        }
    }

    /// <inheritdoc/>
    protected override void OnParametersSet()
    {
        if (_calls is not null) _calls.Value.MaxResultBytes = (Options ?? new()).MaxResultBytes;
    }

    /// <inheritdoc/>
    public async ValueTask DisposeAsync()
    {
        _gone = true;
        await Release();
    }

    private async Task Release()
    {
        var (input, module) = (_input, _module);
        (_input, _module) = (null, null);
        try
        {
            if (input is not null) { await input.InvokeVoidAsync("destroy"); await input.DisposeAsync(); }
            if (module is not null) await module.DisposeAsync();
        }
        catch (JSDisconnectedException) { /* navigation already closed the connection */ }
        finally { _calls?.Dispose(); }
    }
}
