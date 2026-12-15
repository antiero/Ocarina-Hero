import SwiftUI
import CryptoKit
import UniformTypeIdentifiers

final class Lifecycle: NSObject, NSApplicationDelegate {
    static var writing = false

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        Self.writing ? .terminateCancel : .terminateNow
    }
}

@main
struct Installer: App {
    @NSApplicationDelegateAdaptor(Lifecycle.self) var lifecycle
    var body: some Scene {
        #if SYNTH_TRIAL
        Window("Ocarina Hero · RAM Trial", id: "main") { SynthTrial() }
            .windowResizability(.contentSize)
        #else
        Window("Ocarina Hero", id: "main") { Setup() }
            .defaultSize(width: 900, height: 600)
            .windowResizability(.contentMinSize)
            .windowStyle(.hiddenTitleBar)
        #endif
    }
}

enum Connection: String {
    case waiting = "Connect your ocarina"
    case update = "Update mode"
    case stock = "HORI ocarina connected"
    case midi = "USB MIDI connected"
    case unavailable = "USB unavailable"
}

struct Problem: LocalizedError {
    let description: String
    var errorDescription: String? { description }
}

enum Helper {
    static func output(_ path: String, _ args: [String]) throws -> String {
        let task = Process(), pipe = Pipe()
        task.executableURL = URL(fileURLWithPath: path)
        task.arguments = args
        task.standardOutput = pipe
        try task.run()
        let bytes = pipe.fileHandleForReading.readDataToEndOfFile()
        task.waitUntilExit()
        guard task.terminationStatus == 0 else {
            throw Problem(description: "Operation interrupted. Check permissions and try again.")
        }
        return String(decoding: bytes, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static func status() -> Connection {
        guard let tree = try? output("/usr/sbin/ioreg", ["-p","IOUSB","-w0"]) else { return .unavailable }
        if tree.contains("UACDemoV1.0@") { return .update }
        if tree.contains("HORI ocarina@") { return .stock }
        if tree.contains("Ocarina USB-MIDI@") { return .midi }
        return .waiting
    }

    static func run(_ action: String, input: String = "") throws -> Data {
        let helper = Bundle.main.bundleURL.appending(path: "Contents/Helpers/device").path
        let reply: String
        if action == "prepare" || action == "export" {
            reply = try output(helper, [action, input])
        } else {
            guard ["backup", "try", "install", "restore"].contains(action), status() == .update else {
                throw Problem(description: "Hold the mouthpiece button (PLAY) while reconnecting USB, then release it.")
            }
            _ = checkOcarinaInterface()
            let script = """
            on run argv
                set cmd to quoted form of (item 1 of argv)
                repeat with arg in rest of argv
                    set cmd to cmd & " " & quoted form of (contents of arg)
                end repeat
                return do shell script cmd with administrator privileges
            end run
            """
            var args = ["-e", script, helper, action, String(getuid())]
            if action == "try" { args.append(input) }
            if action == "install" || action == "restore" {
                args += [input, "confirm-permanent"]
                reply = try output("/usr/bin/caffeinate", ["-i", "/usr/bin/osascript"] + args)
            } else {
                reply = try output("/usr/bin/osascript", args)
            }
        }
        if reply.hasPrefix("ERROR|") { throw Problem(description: String(reply.dropFirst(6))) }
        guard !reply.isEmpty, let data = Data(base64Encoded: reply) else {
            throw Problem(description: "Could not verify the helper response.")
        }
        return data
    }
}

struct Setup: View {
    @State private var synth = Synth()
    @State private var firmware = false
    @State private var connection = Connection.waiting
    @State private var activity: String?
    @State private var message = ""
    @State private var saved: URL?
    @State private var tables = ""
    @State private var reconnect = false
    @State private var importing = false
    @State private var installImage = Data()
    @State private var stockImage = Data()
    @State private var backup: URL?
    @State private var currentPrefix = Data()
    @State private var pending = ""
    @State private var confirming = false
    @State private var temporary = false
    @State private var showingUSB = false

    private var busy: Bool { activity != nil }
    private var ready: Bool { !reconnect && connection == .update }
    private var verified: Bool { !tables.isEmpty }
    private var song023: Bool {
        SHA256.hash(data: currentPrefix).map { String(format: "%02x", $0) }.joined() ==
        "2807d562cb825e4c6fa52cccb8f0b0321fdd8d7b259bcebd817353de1a1e80a8"
    }
    private var usbCandidate: Bool {
        SHA256.hash(data: installImage).map { String(format: "%02x", $0) }.joined() ==
        "ad07ebda298a11e39a6924464d0fcdce156260d6e05649475f89ff8233f81df5"
    }
    private var upgradeFromSynth: Bool {
        let hash = SHA256.hash(data: currentPrefix).map { String(format: "%02x", $0) }.joined()
        return usbCandidate && [
            "c97c69f91bbfb2025f4d234fe2fed94f5f50277fbdd008efc8d4b34386d1cf59",
            "48e9d4a0b86b798e046f72f517a97ac1d8d5bd52205a516fd87c4c5643b7f87a",
            "3c658a92970855208cb05a225f09625ee9b2d6c88872a8a2a1d260cea6d3f505",
            "4bd44f8d56a42d8072df1a4175e859b4710124fe4d25e731449cd342a3cc4246",
            "5710896fca0783ced5f83377e75d0c9e21d91e516dc9d96cda8ede37c409ecc5"
        ].contains(hash)
    }
    private var installName: String { usbCandidate ? "USB Synth Preview" : "Synth 0.3.0" }
    private var canRestore: Bool { verified && (currentPrefix == installImage || song023 || upgradeFromSynth) }
    private var canInstall: Bool { verified && (currentPrefix == stockImage || song023 || upgradeFromSynth) }
    private var guidance: String {
        if let activity { return activity }
        if connection == .midi && temporary {
            return "Ocarina icon for free play. Music note for songs. Hold one pad and press PLAY."
        }
        if connection == .unavailable { return "Check your USB cable and Mac permissions." }
        if reconnect { return "Unplug for two seconds before the next operation." }
        if ready { return "Release the mouthpiece button (PLAY) and keep USB connected." }
        return ""
    }

    private var header: some View {
        HStack(spacing: 10) {
            HeroWordmark()
                .shadow(color: studioGold.opacity(0.32), radius: 6)
                .accessibilityLabel("Ocarina Hero")
            Spacer()
            Picker("Section", selection: $firmware) {
                Text("Synth").tag(false)
                Text("Firmware").tag(true)
            }.pickerStyle(.segmented).labelsHidden().frame(width: 208)
                .disabled(busy || synth.saving)
            Spacer()
            if !firmware && synth.supportsUSB {
                Button("USB", systemImage: "cable.connector") { showingUSB.toggle() }
                    .help("USB MIDI and audio outputs")
                    .popover(isPresented: $showingUSB) {
                        USBSettings(synth: synth)
                    }
            }
            Circle().fill(ready || connection == .midi || connection == .stock ? Color.green : .secondary)
                .frame(width: 7, height: 7)
            Text(connection == .midi ? "NSX-261" : connection.rawValue).font(.callout)
            PortHelp()
            Menu {
                Link("Download HORI 0.77", destination: URL(string: "https://stores.horiusa.com/nsx-261/firmware/")!)
                Button("Show backups in Finder") {
                    NSWorkspace.shared.open(URL.applicationSupportDirectory.appending(path: "Ocarina MIDI/Backups"))
                }.disabled(backup == nil)
                Divider()
                Button("Export legacy 0.2.3 image…") { exportImage() }.disabled(!verified)
            } label: { Image(systemName: "ellipsis.circle").font(.title3) }
            .menuStyle(.borderlessButton).menuIndicator(.hidden).fixedSize()
            .accessibilityLabel("More options").help("Downloads, backups and Windows export")
        }
    }

    private var actions: some View {
        VStack(spacing: 0) {
            InstallerRow(symbol: "doc.badge.gearshape", title: "HORI 0.77",
                         detail: verified ? "Updater verified" : "The EXE is read locally, never run.",
                         button: verified ? "Change…" : "Choose updater…",
                         primary: !verified, complete: verified) { importing = true }
            Divider().padding(.leading, 55)
            InstallerRow(symbol: "externaldrive", title: "Firmware backup",
                         detail: backup == nil ? "Required for permanent changes." : "Rechecked before writing.",
                         button: "Back up", enabled: ready, primary: verified && backup == nil,
                         complete: backup != nil) {
                run("backup", label: "Comparing two reads. Keep USB connected.")
            }
            Divider().padding(.leading, 55)
            InstallerRow(symbol: "music.note", title: usbCandidate ? "Try USB Synth" : "Try Synth 0.3.0",
                         detail: usbCandidate ? "USB settings reset when unplugged." : "Run in RAM until you unplug.", button: "Try now",
                         enabled: ready && verified, primary: backup != nil) {
                run("try", input: tables, label: "Loading synth into RAM. Keep USB connected.")
            }
            if canInstall {
                Divider()
                InstallerRow(symbol: "arrow.down.to.line", title: "Install \(installName)",
                             detail: usbCandidate ? "Save USB outputs and sound on the ocarina." : "Keep synth editing, MIDI and songs after unplugging.",
                             button: "Install…", enabled: ready && backup != nil) { confirm("install") }
            }
            if canRestore {
                Divider()
                InstallerRow(symbol: "arrow.uturn.backward", title: "Restore HORI 0.77",
                             detail: "Return to the original USB gamepad.",
                             button: "Restore…", enabled: ready && backup != nil) { confirm("restore") }
            }
        }
        .background(.white.opacity(0.045), in: .rect(cornerRadius: 14))
        .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(.quaternary) }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            header.padding(.horizontal, 24).padding(.top, 20)
            Divider()
            if !firmware {
                if let panel = SoundPanel(synth: synth) {
                    panel.disabled(synth.saving)
                } else {
                    Spacer()
                    VStack(spacing: 18) {
                        InstrumentMark().frame(width: 170, height: 104)
                        Text(synth.status.isEmpty ? connection.rawValue : synth.status)
                            .font(.custom("Georgia", size: 21))
                        HStack {
                            if connection == .midi { Button("Read sound") { synth.connect() } }
                            Button("Open firmware") { firmware = true }.buttonStyle(.borderedProminent)
                        }
                    }.frame(maxWidth: .infinity)
                    Spacer()
                }
            } else {
                ScrollView {
                    VStack(alignment: .leading, spacing: 18) {
                        HStack {
                            Text("Device management").font(.custom("Georgia", size: 28))
                            Spacer()
                            InstrumentMark().frame(width: 112, height: 68)
                        }
                        HStack(spacing: 10) {
                            if busy { ProgressView().controlSize(.small) }
                            if guidance.isEmpty {
                                MouthpieceGuide()
                            } else {
                                Text(guidance).fixedSize(horizontal: false, vertical: true)
                            }
                        }.padding(.horizontal, 5)
                        actions
                        if backup != nil && verified && !canInstall && !canRestore {
                            Text("Unsupported layout. Use the official Windows updater to return to HORI 0.77.")
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        HStack {
                            if !verified && message.isEmpty {
                                Link("Get HORI 0.77", destination: URL(string: "https://stores.horiusa.com/nsx-261/firmware/")!).foregroundStyle(Color.accentColor)
                            } else if message.isEmpty {
                                Text("NSX-261").monospaced()
                            }
                            if !message.isEmpty {
                                Text(message).fixedSize(horizontal: false, vertical: true)
                                    .textSelection(.enabled)
                            }
                            Spacer(minLength: 0)
                            if let saved {
                                Button("Show in Finder") { NSWorkspace.shared.activateFileViewerSelecting([saved]) }
                                    .buttonStyle(.link).fixedSize()
                            }
                        }.font(.callout).foregroundStyle(.secondary).padding(.horizontal, 5)
                    }.padding(.horizontal, 54).disabled(busy)
                }
            }
        }.frame(minWidth: 800, minHeight: 480)
        .background(RadialGradient(colors: [Color(red: 0.21, green: 0.14, blue: 0.055),
            Color(red: 0.06, green: 0.043, blue: 0.025)], center: .top, startRadius: 0, endRadius: 660))
        .foregroundStyle(Color(red: 0.95, green: 0.88, blue: 0.71))
        .tint(studioGold).preferredColorScheme(.dark)
        .onChange(of: connection) {
            if connection == .midi { synth.connect() } else { synth.close() }
            if connection == .update { firmware = true }
        }
        .onChange(of: synth.values.isEmpty) {
            if !synth.values.isEmpty && temporary { firmware = false }
        }
        .onDisappear { synth.close() }
        .interactiveDismissDisabled(busy)
        .alert(pending == "install" ? "Install \(installName) permanently?" : "Restore HORI 0.77?", isPresented: $confirming) {
            Button("Cancel", role: .cancel) {}
            Button(pending == "install" ? "Install permanently" : "Restore permanently", role: .destructive) {
                writeFirmware()
            }
        } message: {
            Text("Experimental flash write. An interrupted write can prevent startup and require Windows recovery. Keep USB connected and your Mac awake. Do not quit the app.")
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.data]) { result in
            if case .success(let url) = result {
                run("prepare", input: url.path, label: "Checking the updater and both firmware images…")
            }
        }
        .task {
            if backup == nil { loadRecentBackup() }
            while !Task.isCancelled {
                if !busy {
                    let next = await Task.detached { Helper.status() }.value
                    if !busy {
                        if next != .update { reconnect = false }
                        if next != .midi { temporary = false }
                        connection = next
                    }
                }
                try? await Task.sleep(for: .seconds(1))
            }
        }
    }

    func loadRecentBackup() {
        let dir = URL.applicationSupportDirectory.appending(path: "Ocarina MIDI/Backups")
        guard let files = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.creationDateKey]) else { return }
        let recent = files.filter { $0.lastPathComponent.hasPrefix("Ocarina-") && $0.pathExtension == "bin" }
            .compactMap { url -> (URL, Date)? in
                guard let date = try? url.resourceValues(forKeys: [.creationDateKey]).creationDate,
                      abs(date.timeIntervalSinceNow) < 1800 else { return nil }
                return (url, date)
            }.max { $0.1 < $1.1 }
        guard let url = recent?.0, let bytes = try? Data(contentsOf: url), bytes.count == 524288 else { return }
        backup = url
        currentPrefix = bytes.subdata(in: 8192..<28672)
    }

    func confirm(_ mode: String) {
        pending = mode
        confirming = true
    }

    func writeFirmware() {
        guard let backup, let bytes = try? Data(contentsOf: backup), bytes.count == 524288 else {
            message = "Make a fresh backup first."
            return
        }
        let target = pending == "install" ? installImage : stockImage
        let payload = Data(SHA256.hash(data: bytes)) + target
        run(pending, input: payload.base64EncodedString(), label: "Checking backup, writing and verifying. Keep USB connected.")
    }

    func exportImage() {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = "song-mode.bin"
        guard panel.runModal() == .OK, let url = panel.url else { return }
        run("export", input: tables, label: "Verifying legacy Song Mode…", destination: url)
    }

    func run(_ action: String, input: String = "", label: String, destination: URL? = nil) {
        guard !busy else { return }
        Lifecycle.writing = action == "install" || action == "restore"
        activity = label
        message = ""
        saved = nil
        Task {
            defer {
                Lifecycle.writing = false
                activity = nil
            }
            do {
                let data = try await Task.detached { try Helper.run(action, input: input) }.value
                switch action {
                case "prepare":
                    guard data.count == 408 + 2 * 20480 else { throw CocoaError(.fileReadCorruptFile) }
                    tables = data.prefix(408).base64EncodedString()
                    installImage = data.subdata(in: 408..<(408+20480))
                    stockImage = data.suffix(20480)
                case "install", "restore":
                    reconnect = true
                    backup = nil
                    currentPrefix = Data()
                    guard data.count == 64 else { throw CocoaError(.fileReadCorruptFile) }
                    let name = action == "install" ? installName : "HORI 0.77"
                    message = "\(name) verified on flash. Reconnect without pressing the mouthpiece button."
                case "export":
                    guard let destination, data.count == 9564 else { throw CocoaError(.fileReadCorruptFile) }
                    try data.write(to: destination, options: .atomic)
                    guard try Data(contentsOf: destination) == data else { throw CocoaError(.fileWriteUnknown) }
                    saved = destination
                    message = "Saved the verified application image. Check the writer’s required image version."
                case "try":
                    guard data == Data("ready".utf8) else { throw CocoaError(.fileReadCorruptFile) }
                    connection = .midi
                    temporary = true
                    message = "Unplug to return to your installed firmware."
                case "backup":
                    reconnect = true
                    guard data.count == 524288 else { throw CocoaError(.fileReadCorruptFile) }
                    let dir = URL.applicationSupportDirectory.appending(path: "Ocarina MIDI/Backups")
                    try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true,
                                                           attributes: [.posixPermissions: 0o700])
                    let url = dir.appending(path: "Ocarina-\(UUID().uuidString).bin")
                    try data.write(to: url, options: .withoutOverwriting)
                    guard try Data(contentsOf: url) == data else { throw CocoaError(.fileWriteUnknown) }
                    saved = url
                    currentPrefix = data.subdata(in: 8192..<28672)
                    backup = url
                    message = "Backup verified. Keep this copy private."
                default: break
                }
            } catch {
                if ["backup", "try", "install", "restore"].contains(action) { reconnect = true }
                if Lifecycle.writing { backup = nil; currentPrefix = Data() }
                message = error.localizedDescription
            }
        }
    }
}
