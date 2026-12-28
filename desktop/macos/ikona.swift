// Rysuje ikonę aplikacji: otwór z czterema zaznaczonymi rogami. Użycie: swift ikona.swift katalog.iconset
import AppKit
let dir = CommandLine.arguments[1]
try! FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
for (pt, k) in [(16, 1), (16, 2), (32, 1), (32, 2), (128, 1), (128, 2), (256, 1), (256, 2), (512, 1), (512, 2)] {
    let px = pt * k, s = CGFloat(px) / 1024
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    let c = NSGraphicsContext.current!.cgContext
    c.scaleBy(x: s, y: s)
    func rgb(_ h: Int) -> CGColor { CGColor(srgbRed: CGFloat(h >> 16) / 255, green: CGFloat(h >> 8 & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: 1) }
    c.addPath(CGPath(roundedRect: CGRect(x: 100, y: 100, width: 824, height: 824), cornerWidth: 186, cornerHeight: 186, transform: nil)); c.setFillColor(rgb(0x0b4f49)); c.fillPath()
    let p = [CGPoint(x: 350, y: 790), CGPoint(x: 674, y: 714), CGPoint(x: 674, y: 334), CGPoint(x: 350, y: 266)]
    c.addLines(between: p); c.closePath(); c.setFillColor(rgb(0x1b7b72)); c.fillPath()
    c.addLines(between: p); c.closePath(); c.setStrokeColor(rgb(0xffffff)); c.setLineWidth(40); c.setLineJoin(.round); c.strokePath()
    for q in p { c.addEllipse(in: CGRect(x: q.x - 58, y: q.y - 58, width: 116, height: 116)); c.setFillColor(rgb(0xffffff)); c.fillPath(); c.addEllipse(in: CGRect(x: q.x - 30, y: q.y - 30, width: 60, height: 60)); c.setFillColor(rgb(0x0b4f49)); c.fillPath() }
    try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(dir)/icon_\(pt)x\(pt)\(k == 2 ? "@2x" : "").png"))
}
