"""Takes the functions that hide an area out of the programs' own source files: extract.py <folder with the files> <out folder>"""
import pathlib, re, sys
src, out = map(pathlib.Path, sys.argv[1:]); out.mkdir(exist_ok=True)
def body(text, start):                                       # from the first { after start to the } that closes it
    i = text.index("{", text.index(start)); depth = 0
    for j in range(i, len(text)):
        depth += {"{": 1, "}": -1}.get(text[j], 0)
        if not depth: return text[i:j + 1]
# ksnip (kImageAnnotator)
s = (src / "AnnotationPixelate.cpp").read_text()
ksnip = "static QImage ksnipPixelate(const QImage &sceneBehindItem, int factorOfTheTool)\n" + body(s, "AnnotationPixelate::obfuscateBackground").replace("obfuscateProperties()->factor()", "factorOfTheTool")
# Spectacle (KQuickImageEditor)
s = (src / "traits.cpp").read_text(); b = body(s, "QImage Traits::ImageEffects::Blur::image"); p = body(s, "QImage Traits::ImageEffects::Pixelate::image")
def cut(t, a, z): return t[t.index(a):t.index(z)]
spectacle = ("static QImage spectacleBlur(QImage m_backingStoreCache, double m_strength, double dpr)\n{\n" + cut(b, "const auto min", "m_backingStoreCache.setDevicePixelRatio").replace("Utils::clamp", "std::clamp<qreal>") + "return m_backingStoreCache;\n}\n"
  "static QImage spectaclePixelate(QImage m_backingStoreCache, double m_strength, double dpr)\n{\n" + cut(p, "static const qreal min", "m_backingStoreCache.setDevicePixelRatio") + "return m_backingStoreCache;\n}\n")
# Flameshot
s = (src / "pixelatetool.cpp").read_text()
flameshot = ("struct FlameshotPixelate { QRect r; QRect boundingRect() { return r; } int size() { return 3; }\nvoid process(QPainter& painter, const QPixmap& pixmap)\n" +
  re.sub(r"if \(size\(\) <= 1\) \{.*?\} else \{", "{", body(s, "void PixelateTool::process"), count=1, flags=re.S).replace("ConfigHandler().insecurePixelate()", "insecure") + "\nbool insecure = false; };\n")
(out / "qt_parts.h").write_text(ksnip + "\n" + spectacle + "\n" + flameshot)
# Swappy
s = (src / "render.c").read_text(); a = (src / "algebra.c").read_text()
i = s.index("static cairo_surface_t *blur_surface"); (out / "swappy_part.h").write_text(s[i:s.index("{", i)] + body(s[i:], "blur_surface") + "\n")
(out / "algebra.c").write_text(a)
