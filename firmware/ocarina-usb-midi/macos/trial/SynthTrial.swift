import SwiftUI

struct SynthTrial: View {
    @State private var synth = Synth()
    @State private var connection = Connection.waiting
    @State private var busy = false
    @State private var importing = false
    @State private var tables = ""
    @State private var message = ""
    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack {
                Label("Ocarina Synth", systemImage: "waveform").font(.title2.bold())
                Spacer()
                Text("RAM trial 3").foregroundStyle(.secondary)
            }
            if synth.values.count == Synth.limits.count {
                SoundPanel(synth: synth).disabled(synth.saving)
            } else {
                Text("Hold PLAY while connecting USB, then release it. The trial lasts until you unplug.")
                    .fixedSize(horizontal: false, vertical: true)
                HStack {
                    Button(tables.isEmpty ? "Choose HORI 0.77…" : "Updater verified ✓") { importing = true }
                    Spacer()
                    if busy { ProgressView().controlSize(.small) }
                    if connection == .midi {
                        Button("Read sound") { synth.connect() }
                    } else {
                        Button("Try synth") { run("try", tables) }
                            .disabled(tables.isEmpty || connection != .update)
                            .buttonStyle(.borderedProminent)
                    }
                }.disabled(busy)
                Text(synth.status.isEmpty ? (message.isEmpty ? connection.rawValue : message) : synth.status)
                    .foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            }
        }.padding(24).frame(width: 900, height: 680)
        .fileImporter(isPresented: $importing, allowedContentTypes: [.data]) { result in
            if let url = try? result.get() { run("prepare",url.path) }
        }
        .task {
            while !Task.isCancelled {
                let state = await Task.detached { Helper.status() }.value
                if !busy && state != connection {
                    connection = state
                    if state == .midi { synth.connect() }
                    else { synth.close() }
                    message = ""
                }
                try? await Task.sleep(for: .seconds(1))
            }
        }
        .onDisappear { synth.close() }
    }

    private func run(_ action: String, _ input: String) {
        busy = true
        synth.close()
        message = action == "try" ? "Loading into RAM. Keep USB connected." : "Checking updater…"
        Task {
            defer { busy = false }
            do {
                let data = try await Task.detached { try Helper.run(action,input: input) }.value
                if action == "prepare" && data.count == 408 {
                    tables = data.base64EncodedString()
                    message = ""
                } else if action == "try" && data == Data("ready".utf8) {
                    connection = .midi
                    message = ""
                    try await Task.sleep(for: .seconds(1))
                    synth.connect()
                } else { message = "Unexpected helper response." }
            } catch { message = error.localizedDescription }
        }
    }
}
