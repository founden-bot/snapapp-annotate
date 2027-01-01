using System.ComponentModel;
using System.Text;
using Microsoft.JSInterop;

namespace SnapApp.Blazor;

/// <summary>What the editor calls from the browser. Not for use in your own code.</summary>
[EditorBrowsable(EditorBrowsableState.Never)]
public sealed class EditorCalls
{
    internal long MaxResultBytes { get; set; }
    private readonly Func<EditedImage, Task> _save;
    private readonly Func<Task>? _cancel;
    private readonly Func<string, Task>? _change, _fail;

    internal EditorCalls(long most, Func<EditedImage, Task> save, Func<Task>? cancel = null, Func<string, Task>? change = null, Func<string, Task>? fail = null)
        => (MaxResultBytes, _save, _cancel, _change, _fail) = (most, save, cancel, change, fail);

    /// <summary>Done was pressed. The picture and the drawings come as streams, since Blazor Server takes no large message.</summary>
    [JSInvokable]
    public async Task Save(IJSStreamReference picture, IJSStreamReference state, string type, int width, int height)
    {
        await using (picture)
        await using (state)
        {
            var limit = MaxResultBytes;
            await _save(new EditedImage(await Read(picture, limit), type, width, height, Encoding.UTF8.GetString(await Read(state, limit))));
        }
    }

    /// <summary>Cancel was pressed.</summary>
    [JSInvokable]
    public Task Cancel() => _cancel?.Invoke() ?? Task.CompletedTask;

    /// <summary>Something was drawn.</summary>
    [JSInvokable]
    public async Task Change(IJSStreamReference state)
    {
        await using (state)
            await (_change?.Invoke(Encoding.UTF8.GetString(await Read(state, MaxResultBytes))) ?? Task.CompletedTask);
    }

    /// <summary>Something went wrong.</summary>
    [JSInvokable]
    public Task Fail(string message) => _fail?.Invoke(message) ?? Task.CompletedTask;

    private static async Task<byte[]> Read(IJSStreamReference from, long most)
    {
        await using var stream = await from.OpenReadStreamAsync(most);
        using var to = new MemoryStream();
        await stream.CopyToAsync(to);
        return to.ToArray();
    }
}
