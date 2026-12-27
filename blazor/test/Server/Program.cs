using SnapApp.Blazor;

// The settings a new Blazor Web App has: messages from the browser over 32 KB are refused.
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddRazorComponents().AddInteractiveServerComponents();
builder.Services.AddImageEditor();
var app = builder.Build();
var pictures = Environment.GetEnvironmentVariable("PICTURES")!;
app.MapGet("/{name}.png", (string name) => File.Exists(Path.Combine(pictures, name + ".png")) ? Results.File(Path.Combine(pictures, name + ".png"), "image/png") : Results.NotFound());
#if NET9_0_OR_GREATER
app.MapStaticAssets();
#else
app.UseStaticFiles();
#endif
app.UseAntiforgery();
app.MapRazorComponents<Server.App>().AddInteractiveServerRenderMode();
app.Run();
