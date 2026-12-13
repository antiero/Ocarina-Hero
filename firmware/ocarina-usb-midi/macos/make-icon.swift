import AppKit

// The desktop icon and browser favicon share the site artwork in tools/brand.mjs.
guard let artwork = NSImage(contentsOfFile: "../desktop/ocarina.png") else {
    fatalError("Missing Ocarina Hero icon")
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
        NSGraphicsContext.current!.imageInterpolation = .high
        artwork.draw(in: NSRect(x: 0, y: 0, width: 1024, height: 1024))
        NSGraphicsContext.current = nil
        let file = "build/Ocarina.iconset/icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
        try bitmap.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: file))
    }
}
