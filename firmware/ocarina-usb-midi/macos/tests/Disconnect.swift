// Run from macos with swiftc -O Studio.swift trial/{Synth,SoundPanel}.swift tests/Disconnect.swift -o build/Disconnect
import SwiftUI

@main struct Disconnect {
    @MainActor static func main() async throws {
        _ = NSApplication.shared
        let synth = Synth()
        let bell = [85,28,65,1,9,0,9,12,4,0,24,50]
        for length in 0..<bell.count {
            synth.values = Array(bell.prefix(length))
            precondition(SoundPanel(synth: synth) == nil)
        }
        let hardware = CommandLine.arguments.contains("--read-device")
        for cycle in 0..<(hardware ? 5 : 50) {
            if hardware {
                synth.connect()
                for _ in 0..<40 where synth.values.isEmpty {
                    try await Task.sleep(for: .milliseconds(50))
                }
            } else {
                synth.values = bell
                synth.values[5] = cycle % 5
            }
            let values = synth.values
            guard let panel = SoundPanel(synth: synth) else { fatalError("No valid sound") }
            let view = NSHostingView(rootView: panel)
            view.frame = CGRect(x: 0, y: 0, width: 900, height: 540)
            view.layoutSubtreeIfNeeded()
            synth.close()
            precondition(SoundPanel(synth: synth) == nil && panel.values == values)
            // Reconstruct the outgoing view after teardown, including graph accessibility values.
            let outgoing = NSHostingView(rootView: panel)
            outgoing.frame = view.frame
            outgoing.layoutSubtreeIfNeeded()
            precondition(outgoing.fittingSize.height > 0)
            await Task.yield()
            precondition(synth.values.isEmpty)
        }
        print(hardware ? "5 MIDI read/close cycles passed" : "50 disconnect redraws passed")
    }
}
