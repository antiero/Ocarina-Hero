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

    @State private var studio = false
    @State private var tab = 0
    private let sections = ["Tone","Envelope","Vibrato","Tuning"]
    private let groups = [[5,0,1,2],[3,6,7,4],[8,9],[10,11]]

    private func rows(_ indices: [Int]) -> some View {
        ForEach(indices, id: \.self) { i in
            if i == 5 {
                HStack {
                    Text("Waveform")
                    Spacer()
                    Picker("Waveform",selection: Binding(get: {
                        values[5]
                    },set: { synth.send(1,5,$0) })) {
                        ForEach(waves.indices,id: \.self) { Text(waves[$0]).tag($0) }
                    }.labelsHidden().frame(width: 120)
                }.frame(height: 39)
            } else {
                VStack(spacing: 1) {
                    HStack {
                        Text(labels[i])
                        Spacer()
                        Text(display(i,values[i])).monospacedDigit().foregroundStyle(studioGold)
                    }
                    Slider(value: Binding(get: {
                        Double(values[i])
                    },set: { synth.send(1,i,Int($0.rounded())) }), in: 0...Double(Synth.limits[i]))
                        .accessibilityLabel(labels[i])
                        .accessibilityValue(display(i,values[i]))
                }.frame(height: 39)
                .disabled((i==1 || i==2) && values[5] != 0)
                .opacity((i==1 || i==2) && values[5] != 0 ? 0.4 : 1)
            }
        }
    }

    @ViewBuilder private func bank(_ title: String, _ patches: [Patch]) -> some View {
        Text(title.uppercased()).font(.caption.bold()).tracking(1.5).foregroundStyle(studioGold)
            .padding(.top, 10).padding(.bottom, 4)
        ForEach(patches, id: \.name) { patch in
            Button {
                synth.recall(patch)
            } label: {
                Text(patch.name).lineLimit(1).padding(.horizontal, 12).frame(maxWidth: .infinity, minHeight: 32, alignment: .leading)
                    .background(studioGold.opacity(current == patch ? 0.19 : 0), in: .rect(cornerRadius: 7))
                    .contentShape(Rectangle())
            }.buttonStyle(.plain).help(patch.name)
            .accessibilityAddTraits(current == patch ? .isSelected : [])
        }
    }

    private var sidebar: some View {
        VStack(spacing: 12) {
            InstrumentMark().frame(width: 132,height: 80)
            ScrollView {
                VStack(alignment: .leading, spacing: 4) {
                    bank("Factory presets",Patch.factory)
                    if !saved.isEmpty { bank("My sounds",saved) }
                }
            }
            Button("Import preset…",systemImage:"plus",action:load).buttonStyle(.plain)
        }.padding(18).frame(width:215).background(.black.opacity(0.16))
    }

    private var controls: some View {
        HStack(alignment:.top, spacing:24) {
            if studio {
                ForEach(0..<3,id: \.self) { index in
                    VStack(alignment:.leading,spacing:13) {
                        Text(index == 2 ? "Pitch & vibrato" : sections[index])
                            .font(.custom("Georgia",size:19)).foregroundStyle(studioGold)
                        rows(index == 2 ? groups[2]+groups[3] : groups[index])
                    }.frame(maxWidth:.infinity)
                    if index != 2 { Divider() }
                }
            } else {
                VStack(spacing: 12) {
                    Picker("Parameters",selection:$tab) {
                        ForEach(sections.indices,id: \.self) { Text(sections[$0]).tag($0) }
                    }.pickerStyle(.segmented).labelsHidden()
                    rows(groups[tab])
                }
            }
        }.frame(height:242,alignment:.top)
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 0) {
                if !studio { sidebar; Divider() }
                VStack(spacing: 18) {
                    HStack {
                        Text(current?.name ?? "Custom").font(.custom("Georgia-Bold",size:29)).lineLimit(1)
                        Spacer()
                        Button(studio ? "Library" : "Studio",systemImage: studio ? "sidebar.left" : "arrow.up.left.and.arrow.down.right") {
                            studio.toggle()
                        }.help(studio ? "Show preset library" : "Show all twelve controls")
                        Button { export() } label: { Image(systemName:"square.and.arrow.up") }
                            .accessibilityLabel("Export preset").help("Export preset")
                    }
                    SoundGraph(values:values)
                    controls
                }.padding(.horizontal,30).frame(maxWidth:.infinity)
            }
            Divider()
            HStack {
                Button("Reset sound") { synth.send(2) }.help("Restore the default live sound")
                Spacer()
                Button("Save preset…") { name = ""; naming = true }
                Button(synth.saveLabel) { synth.saveToOcarina() }
                    .disabled(synth.storage != 2 || synth.saving)
                    .buttonStyle(.borderedProminent)
                    .help("Save for next startup. \(synth.remaining) saves left. Keep USB connected.")
            }.controlSize(.large).padding(.horizontal,24).padding(.vertical,16)
        }
        .alert("Save preset",isPresented:$naming) {
            TextField("Name",text:$name)
            Button("Cancel",role:.cancel) {}
            Button("Save") { store(Patch(name:name,values:values)) }
        } message: { Text("A matching name replaces your saved preset on this Mac.") }
        .alert("Couldn’t save or read the preset.",isPresented:$problem) { Button("OK") {} }
    }
}
