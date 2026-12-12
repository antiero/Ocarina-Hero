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
                Text("Connect in update mode").font(.headline)
                if let url = Bundle.main.url(forResource: "usb-c-port", withExtension: "webp"),
                   let image = NSImage(contentsOf: url) {
                    Image(nsImage: image).resizable().scaledToFit()
                        .clipShape(.rect(cornerRadius: 8))
                        .accessibilityLabel("USB-C port inside the battery compartment")
                }
                Text("Remove the batteries. Hold PLAY as you plug in a USB-C data cable, then release PLAY. Keep the ocarina connected to your Mac.")
                    .fixedSize(horizontal: false, vertical: true)
            }.padding(16).frame(width: 310)
        }
    }
}
