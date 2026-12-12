import AppKit

// Icon artwork uses a 1024-point canvas, with the origin at the lower left.
func artwork() {
    let tile = NSBezierPath(roundedRect: NSRect(x: 100, y: 100, width: 824, height: 824), xRadius: 188, yRadius: 188)
    NSGraphicsContext.saveGraphicsState()
    let shadow = NSShadow()
    shadow.shadowOffset = NSSize(width: 0, height: -15)
    shadow.shadowBlurRadius = 28
    shadow.shadowColor = .black.withAlphaComponent(0.32)
    shadow.set()
    NSColor.white.setFill()
    tile.fill()
    NSGraphicsContext.restoreGraphicsState()
    NSGradient(starting: NSColor(white: 0.99, alpha: 1), ending: NSColor(white: 0.82, alpha: 1))!.draw(in: tile, angle: -90)
    let body = NSBezierPath()
    body.move(to: .init(x: 191, y: 377))
    body.curve(to: .init(x: 650, y: 734), controlPoint1: .init(x: 290, y: 550), controlPoint2: .init(x: 489, y: 760))
    body.curve(to: .init(x: 778, y: 436), controlPoint1: .init(x: 827, y: 720), controlPoint2: .init(x: 903, y: 546))
    body.line(to: .init(x: 739, y: 408))
    body.line(to: .init(x: 785, y: 283))
    body.line(to: .init(x: 671, y: 238))
    body.line(to: .init(x: 582, y: 358))
    body.curve(to: .init(x: 209, y: 318), controlPoint1: .init(x: 495, y: 332), controlPoint2: .init(x: 342, y: 314))
    body.curve(to: .init(x: 191, y: 377), controlPoint1: .init(x: 175, y: 319), controlPoint2: .init(x: 170, y: 347))
    body.close()
    NSGraphicsContext.saveGraphicsState()
    shadow.set()
    body.fill()
    NSGraphicsContext.restoreGraphicsState()
    NSGradient(colors: [.init(srgbRed: 0.26, green: 0.69, blue: 1, alpha: 1),
                        .init(srgbRed: 0.065, green: 0.34, blue: 0.87, alpha: 1),
                        .init(srgbRed: 0.03, green: 0.12, blue: 0.42, alpha: 1)])!.draw(in: body, angle: -105)
    for (x,y,r) in [(349,405,27),(432,442,33),(520,484,38),(622,520,42),(729,564,38),(525,597,33),(627,640,33)] {
        let rect = NSRect(x:x-r, y:y-r, width:r*2, height:r*2)
        NSColor.white.withAlphaComponent(0.45).setFill()
        NSBezierPath(ovalIn: rect.offsetBy(dx: 0, dy: -5)).fill()
        NSGradient(starting: .init(srgbRed: 0.01, green: 0.04, blue: 0.16, alpha: 1),
                   ending: .init(srgbRed: 0.06, green: 0.19, blue: 0.44, alpha: 1))!.draw(in: NSBezierPath(ovalIn: rect), angle: -90)
    }
}
for size in [16,32,128,256,512] {
    for scale in [1,2] {
        let pixels = size * scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels,
            bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
            colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
        let ratio = CGFloat(pixels)/1024
        NSGraphicsContext.current!.cgContext.scaleBy(x: ratio, y: ratio)
        artwork()
        NSGraphicsContext.current = nil
        let file = "build/Ocarina.iconset/icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
        try bitmap.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: file))
    }
}
