import SwiftUI
import UniformTypeIdentifiers

@main
struct Installer: App {
    var body: some Scene {
        Window("Ocarina MIDI", id: "main") { Setup() }
            .windowResizability(.contentSize)
    }
}

enum Connection: String {
    case waiting = "Connect your ocarina"
    case update = "Update mode"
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
        if tree.contains("Ocarina USB-MIDI@") { return .midi }
        return .waiting
    }

    static func run(_ action: String, input: String = "") throws -> Data {
        let helper = Bundle.main.bundleURL.appending(path: "Contents/Helpers/device").path
        let reply: String
        if action == "import" || action == "export" {
            reply = try output(helper, [action, input])
        } else {
            guard action == "backup" || action == "try", status() == .update else {
                throw Problem(description: "Reconnect holding PLAY and release it after plugging in.")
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
            reply = try output("/usr/bin/osascript", args)
        }
        if reply.hasPrefix("ERROR|") { throw Problem(description: String(reply.dropFirst(6))) }
        guard !reply.isEmpty, let data = Data(base64Encoded: reply) else {
            throw Problem(description: "Could not verify the helper response.")
        }
        return data
    }
}

struct Setup: View {
    @State private var connection = Connection.waiting
    @State private var activity: String?
    @State private var message = ""
    @State private var saved: URL?
    @State private var tables = ""
    @State private var reconnect = false
    @State private var importing = false
    @State private var temporary = false

    private var busy: Bool { activity != nil }
    private var guidance: String {
        if let activity { return activity }
        if connection == .midi && temporary {
            return "Auto plays Zelda 5. In Free, tap one pad to play a song. Press PLAY to stop."
        }
        if connection == .update {
            return reconnect ? "Unplug for two seconds before starting another operation." :
                "Release PLAY and leave the pads clear. Keep USB connected until the operation finishes."
        }
        return "Hold PLAY while connecting the USB cable, then release it. Keep the ocarina connected to this Mac."
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Text("Ocarina MIDI").font(.largeTitle.bold())
                Spacer()
                Text("NSX-261").font(.caption.monospaced()).foregroundStyle(.secondary)
            }
            if let url = Bundle.main.url(forResource: "usb-c-port", withExtension: "webp"),
               let image = NSImage(contentsOf: url) {
                Image(nsImage: image).resizable().scaledToFill()
                    .frame(width: 422, height: 162).clipped()
                    .clipShape(.rect(cornerRadius: 12))
                    .accessibilityLabel("USB-C port inside the battery compartment")
            }
            HStack {
                Label("Song Mode", systemImage: "music.note").font(.headline)
                Spacer()
                if tables.isEmpty {
                    Button("Choose updater…") { importing = true }
                } else {
                    Label("Verified", systemImage: "checkmark.circle.fill").foregroundStyle(.green)
                }
            }
            if tables.isEmpty {
                Text("Choose the original HORI 0.77 .exe file. It stays on your Mac and is never run.")
                Link("Get the HORI updater", destination: URL(string: "https://hori.jp/topics-/update/nsx-261/")!)
            } else {
                Button("Save Windows install image…") { exportImage() }
                    .buttonStyle(.link)
                    .help("Save song-mode.bin for the separate Windows flashing tool.")
            }
            Divider()
            HStack {
                Label(connection.rawValue, systemImage: "cable.connector").font(.headline)
                Spacer()
                if busy { ProgressView().controlSize(.small) }
            }
            Text(guidance).fixedSize(horizontal: false, vertical: true)
            HStack {
                Button("Back up") { run("backup", label: "Reading and comparing two copies. Keep USB connected.") }
                    .help("Save the current firmware in Application Support.")
                Spacer()
                Button("Try Song Mode") {
                    run("try", input: tables, label: "Loading Song Mode. Keep USB connected.")
                }
                .buttonStyle(.borderedProminent)
                .disabled(tables.isEmpty)
                .help("Runs until USB power is removed.")
            }
            .disabled(reconnect || connection != .update)
            Text(message.isEmpty ? "This Mac preview leaves installed firmware unchanged." : message)
                .foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            if let saved {
                Button("Show in Finder") { NSWorkspace.shared.activateFileViewerSelecting([saved]) }
                    .buttonStyle(.link)
            }
        }
        .disabled(busy)
        .padding(26).frame(width: 474)
        .interactiveDismissDisabled(busy)
        .fileImporter(isPresented: $importing, allowedContentTypes: [.data]) { result in
            if case .success(let url) = result {
                run("import", input: url.path, label: "Checking the updater and both firmware images…")
            }
        }
        .task {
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

    func exportImage() {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = "song-mode.bin"
        guard panel.runModal() == .OK, let url = panel.url else { return }
        run("export", input: tables, label: "Verifying Song Mode…", destination: url)
    }

    func run(_ action: String, input: String = "", label: String, destination: URL? = nil) {
        guard !busy else { return }
        activity = label
        message = ""
        saved = nil
        Task {
            defer { activity = nil }
            do {
                let data = try await Task.detached { try Helper.run(action, input: input) }.value
                switch action {
                case "import":
                    guard data.count == 408 else { throw CocoaError(.fileReadCorruptFile) }
                    tables = data.base64EncodedString()
                case "export":
                    guard let destination, data.count == 9528 else { throw CocoaError(.fileReadCorruptFile) }
                    try data.write(to: destination, options: .atomic)
                    guard try Data(contentsOf: destination) == data else { throw CocoaError(.fileWriteUnknown) }
                    saved = destination
                    message = "Saved the verified application image. Permanent installation requires the Windows kit."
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
                    message = "Backup verified. Keep this copy private."
                default: break
                }
            } catch {
                if action == "backup" || action == "try" { reconnect = true }
                message = error.localizedDescription
            }
        }
    }
}
