import SwiftUI
import CoreMIDI

@MainActor @Observable
final class Synth {
    static let limits = [100,100,100,10,10,4,10,100,9,50,24,100]
    private var client: MIDIClientRef = 0
    private var input: MIDIPortRef = 0
    private var output: MIDIPortRef = 0
    private var destination: MIDIEndpointRef = 0
    private var session = UUID()
    private var bytes: [UInt8] = []
    private var timeout: Task<Void,Never>?
    var values: [Int] = []
    var status = ""
    var storage = 0
    var remaining = 0
    var saving = false

    var usbMask = 3
    var usbDirty = false
    var persistentUSB = false
    var supportsUSB: Bool { storage == 10 || persistentUSB }
    var canSaveUSB: Bool {
        persistentUSB && usbDirty && remaining > 0 && !saving && (storage == 1 || storage == 2)
    }

    var usbLabel: String {
        if saving { return "Saving…" }
        if storage == 0 { return "Storage unavailable" }
        if storage == 5 { return "Save unverified" }
        if !usbDirty { return "USB settings saved" }
        return remaining == 0 ? "Storage full" : "Save USB"
    }

    func saveUSB() {
        guard canSaveUSB else { return }
        saving = true
        send(9, usbMask, remaining)
    }

    func setOutput(_ index: Int, enabled: Bool) {
        guard supportsUSB, !saving, (0...1).contains(index) else { return }
        send(7, index, enabled ? 1 : 0)
    }

    static let thumbModes = ["Pitch Shift", "Extra L/R", "Octave Shift", "Disabled", "Patch Selector"]
    var supportsPatchSelector = false
    var availableThumbModes: Range<Int> {
        0..<(Self.thumbModes.count - (supportsPatchSelector ? 0 : 1))
    }
    var thumbMode: Int?

    func setThumbMode(_ mode: Int) {
        guard thumbMode != nil, !saving, availableThumbModes.contains(mode) else { return }
        send(10, 0, mode)
    }

    var hasOctaveSplit = false
    var octaveSplit = false
    var supportsSplit: Bool { hasOctaveSplit || storage == 8 || storage == 9 }
    var split: Bool { octaveSplit || storage == 9 }

    func setSplit(_ enabled: Bool) {
        guard supportsSplit, !saving else { return }
        send(6, 0, enabled ? 1 : 0)
    }

    var saveLabel: String {
        if saving { return "Saving…" }
        switch storage {
        case 1: return "Saved on Ocarina"
        case 2: return "Save to Ocarina"
        case 4: return "Storage full"
        case 5: return "Save unverified"
        default: return "Storage unavailable"
        }
    }

    func saveToOcarina() {
        guard !saving, storage == 2, values.count == 12 else { return }
        saving = true
        var payload = [UInt8(5)] + values.map(UInt8.init)
        if persistentUSB && hasOctaveSplit { payload.append(UInt8((split ? 1 : 0) + 2 * (thumbMode ?? 0))) }
        transmit(payload)
    }

    private func matches(_ port: MIDIEndpointRef) -> Bool {
        var text: Unmanaged<CFString>?
        MIDIObjectGetStringProperty(port, kMIDIPropertyDisplayName, &text)
        return text?.takeRetainedValue() as String? == "Ocarina USB-MIDI"
    }

    func close() {
        session = UUID()
        timeout?.cancel()
        if client != 0 { MIDIClientDispose(client) }
        client = 0
        destination = 0
        bytes = []
        values = []
        storage = 0
        remaining = 0
        usbMask = 3
        usbDirty = false
        persistentUSB = false
        thumbMode = nil
        supportsPatchSelector = false
        hasOctaveSplit = false
        octaveSplit = false
        saving = false
        status = ""
    }

    func connect() {
        close()
        let sources = (0..<MIDIGetNumberOfSources()).map(MIDIGetSource).filter(matches)
        let outputs = (0..<MIDIGetNumberOfDestinations()).map(MIDIGetDestination).filter(matches)
        guard sources.count == 1, outputs.count == 1 else {
            status = "Connect one Ocarina USB-MIDI."
            return
        }
        let activeSession = session
        let receive: MIDIReadBlock = { [weak self] list, _ in
            for packet in list.unsafeSequence() {
                let data = Array(packet.bytes())
                Task { @MainActor in
                    guard let self, self.session == activeSession else { return }
                    self.receive(data)
                }
            }
        }
        guard MIDIClientCreateWithBlock("Ocarina Synth" as CFString, &client, nil)==0,
              MIDIInputPortCreateWithBlock(client,"Read" as CFString,&input,receive)==0,
              MIDIOutputPortCreate(client,"Edit" as CFString,&output)==0,
              MIDIPortConnectSource(input,sources[0],nil)==0 else {
            close()
            status = "Couldn’t open the MIDI ports."
            return
        }
        destination = outputs[0]
        status = "Reading sound…"
        send(0)
        // Earlier firmware answers the first query and ignores the extension.
        send(0, 0, 1)
        send(0, 0, 2)
        send(0, 0, 3)
    }

    func send(_ command: UInt8, _ index: Int = 0, _ value: Int = 0) {
        transmit([command,UInt8(index),UInt8(value)])
    }

    func recall(_ patch: Patch) {
        guard patch.valid else { return }
        transmit([4] + patch.values.map(UInt8.init))
    }

    private func transmit(_ payload: [UInt8]) {
        guard destination != 0 else { return }
        let data: [UInt8] = [240,125,79,72,3] + payload + [247]
        var list = MIDIPacketList()
        let start = MIDIPacketListInit(&list)
        _ = MIDIPacketListAdd(&list,MemoryLayout<MIDIPacketList>.size,start,0,data.count,data)
        guard MIDISend(output,destination,&list)==0 else {
            close()
            status = "Reconnect the ocarina."
            return
        }
        timeout?.cancel()
        timeout = Task {
            try? await Task.sleep(for: .milliseconds(1600))
            if Task.isCancelled { return }
            let wasSaving = saving
            close()
            status = wasSaving ? "Save unconfirmed. Read sound before retrying." : "No reply. Try or install Synth 0.3.0."
        }
    }

    func receive(_ data: [UInt8]) {
        for byte in data {
            if byte >= 248 { continue }
            if byte == 240 { bytes = [byte]; continue }
            if bytes.isEmpty { continue }
            if byte == 247 {
                defer { bytes = [] }
                guard (20...21).contains(bytes.count), bytes.prefix(6).elementsEqual([240,125,79,72,3,3]) else { continue }
                let thumbDetail = bytes.count == 21 ? Int(bytes[20]) : nil
                if let thumbDetail, thumbDetail >= 16 { continue }
                let mode = thumbDetail.map { $0 & 7 }
                if let mode, !Self.thumbModes.indices.contains(mode) { continue }
                let next = bytes[6..<18].map(Int.init)
                let code = Int(bytes[18]), detail = Int(bytes[19])
                let persistent = (32...95).contains(code)
                let splitSupported = (persistent || code == 10) && detail & 32 != 0
                let slots = splitSupported ? detail & 31 : detail
                if persistent {
                    guard [0,1,2,4,5].contains(code & 7), slots <= 16 else { continue }
                } else {
                    guard [0,1,2,4,5,8,9,10].contains(code), slots <= (code == 10 ? 3 : 15) else { continue }
                }
                guard zip(next, Self.limits).allSatisfy({ $0 <= $1 }) else { continue }
                timeout?.cancel()
                persistentUSB = persistent
                thumbMode = mode
                supportsPatchSelector = (thumbDetail ?? 0) & 8 != 0
                hasOctaveSplit = splitSupported
                octaveSplit = splitSupported && detail & 64 != 0
                usbDirty = persistent && code >= 64
                usbMask = persistent ? (code >> 3) & 3 : (code == 10 ? slots : 3)
                storage = persistent ? code & 7 : code
                remaining = code == 10 ? 0 : slots
                saving = false
                values = next
                status = ""
            } else if byte < 128 && bytes.count < 21 {
                bytes.append(byte)
            } else {
                bytes = []
            }
        }
    }
}
