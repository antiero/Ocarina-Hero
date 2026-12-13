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
        transmit([5] + values.map(UInt8.init))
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

    private func receive(_ data: [UInt8]) {
        for byte in data {
            if byte >= 248 { continue }
            if byte == 240 { bytes = [byte]; continue }
            if bytes.isEmpty { continue }
            if byte == 247 {
                defer { bytes = [] }
                guard bytes.count == 20, bytes.prefix(6).elementsEqual([240,125,79,72,3,3]) else { continue }
                let next = bytes[6..<18].map(Int.init)
                guard [0,1,2,4,5].contains(bytes[18]), bytes[19]<=15 else { continue }
                guard zip(next, Self.limits).allSatisfy({ $0 <= $1 }) else { continue }
                timeout?.cancel()
                storage = Int(bytes[18])
                remaining = Int(bytes[19])
                saving = false
                values = next
                status = ""
            } else if byte < 128 && bytes.count < 20 {
                bytes.append(byte)
            } else {
                bytes = []
            }
        }
    }
}
