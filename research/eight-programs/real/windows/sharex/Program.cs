// Lets the released ShareX draw its own Blur and Pixelate over the area, with the settings a new user has, and saves what it drew.
using System.Text.Json;
using ShareX.ImageEditor.Core.Annotations;
using ShareX.ImageEditor.Integration;
using SkiaSharp;
var folder = args[0]; var program = args[1];
AppDomain.CurrentDomain.AssemblyResolve += (_, a) => { var p = Path.Combine(program, new System.Reflection.AssemblyName(a.Name).Name + ".dll"); return File.Exists(p) ? System.Reflection.Assembly.LoadFrom(p) : null; };
Cover.All(folder);
static class Cover
{
    public static void All(string folder)
    {
        var asInstalled = new ImageEditorOptions();              // the strengths the editor starts with, and gives every new Blur or Pixelate
        foreach (var e in JsonDocument.Parse(File.ReadAllText(Path.Combine(folder, "areas.json"))).RootElement.EnumerateObject())
        {
            var r = e.Value.GetProperty("area").EnumerateArray().Select(x => x.GetInt32()).ToArray();
            using var picture = SKBitmap.Decode(Path.Combine(folder, "in", e.Name + ".png"));
            foreach (var (name, tool) in new (string, BaseEffectAnnotation)[] { ("sharex_blur", new BlurAnnotation { Amount = asInstalled.BlurStrength }), ("sharex_pixelate", new PixelateAnnotation { Amount = asInstalled.PixelateStrength }) })
            {
                tool.StartPoint = new SKPoint(r[0], r[1]); tool.EndPoint = new SKPoint(r[0] + r[2], r[1] + r[3]); tool.UpdateEffect(picture);
                var b = tool.EffectPixelBounds.Value; if (b.Left != r[0] || b.Top != r[1] || b.Width != r[2] || b.Height != r[3]) throw new Exception($"{name} {e.Name}: {b}");
                var to = Path.Combine(folder, "out", name, e.Name + ".png"); Directory.CreateDirectory(Path.GetDirectoryName(to));
                using var f = File.Create(to); tool.EffectBitmap.Encode(f, SKEncodedImageFormat.Png, 100);
                if (e.Name == "16/00") Console.WriteLine($"{name}: amount {tool.Amount}, {typeof(BlurAnnotation).Assembly.GetName()}");
            }
        }
    }
}
