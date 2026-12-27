using Microsoft.AspNetCore.Components.WebAssembly.Hosting;
using SnapApp.Blazor;

var builder = WebAssemblyHostBuilder.CreateDefault(args);
builder.RootComponents.Add<Press.Press>("#app");
builder.Services.AddImageEditor();
await builder.Build().RunAsync();
