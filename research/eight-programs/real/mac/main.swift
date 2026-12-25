// Lets macshot's own code hide the area on a sharp (Retina) screen, and SnapApp's on both screens, and saves what they drew.
import Cocoa
import CoreImage
let folder = URL(fileURLWithPath: CommandLine.arguments[1])
let areas = try JSONSerialization.jsonObject(with: Data(contentsOf: folder.appendingPathComponent("areas.json"))) as! [String: [String: Any]]
/// The filters of SnapApp for Mac 0.3.45 (BlurRenderer.swift, ours) at the strength it starts with: 16 pixels
let snapappContext = CIContext(options: [.cacheIntermediates: false])
func snapapp(_ picture: CGImage, _ r: [Int], pixelate: Bool) -> CGImage? {
    let input = CIImage(cgImage: picture).clampedToExtent(), crop = CGRect(x: r[0], y: picture.height - r[1] - r[3], width: r[2], height: r[3])
    let filtered = pixelate ? input.applyingFilter("CIPixellate", parameters: [kCIInputScaleKey: 16, kCIInputCenterKey: CIVector(x: 0, y: Double(picture.height))]) : input.applyingGaussianBlur(sigma: 16)
    return snapappContext.createCGImage(filtered.cropped(to: crop), from: crop)
}
for (name, a) in areas {
    let r = a["area"] as! [Int]
    let picture = NSBitmapImageRep(data: try Data(contentsOf: folder.appendingPathComponent("in/\(name).png")))!.cgImage!
    var covers = [("snapapp_blur", snapapp(picture, r, pixelate: false)), ("snapapp_pixelate", snapapp(picture, r, pixelate: true))]
    if name.hasPrefix("32") {
        let part = picture.cropping(to: CGRect(x: r[0], y: r[1], width: r[2], height: r[3]))!
        let points = CGRect(x: 0, y: 0, width: Double(r[2]) / 2, height: Double(r[3]) / 2)       // two pixels to a point
        covers += [("macshot_blur", Annotation.applyGaussianBlur(to: part)), ("macshot_pixelate", Annotation.pixelate(part, rect: points))]
    }
    for (cover, image) in covers {
        let to = folder.appendingPathComponent("out/\(cover)/\(name).png"); try FileManager.default.createDirectory(at: to.deletingLastPathComponent(), withIntermediateDirectories: true)
        try NSBitmapImageRep(cgImage: image!).representation(using: .png, properties: [:])!.write(to: to)
    }
}
