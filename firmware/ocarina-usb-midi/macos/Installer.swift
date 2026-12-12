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
        Window("Ocarina MIDI", id: "main") { Setup() }
            .windowResizability(.contentSize)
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
                Text("Select HORI 0.77. The app reads the EXE without running it.").fixedSize(horizontal: false, vertical: true)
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
            if !tables.isEmpty {
                HStack {
                    Button("Restore HORI 0.77…") { confirm("restore") }.disabled(currentPrefix != installImage)
                    Spacer()
                    Button("Install Song Mode…") { confirm("install") }.disabled(currentPrefix != stockImage)
                }
                .disabled(backup == nil || reconnect || connection != .update)
            }
            if backup != nil && !tables.isEmpty && currentPrefix != installImage && currentPrefix != stockImage {
                Text("Unsupported layout. Use the official Windows updater to return to HORI 0.77.").fixedSize(horizontal: false, vertical: true)
            }
            Text(message.isEmpty ? (backup == nil ? "Back up before making permanent changes." : "Try Song Mode lasts until unplugged.") : message)
                .foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            if let saved {
                Button("Show in Finder") { NSWorkspace.shared.activateFileViewerSelecting([saved]) }
                    .buttonStyle(.link)
            }
        }
        .disabled(busy)
        .padding(26).frame(width: 474)
        .interactiveDismissDisabled(busy)
        .alert(pending == "install" ? "Install Song Mode permanently?" : "Restore HORI 0.77?", isPresented: $confirming) {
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
        currentPrefix = bytes.subdata(in: 8192..<20480)
        message = "Recent backup found. The app will compare it with the device before writing."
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
        run("export", input: tables, label: "Verifying Song Mode…", destination: url)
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
                    guard data.count == 408 + 2 * 12288 else { throw CocoaError(.fileReadCorruptFile) }
                    tables = data.prefix(408).base64EncodedString()
                    installImage = data.subdata(in: 408..<(408+12288))
                    stockImage = data.suffix(12288)
                case "install", "restore":
                    reconnect = true
                    backup = nil
                    guard data.count == 64 else { throw CocoaError(.fileReadCorruptFile) }
                    let name = action == "install" ? "Song Mode" : "HORI 0.77"
                    message = "\(name) verified on flash. Reconnect normally without PLAY to test startup."
                case "export":
                    guard let destination, data.count == 9528 else { throw CocoaError(.fileReadCorruptFile) }
                    try data.write(to: destination, options: .atomic)
                    guard try Data(contentsOf: destination) == data else { throw CocoaError(.fileWriteUnknown) }
                    saved = destination
                    message = "Saved the verified application image. Use this export only with the Windows kit."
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
                    currentPrefix = data.subdata(in: 8192..<20480)
                    backup = url
                    message = "Backup verified. Keep this copy private."
                default: break
                }
            } catch {
                if ["backup", "try", "install", "restore"].contains(action) { reconnect = true }
                if Lifecycle.writing { backup = nil }
                message = error.localizedDescription
            }
        }
    }
}
