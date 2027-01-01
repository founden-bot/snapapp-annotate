using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.JSInterop;

namespace SnapApp.Blazor;

/// <summary>
/// The editor in a page of your own. Give it a height.
/// <code>&lt;ImageEditor Src="/photos/roof-12.jpg" Saved="Keep" style="height: 600px" /&gt;</code>
/// </summary>
public sealed class ImageEditor : ComponentBase, IAsyncDisposable
{
    [Inject] private IJSRuntime Js { get; set; } = default!;

    /// <summary>The address of the picture to open. A new one replaces it, with nothing drawn on it.</summary>
    [Parameter] public string? Src { get; set; }
    /// <summary>The picture as bytes, instead of <see cref="Src"/>.</summary>
    [Parameter] public byte[]? Data { get; set; }
    /// <summary>What the editor offers. A new object makes the editor anew and keeps what was drawn.</summary>
    [Parameter] public ImageEditorOptions? Options { get; set; }
    /// <summary>The user pressed Done. The editor waits for your handler; when it throws, the picture stays open and Done can be pressed again.</summary>
    [Parameter] public EventCallback<EditedImage> Saved { get; set; }
    /// <summary>The user pressed Cancel.</summary>
    [Parameter] public EventCallback Cancelled { get; set; }
    /// <summary>Something was drawn, moved or undone: the drawings as JSON.</summary>
    [Parameter] public EventCallback<string> Changed { get; set; }
    /// <summary>What went wrong, such as a picture that cannot be opened.</summary>
    [Parameter] public EventCallback<string> Failed { get; set; }
    /// <summary>Everything else goes on the element: class, style, id.</summary>
    [Parameter(CaptureUnmatchedValues = true)] public IReadOnlyDictionary<string, object>? Attributes { get; set; }

    private ElementReference _host;
    private IJSObjectReference? _module, _editor;
    private DotNetObjectReference<EditorCalls>? _calls;
    private string? _src;
    private byte[]? _data;
    private ImageEditorOptions? _options;
    private bool _gone;

    /// <inheritdoc/>
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        builder.OpenElement(0, "div");
        builder.AddMultipleAttributes(1, Attributes);
        builder.AddElementReferenceCapture(2, host => _host = host);
        builder.CloseElement();
    }

    /// <inheritdoc/>
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (firstRender)
        {
            (_src, _data, _options) = (Src, Data, Options);
            var options = Options ?? new();
            _calls = DotNetObjectReference.Create(new EditorCalls(options.MaxResultBytes,
                made => InvokeAsync(() => Saved.InvokeAsync(made)),
                () => InvokeAsync(() => Cancelled.InvokeAsync()),
                Changed.HasDelegate ? state => InvokeAsync(() => Changed.InvokeAsync(state)) : null,
                message => InvokeAsync(() => Failed.InvokeAsync(message))));
            _module = await Js.InvokeAsync<IJSObjectReference>("import", ImageEditorService.Script);
            if (_gone) { await Release(); return; }
            _editor = await _module.InvokeAsync<IJSObjectReference>("create", _host, _calls, options.ToJson(), options.State, Src, Data, Changed.HasDelegate);
            if (_gone) await Release();
        }
        else if (_editor is not null)
        {
            var picture = Src != _src || !ReferenceEquals(Data, _data);
            if (!ReferenceEquals(Options, _options))
            {
                (_src, _data, _options) = (Src, Data, Options);
                var options = Options ?? new();
                _calls!.Value.MaxResultBytes = options.MaxResultBytes;
                await _editor.InvokeVoidAsync("options", options.ToJson(), picture, Src, Data);
            }
            else if (picture)
            {
                (_src, _data) = (Src, Data);
                await _editor.InvokeVoidAsync("load", Src, Data);
            }
        }
    }

    /// <summary>Takes the last step back.</summary>
    public ValueTask UndoAsync() => _editor?.InvokeVoidAsync("undo") ?? default;
    /// <summary>Puts back what Undo took.</summary>
    public ValueTask RedoAsync() => _editor?.InvokeVoidAsync("redo") ?? default;
    /// <summary>Saves as the Done button does, for a button of your own. <see cref="Saved"/> gets the picture; when it throws, the editor tells the user, as it does after Done.</summary>
    public ValueTask SaveAsync() => _editor?.InvokeVoidAsync("save", Timeout.InfiniteTimeSpan) ?? default;

    /// <inheritdoc/>
    public async ValueTask DisposeAsync()
    {
        _gone = true;
        await Release();
    }

    private async Task Release()
    {
        var (editor, module) = (_editor, _module);
        (_editor, _module) = (null, null);
        try
        {
            if (editor is not null) { await editor.InvokeVoidAsync("destroy"); await editor.DisposeAsync(); }
            if (module is not null) await module.DisposeAsync();
        }
        catch (JSDisconnectedException) { /* the page is gone, and the editor with it */ }
        _calls?.Dispose();
    }
}
