import SwiftUI
import UniformTypeIdentifiers

struct Patch: Codable, Equatable {
    let name: String
    let values: [Int]

    @MainActor var valid: Bool {
        !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && name.utf16.count <= 48 &&
        values.count == Synth.limits.count &&
        zip(values, Synth.limits).allSatisfy { (0...$1).contains($0) }
    }

    static func read(_ data: Data) -> [Patch] {
        (try? JSONDecoder().decode([Patch].self, from: data)) ?? []
    }

    static let factory: [Patch] = {
        guard let url = Bundle.main.url(forResource: "synth-presets", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return [] }
        return read(data)
    }()
}

struct SoundPanel: View {
    let synth: Synth
    // SwiftUI can redraw outgoing controls after close() clears the live sound.
    let values: [Int]

    init?(synth: Synth) {
        let snapshot = synth.values
        guard snapshot.count == Synth.limits.count else { return nil }
        self.synth = synth
        values = snapshot
    }

    @AppStorage("oh.synth.v2") private var library = Data()
    @State private var naming = false
    @State private var name = ""
    @State private var problem = false
    private let labels = ["Volume","2nd harmonic","3rd harmonic","Attack","Release","Waveform",
                          "Decay","Sustain","Vibrato rate","Depth","Transpose","Fine tune"]
    private let waves = ["Blend","Sine","Triangle","Square","Saw"]
    private var saved: [Patch] { Patch.read(library).filter { $0.valid } }
    private var current: Patch? { (saved + Patch.factory).first { $0.values == values } }

    private func store(_ patch: Patch) {
        guard patch.valid else { problem = true; return }
        let list = [patch] + saved.filter { $0.name != patch.name }
        do {
            library = try JSONEncoder().encode(list)
            synth.recall(patch)
        } catch { problem = true }
    }

    private func load() {
        let dialog = NSOpenPanel()
        dialog.allowedContentTypes = [.json]
        guard dialog.runModal() == .OK, let url = dialog.url else { return }
        do {
            let data = try Data(contentsOf: url)
            store(try JSONDecoder().decode(Patch.self, from: data))
        } catch { problem = true }
    }

    private func export() {
        let patch = current ?? Patch(name: "My sound", values: values)
        let dialog = NSSavePanel()
        dialog.allowedContentTypes = [.json]
        dialog.nameFieldStringValue = "Ocarina sound.json"
        guard dialog.runModal() == .OK, let url = dialog.url else { return }
        do { try JSONEncoder().encode(patch).write(to: url, options: .atomic) }
        catch { problem = true }
    }

    private func display(_ i: Int, _ v: Int) -> String {
        switch i {
        case 3,4,6: return "\(1 << v) ms"
        case 8: return "\(v+1) Hz"
        case 9: return "\(v) ct"
        case 10: return "\(v-12) st"
        case 11: return "\(v-50) ct"
        default: return "\(v)%"
        }
    }

    private let groups = [[5,0,1,2],[3,6,7,4],[8,9,10,11]]

    private func control(_ index: Int) -> some View {
        Group {
            if index == 5 {
                VStack(spacing: 5) {
                    Text("Waveform").font(.callout)
                    Picker("Waveform", selection: Binding(
                        get: { values[5] }, set: { synth.send(1, 5, $0) }
                    )) {
                        ForEach(waves.indices, id: \.self) { Text(waves[$0]).tag($0) }
                    }.labelsHidden()
                }.frame(maxHeight: .infinity, alignment: .center)
            } else {
                let harmonicUnavailable = (index == 1 || index == 2) && values[5] != 0
                SynthKnob(
                    title: labels[index], reading: display(index, values[index]),
                    value: values[index], limit: Synth.limits[index],
                    adjust: { synth.send(1, index, $0) }
                )
                .disabled(harmonicUnavailable)
                .opacity(harmonicUnavailable ? 0.4 : 1)
            }
        }.frame(maxWidth: .infinity)
    }

    private func preview(_ patch: Patch) -> some View {
        Canvas { ctx, size in
            let height = size.height/2 - 1
            var line = Path()
            for j in 0...320 {
                let f = Double(j)/320
                let t = f * Double([3,8,5,2,3,4][Patch.factory.firstIndex(of: patch) ?? 0])
                let phase = t * 2 * Double.pi
                let sample: Double
                switch patch.values[5] {
                case 2: sample = asin(sin(phase)) * 2 / .pi
                case 3: sample = sin(phase) >= 0 ? 0.78 : -0.78
                case 4: sample = 1 - 2 * (t - floor(t))
                default: sample = sin(phase)
                }
                let gain = patch.values[7] < 20 ? exp(-4*f) : 0.82
                let pt = CGPoint(x: f*size.width, y: size.height/2-height*gain*sample)
                if j == 0 { line.move(to: pt) } else { line.addLine(to: pt) }
            }
            ctx.stroke(line, with: .color(studioGold),lineWidth: 1.55)
        }.frame(height: 17).padding(.horizontal,10).accessibilityHidden(true)
    }

    private var factory: some View {
        HStack(spacing: 9) {
            ForEach(Patch.factory,id: \.name) { patch in
                let active = patch.values == values
                Button {
                    synth.recall(patch)
                } label: {
                    VStack(spacing: 4) {
                        preview(patch)
                        Text(patch.name.capitalized).font(.system(size:12,weight: active ? .semibold : .medium))
                            .lineLimit(1)
                            .foregroundStyle(active ? studioGold : .white)
                    }.frame(maxWidth:.infinity,minHeight:49)
                    .background(active ? studioGold.opacity(0.15) : Color.white.opacity(0.04), in: .rect(cornerRadius:10))
                    .overlay { RoundedRectangle(cornerRadius:10).stroke(active ? studioGold : .white.opacity(0.16)) }
                    .contentShape(Rectangle())
                }.buttonStyle(.plain).accessibilityAddTraits(active ? .isSelected : [])
            }
        }
    }

    private var controls: some View {
        HStack(alignment: .top, spacing: 16) {
            ForEach(groups.indices, id: \.self) { index in
                VStack(alignment: .leading, spacing: 8) {
                    Label(
                        ["Tone", "Envelope", "Pitch & Vibrato"][index],
                        systemImage: ["waveform", "chart.xyaxis.line", "waveform.path"][index]
                    ).font(.system(size: 15, weight: .semibold))
                    Grid(horizontalSpacing: 8, verticalSpacing: 5) {
                        GridRow {
                            control(groups[index][0])
                            control(groups[index][1])
                        }
                        GridRow {
                            control(groups[index][2])
                            control(groups[index][3])
                        }
                    }
                }.frame(maxWidth: .infinity)
                if index != groups.indices.last { Divider() }
            }
        }.fixedSize(horizontal: false, vertical: true)
    }

    var body: some View {
        VStack(spacing: 0) {
            VStack(spacing: 10) {
                HStack(spacing: 14) {
                    factory
                    if synth.thumbMode != nil {
                        VStack(spacing: 3) {
                            Text("Thumb pads").font(.caption)
                            Picker("Thumb pads", selection: Binding(
                                get: { synth.thumbMode ?? 0 }, set: { synth.setThumbMode($0) }
                            )) {
                                ForEach(synth.availableThumbModes, id: \.self) { mode in
                                    Text(Synth.thumbModes[mode]).tag(mode)
                                }
                            }.labelsHidden()
                                .help("In Patch Selector, left steps back and right steps forward through factory patches.")
                        }.frame(width: 138)
                    }
                }
                SoundGraph(values: values)
                controls
            }.padding(.horizontal, 22).padding(.vertical, 10)
            Divider()
            HStack(spacing: 12) {
                Button("Reset",systemImage:"arrow.counterclockwise") { synth.send(2) }
                    .help("Restore the default live sound")
                Button("Save Preset…",systemImage:"square.and.arrow.down") { name = ""; naming = true }
                Menu {
                    ForEach(saved,id: \.name) { patch in
                        Button(patch.name) { synth.recall(patch) }
                    }
                    Divider()
                    Button("Import…",action:load)
                    Button("Export…",action:export)
                } label: { Label("My Presets",systemImage:"folder") }.fixedSize()
                Spacer()
                if synth.hasOctaveSplit {
                    Toggle("Octave Split", isOn: Binding(get: { synth.split }, set: { synth.setSplit($0) }))
                        .toggleStyle(.switch)
                        .controlSize(.small)
                        .help("Lower the five left pads by one octave in Free Play.")
                        .accessibilityHint("Lowers the five left pads by one octave in Free Play.")
                        .padding(.trailing, 12)
                }
                if synth.storage == 8 || synth.storage == 9 || synth.storage == 10 {
                    Label("RAM only",systemImage:"memorychip").foregroundStyle(.secondary)
                        .help("Device writes are disabled. Save Preset keeps a copy on this Mac.")
                } else {
                    Button(synth.saveLabel) { synth.saveToOcarina() }
                        .disabled(synth.storage != 2 || synth.saving)
                        .buttonStyle(.borderedProminent)
                        .help("Save for next startup. \(synth.remaining) saves left. Keep USB connected.")
                }
            }.controlSize(.large).padding(.horizontal,22).padding(.vertical,13)
        }
        .alert("Save preset",isPresented:$naming) {
            TextField("Name",text:$name)
            Button("Cancel",role:.cancel) {}
            Button("Save") { store(Patch(name:name,values:values)) }
        } message: { Text("A matching name replaces your saved preset on this Mac.") }
        .alert("Couldn’t save or read the preset.",isPresented:$problem) { Button("OK") {} }
    }
}

private struct SynthKnob: View {
    let title: String
    let reading: String
    let value: Int
    let limit: Int
    let adjust: (Int) -> Void

    @Environment(\.isEnabled) private var enabled
    @State private var dragStart: Int?
    @FocusState private var focused: Bool

    private var fraction: Double { Double(value) / Double(limit) }

    private func set(_ proposed: Int) {
        let next = min(limit, max(0, proposed))
        if enabled && next != value { adjust(next) }
    }

    var body: some View {
        VStack(spacing: 2) {
            ZStack {
                Circle().trim(from: 0, to: 0.75)
                    .stroke(.white.opacity(0.18), style: StrokeStyle(lineWidth: 2, lineCap: .round))
                    .rotationEffect(.degrees(135))
                Circle().trim(from: 0, to: 0.75 * fraction)
                    .stroke(studioGold, style: StrokeStyle(lineWidth: 2, lineCap: .round))
                    .rotationEffect(.degrees(135))
                Circle()
                    .fill(.linearGradient(colors: [.white.opacity(0.15), .black.opacity(0.34)],
                                          startPoint: .top, endPoint: .bottom))
                    .overlay { Circle().strokeBorder(.white.opacity(0.18)) }
                    .padding(5)
                Capsule().fill(studioGold).frame(width: 2, height: 8)
                    .offset(y: -11)
                    .rotationEffect(.degrees(-135 + 270 * fraction))
            }
            .frame(width: 40, height: 40)
            .contentShape(Rectangle())
            .gesture(DragGesture(minimumDistance: 2)
                .onChanged { drag in
                    focused = true
                    if dragStart == nil { dragStart = value }
                    if let dragStart {
                        let delta = (drag.translation.width - drag.translation.height) * Double(limit) / 120
                        set(dragStart + Int(delta.rounded()))
                    }
                }
                .onEnded { _ in dragStart = nil })
            Text(title).font(.callout).lineLimit(1)
            Text(reading).font(.caption.monospacedDigit()).foregroundStyle(studioGold)
        }
        .focusable()
        .focused($focused)
        .onKeyPress(keys: [.upArrow, .rightArrow, .downArrow, .leftArrow]) { press in
            set(value + (press.key == .upArrow || press.key == .rightArrow ? 1 : -1))
            return .handled
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(title)
        .accessibilityValue(reading)
        .accessibilityAdjustableAction { direction in
            switch direction {
            case .increment: set(value + 1)
            case .decrement: set(value - 1)
            @unknown default: break
            }
        }
        .help("Drag up or right to increase. Use the arrow keys when focused.")
    }
}

struct USBSettings: View {
    let synth: Synth

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            output("USB MIDI", 0, "Send notes. Sound editing stays connected.")
            output("USB Audio", 1, "Send audio to USB. The speaker stays on.")
            if synth.persistentUSB {
                Divider()
                Button(synth.usbLabel) { synth.saveUSB() }
                    .buttonStyle(.borderedProminent)
                    .disabled(!synth.canSaveUSB)
                    .help("Save both switches without changing the startup sound. Shares the remaining \(synth.remaining) saves with sound presets.")
            } else {
                Label("RAM only", systemImage: "memorychip").foregroundStyle(.secondary)
            }
        }
        .toggleStyle(.switch)
        .disabled(synth.saving)
        .frame(width: 210)
        .padding(18)
    }

    private func output(_ title: String, _ index: Int, _ hint: String) -> some View {
        Toggle(title, isOn: Binding(
            get: { synth.usbMask & (1 << index) != 0 },
            set: { synth.setOutput(index, enabled: $0) }
        )).help(hint).accessibilityHint(hint)
    }
}
