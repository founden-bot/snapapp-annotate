"""Takes the two methods that hide an area out of macshot's own Annotation.swift: extract.py <Annotation.swift> <out.swift>"""
import sys, re
s = open(sys.argv[1]).read()
blur = s[s.index("private func applyGaussianBlur"):]; blur = blur[:blur.index("\n    }\n") + 7].replace("private func", "static func")
body = s[s.index("let pixelBlock = 8"):]; body = body[:body.index("bakedBlurNSImage")]
assert "return" in body and "pixelatedCG" in body
open(sys.argv[2], "w").write("import Cocoa\nimport CoreImage\nenum Annotation {\n    static let ciContext = CIContext()\n    " + blur +
    "    static func pixelate(_ cgImage: CGImage, rect: CGRect) -> CGImage? {\n" + body.replace("else { return }", "else { return nil }") + "return pixelatedCG\n    }\n}\n")
