// Compile with trial/Synth.swift. Never connect to CoreMIDI in this test.
import Foundation

struct Patch {
    let values: [Int]
    var valid: Bool { false }
}

@main struct USBSettingsTest {
    @MainActor static func main() {
        let model = Synth()
        func reply(_ code: UInt8, _ slots: UInt8, _ mode: UInt8? = nil) {
            model.receive([240,125,79,72,3,3,100,8,0,4,4,0,6,100,4,0,12,50])
            model.receive([code,slots] + (mode.map { [$0] } ?? []) + [247])
        }
        reply(10,2)
        precondition(model.usbMask == 2 && !model.canSaveUSB && !model.persistentUSB)
        for mask in 0...3 {
            reply(UInt8(65 + 8*mask),16)
            precondition(model.usbMask == mask && model.canSaveUSB && model.storage == 1)
            reply(UInt8(34 + 8*mask),15)
            precondition(model.usbMask == mask && !model.usbDirty && model.storage == 2)
        }
        reply(42,112)
        precondition(model.persistentUSB && model.supportsSplit && model.split && model.storage == 2 && model.remaining == 16)
        reply(41,47)
        precondition(model.supportsSplit && !model.split && model.remaining == 15)
        reply(10,98)
        precondition(model.supportsSplit && model.split && model.usbMask == 2 && model.remaining == 0)
        for mode in UInt8(0)...3 {
            reply(10,98,mode)
            precondition(model.thumbMode == Int(mode) && model.split && model.usbMask == 2)
        }
        precondition(!model.availableThumbModes.contains(4))
        reply(10,98,8)
        precondition(model.thumbMode == 0 && model.availableThumbModes.contains(4))
        reply(10,98,12)
        precondition(model.thumbMode == 4 && model.supportsPatchSelector)
        reply(10,98,13)
        precondition(model.thumbMode == 4)
        reply(65,0)
        precondition(model.thumbMode == nil)
        precondition(!model.canSaveUSB && model.usbLabel == "Storage full")
        reply(69,0)
        precondition(!model.canSaveUSB && model.usbLabel == "Save unverified")
        reply(65,17)
        precondition(model.storage == 5)
        reply(2,9)
        precondition(!model.supportsUSB && model.storage == 2 && model.remaining == 9)
        model.close()
        precondition(!model.supportsUSB && !model.usbDirty && !model.supportsSplit)
        print("Companion USB replies and save states passed")
    }
}
