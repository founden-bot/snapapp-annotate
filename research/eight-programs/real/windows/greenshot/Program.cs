// Lets the released Greenshot draw its own Obfuscate (pixelize, the setting a new user has, and blur) over the area, and saves what it drew.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Web.Script.Serialization;
using Dapplo.Windows.Common.Structs;
using Greenshot.Base.IniFile;
using Greenshot.Base.Interfaces.Drawing;
using Greenshot.Editor.Drawing.Fields;
using Greenshot.Editor.Drawing.Filters;
static class Program
{
    static void Main(string[] args)
    {
        IniConfig.Init("Greenshot", "greenshot");
        var folder = args[0]; var areas = (Dictionary<string, object>)new JavaScriptSerializer().DeserializeObject(File.ReadAllText(Path.Combine(folder, "areas.json")));
        foreach (var e in areas)
        {
            var r = ((IEnumerable)((Dictionary<string, object>)e.Value)["area"]).Cast<object>().Select(Convert.ToInt32).ToArray(); var area = new NativeRect(r[0], r[1], r[2], r[3]);
            foreach (var name in new[] { "greenshot_pixelate", "greenshot_blur" })
            {
                AbstractFilter tool = name.EndsWith("blur") ? new BlurFilter(null) : (AbstractFilter)new PixelizationFilter(null);
                using (var file = new Bitmap(Path.Combine(folder, "in", e.Key.Replace('/', '\\') + ".png")))
                using (var picture = file.Clone(new Rectangle(0, 0, file.Width, file.Height), PixelFormat.Format24bppRgb))
                using (var to = (Bitmap)picture.Clone())
                {
                    using (var g = Graphics.FromImage(to)) tool.Apply(g, picture, area, RenderMode.EXPORT);
                    var path = Path.Combine(folder, "out", name, e.Key.Replace('/', '\\') + ".png"); Directory.CreateDirectory(Path.GetDirectoryName(path));
                    using (var part = to.Clone(new Rectangle(r[0], r[1], r[2], r[3]), PixelFormat.Format24bppRgb)) part.Save(path, ImageFormat.Png);
                }
                if (e.Key == "16/00") Console.WriteLine($"{name}: {(name.EndsWith("blur") ? tool.GetFieldValueAsInt(FieldType.BLUR_RADIUS) : tool.GetFieldValueAsInt(FieldType.PIXEL_SIZE))}, {typeof(BlurFilter).Assembly.GetName()}");
            }
        }
    }
}
