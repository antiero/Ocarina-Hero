import SwiftUI

struct InstallerRow: View {
    let symbol: String
    let title: String
    let detail: String
    let button: String
    var enabled = true
    var primary = false
    var complete = false
    let action: () -> Void

    var body: some View {
        HStack(spacing: 13) {
            Image(systemName: complete ? "checkmark.circle.fill" : symbol)
                .font(.system(size: 19, weight: .medium))
                .foregroundStyle(complete ? Color.green : Color.accentColor)
                .frame(width: 26)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.headline)
                Text(detail).font(.callout).foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .accessibilityElement(children: .combine)
            Spacer(minLength: 6)
            Group {
                if primary && enabled {
                    Button(button, action: action).buttonStyle(.borderedProminent)
                } else {
                    Button(button, action: action)
                }
            }
            .disabled(!enabled)
            .accessibilityLabel("\(button) · \(title)")
            .help(detail)
        }
        .padding(.horizontal, 16).padding(.vertical, 14)
    }
}

struct PortHelp: View {
    @State private var visible = false

    var body: some View {
        Button { visible.toggle() } label: {
            Image(systemName: "questionmark.circle").font(.title3)
        }
        .buttonStyle(.plain)
        .foregroundStyle(.secondary)
        .help("Find the USB-C port and enter update mode")
        .accessibilityLabel("Connection help")
        .popover(isPresented: $visible) {
            VStack(alignment: .leading, spacing: 10) {
                MouthpieceGuide()
                if let url = Bundle.main.url(forResource: "usb-c-port", withExtension: "webp"),
                   let image = NSImage(contentsOf: url) {
                    Image(nsImage: image).resizable().scaledToFit()
                        .clipShape(.rect(cornerRadius: 8))
                        .accessibilityLabel("USB-C port inside the battery compartment")
                }
                Text("Remove the batteries to find the USB-C port. Use a data cable and keep the ocarina connected to your Mac.")
                    .fixedSize(horizontal: false, vertical: true)
            }.padding(16).frame(width: 360)
        }
    }
}

/// Same orientation as the Ocarina Hero fingering diagram.
struct MouthpieceGuide: View {
    var body: some View {
        HStack(spacing: 12) {
            Canvas { context, size in
                context.scaleBy(x: size.width / 140, y: size.height / 94)
                var body = Path()
                body.move(to: CGPoint(x: 8, y: 34))
                body.addCurve(to: CGPoint(x: 70, y: 8), control1: CGPoint(x: 8, y: 12), control2: CGPoint(x: 40, y: 6))
                body.addCurve(to: CGPoint(x: 134, y: 30), control1: CGPoint(x: 100, y: 10), control2: CGPoint(x: 128, y: 18))
                body.addCurve(to: CGPoint(x: 70, y: 58), control1: CGPoint(x: 128, y: 40), control2: CGPoint(x: 100, y: 52))
                body.addCurve(to: CGPoint(x: 8, y: 34), control1: CGPoint(x: 40, y: 62), control2: CGPoint(x: 8, y: 56))
                let mouth = Path(roundedRect: CGRect(x: 35, y: 48, width: 22, height: 32), cornerRadius: 4)
                context.fill(mouth, with: .color(.orange))
                context.fill(body, with: .linearGradient(Gradient(colors: [.cyan, .blue]),
                    startPoint: .zero, endPoint: CGPoint(x: 0, y: 55)))
                let holes: [(CGFloat, CGFloat, CGFloat)] = [(24,30,6),(40,26,6),(56,22,6),(69,16,4),(42,41,4),
                                                          (80,44,6),(81,29,4),(92,38,5),(104,33,5),(116,28,5)]
                for (x,y,r) in holes {
                    let hole = Path(ellipseIn: CGRect(x: x-r, y: y-r, width: 2*r, height: 2*r))
                    context.fill(hole, with: .color(.black.opacity(0.65)))
                }
                let ring = Path(ellipseIn: CGRect(x: 26, y: 50, width: 40, height: 40))
                context.stroke(ring, with: .color(.orange), lineWidth: 4)
            }
            .frame(width: 84, height: 56)
            .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 3) {
                Text("PLAY is on the mouthpiece").font(.headline)
                Text("Hold this button while connecting USB, then release it to enter update mode.")
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .accessibilityElement(children: .combine)
    }
}
