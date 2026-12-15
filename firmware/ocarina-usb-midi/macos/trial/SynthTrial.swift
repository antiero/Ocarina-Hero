import SwiftUI

struct SynthTrial: View {
    @State private var synth = Synth()
    @State private var connection = Connection.waiting
    @State private var busy = false
    @State private var importing = false
    @State private var tables = ""
    @State private var message = ""
    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                HeroWordmark()
                    .accessibilityLabel("Ocarina Hero")
                Spacer()
                if synth.storage == 10 {
                    HStack(spacing: 20) {
                        usbSwitch("USB MIDI", 0, "Send notes. Sound editing stays connected.")
                        usbSwitch("USB Audio", 1, "Send the synth to USB. The speaker stays on.")
                    }.toggleStyle(.switch).controlSize(.small)
                } else if synth.storage == 8 || synth.storage == 9 {
                    Picker("Playing mode", selection: Binding(get: { synth.split }, set: { synth.setSplit($0) })) {
                        Text("Mirrored").tag(false)
                        Text("Octave Split").tag(true)
                    }.pickerStyle(.segmented).labelsHidden().frame(width: 236)
                    .help("Free play only. Octave Split lowers the five left pads by one octave.")
                }
                Spacer()
                Circle().fill(connection == .midi ? Color.green : Color.secondary).frame(width: 8,height: 8)
                Text(connection == .midi ? "NSX-261" : connection.rawValue)
                PortHelp()
            }.frame(height: 52).padding(.horizontal,22)
            Divider()
            if [8, 9, 10].contains(synth.storage), let panel = SoundPanel(synth: synth) {
                panel.disabled(synth.saving)
            } else {
                VStack(alignment:.leading,spacing:16) {
                #if USB_TRIAL
                Text("USB Outputs").font(.title.bold())
                #else
                Text("Octave Split").font(.title.bold())
                #endif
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
                Text(!synth.values.isEmpty ? "Installed firmware detected. Reconnect holding PLAY for the RAM trial." : synth.status.isEmpty ? (message.isEmpty ? connection.rawValue : message) : synth.status)
                    .foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
                }.padding(28)
            }
        }.frame(width: 900)
        .background(LinearGradient(colors: [Color(white: 0.14),Color(white: 0.085)],startPoint:.top,endPoint:.bottom))
        .tint(studioGold).preferredColorScheme(.dark)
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

    private func usbSwitch(_ title: String, _ index: Int, _ hint: String) -> some View {
        Toggle(title, isOn: Binding(
            get: { synth.usbMask & (1 << index) != 0 },
            set: { synth.setOutput(index, enabled: $0) }
        )).help(hint).accessibilityHint(hint)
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
