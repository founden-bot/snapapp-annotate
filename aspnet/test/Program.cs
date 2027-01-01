using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddControllersWithViews();
builder.Services.AddRazorPages();
var app = builder.Build();
app.UsePathBase("/desk");
app.UseRouting();
app.MapStaticAssets();
app.MapRazorPages();
app.MapDefaultControllerRoute();
app.Run();

public sealed class Report
{
    public IFormFile? Screenshot { get; set; }
    public string? Note { get; set; }
}

// The test sends each bound image back to the same browser for pixel checks.
// Never store a user's upload on the server in this sample.
public static class Echo
{
    public static async Task<JsonResult> Receipt(Report ticket, IFormFile? extra, IFormCollection form)
    {
        static async Task<object?> Read(IFormFile? image)
        {
            if (image is null) return null;
            using var buffer = new MemoryStream();
            await image.CopyToAsync(buffer);
            return new { image.Name, image.FileName, image.ContentType, bytes = buffer.ToArray() };
        }
        return new JsonResult(new { ticket.Note, total = form.Files.Count, first = await Read(ticket.Screenshot), second = await Read(extra) });
    }
}

public sealed class ReportModel : PageModel
{
    [BindProperty] public Report Ticket { get; set; } = new();
    [BindProperty] public IFormFile? Extra { get; set; }
    public Task<JsonResult> OnPostAsync() => Echo.Receipt(Ticket, Extra, Request.Form);
}

public sealed class TicketsController : Controller
{
    [HttpGet]
    public IActionResult Index() => View(new Report());

    [HttpPost, ValidateAntiForgeryToken]
    public Task<JsonResult> Index(Report input) => Echo.Receipt(input, null, Request.Form);
}
