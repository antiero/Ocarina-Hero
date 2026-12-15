import SwiftUI

let studioGold = Color(red: 0.92, green: 0.77, blue: 0.41)

struct InstrumentMark: View {
    var body: some View {
        Canvas { ctx, size in
            ctx.scaleBy(x: size.width/140, y: size.height/84)
            var mouth = Path()
            mouth.addLines([CGPoint(x:30,y:56), CGPoint(x:38,y:80), CGPoint(x:54,y:80), CGPoint(x:60,y:54)])
            ctx.fill(mouth, with: .linearGradient(Gradient(colors: [.gray, .white, .gray]),
                                                  startPoint: CGPoint(x:34,y:0), endPoint: CGPoint(x:58,y:0)))
            var shape = Path()
            shape.move(to: CGPoint(x:8,y:34))
            shape.addCurve(to: CGPoint(x:70,y:8), control1: CGPoint(x:8,y:12), control2: CGPoint(x:40,y:6))
            shape.addCurve(to: CGPoint(x:134,y:30), control1: CGPoint(x:100,y:10), control2: CGPoint(x:128,y:18))
            shape.addCurve(to: CGPoint(x:70,y:58), control1: CGPoint(x:128,y:40), control2: CGPoint(x:100,y:52))
            shape.addCurve(to: CGPoint(x:8,y:34), control1: CGPoint(x:40,y:62), control2: CGPoint(x:8,y:56))
            let colors = [Color(red:0.42,green:0.62,blue:1), Color(red:0.12,green:0.31,blue:0.82),
                          Color(red:0.04,green:0.12,blue:0.42)]
            ctx.fill(shape, with: .linearGradient(Gradient(colors: colors), startPoint: .zero, endPoint: CGPoint(x:0,y:60)))
            let holes: [(CGFloat,CGFloat,CGFloat)] = [(24,30,6),(40,26,6),(56,22,6),(69,15,3),(42,40,4),
                                                     (80,44,5),(81,29,4),(92,38,5),(104,33,5),(116,28,5)]
            for (x,y,r) in holes {
                let hole = Path(ellipseIn: CGRect(x:x-r,y:y-r,width:r*2,height:r*2))
                ctx.fill(hole, with: .color(Color(red:0.03,green:0.08,blue:0.21)))
                ctx.stroke(hole, with: .color(.white.opacity(0.5)), lineWidth: 0.6)
            }
        }.accessibilityHidden(true)
    }
}

struct SoundGraph: View {
    let values: [Int]

    private func wave(_ t: Double) -> Double {
        let p = t * 2 * Double.pi
        switch values[5] {
        case 1: return sin(p)
        case 2: return asin(sin(p))*2 / .pi
        case 3: return sin(p) >= 0 ? 1 : -1
        case 4: return 1 - 2 * (t - floor(t))
        default:
            let a = Double(values[1]), b = Double(values[2])
            let fundamental = 128 - floor(max(0,a+b-8)/2)
            return (fundamental*sin(p)+a*sin(2*p)+b*sin(3*p))/128
        }
    }

    var body: some View {
        Canvas { ctx, size in
            guard size.width > 1, size.height > 50 else { return }
            let w = size.width, mid = (size.height-38)/2
            for x in stride(from: 0.0, to: w, by: 20) {
                for y in stride(from: 10.0, to: mid*2, by: 20) {
                    ctx.fill(Path(ellipseIn: CGRect(x:x,y:y,width:1.4,height:1.4)),with:.color(.white.opacity(0.16)))
                }
            }
            let weights = [values[3]+4,values[6]+4,10,values[4]+4]
            let total = Double(weights.reduce(0,+))
            let xs = (0...4).map { w * Double(weights.prefix($0).reduce(0,+))/total }
            let sustain = Double(values[7])/100
            let ys = [0,1,sustain,sustain,0]
            let samples = (0..<1024).map { wave(Double($0)/1024) }
            let gain = (mid-7) * Double(values[0])/100 / max(1,samples.map { abs($0) }.max() ?? 1)
            var trace = Path()
            for i in 0..<4 {
                let x = xs[i], width = xs[i+1]-x
                let rect = CGRect(x:x,y:0,width:width,height:mid*2)
                ctx.fill(Path(rect), with: .color(studioGold.opacity(i%2 == 0 ? 0.055 : 0.015)))
                let title = ["Attack","Decay","Sustain","Release"][i]
                ctx.draw(Text(title).font(.caption).foregroundColor(studioGold), at: CGPoint(x:rect.midX,y:mid*2+10))
                let reading = ["\(1 << values[3]) ms","\(1 << values[6]) ms","\(values[7])%","\(1 << values[4]) ms"][i]
                ctx.draw(Text(reading).font(.callout.bold()).foregroundColor(studioGold),at:CGPoint(x:rect.midX,y:mid*2+27))
                ctx.fill(Path(ellipseIn:CGRect(x:x-3.5,y:mid-ys[i]*(mid-7)-3.5,width:7,height:7)),with:.color(studioGold))
                for sign in [-1.0,1.0] {
                    var edge = Path()
                    edge.move(to: CGPoint(x:x,y:mid+sign*ys[i]*(mid-7)))
                    edge.addLine(to: CGPoint(x:xs[i+1],y:mid+sign*ys[i+1]*(mid-7)))
                    ctx.stroke(edge, with: .color(studioGold.opacity(sign < 0 ? 0.95 : 0.35)), lineWidth: 1)
                }
                let count = max(1,Int(width*3))
                for j in 0...count {
                    let t = Double(j)/Double(count)
                    let px = x + t*width
                    let amp = ys[i]+t*(ys[i+1]-ys[i])
                    let sample = samples[Int(px*26/w*1024)%1024]
                    let point = CGPoint(x:px,y:mid-amp*sample*gain)
                    if i == 0 && j == 0 { trace.move(to:point) } else { trace.addLine(to:point) }
                }
            }
            ctx.stroke(trace, with: .color(studioGold.opacity(0.8)), lineWidth: 1.2)
        }
        .frame(minHeight: 62, idealHeight: 148, maxHeight: 174).background(.black.opacity(0.22), in: .rect(cornerRadius: 10))
        .overlay { RoundedRectangle(cornerRadius: 10).stroke(.white.opacity(0.12)) }
        .help("Illustration with compressed timing. Attack rises to the peak, decay settles to sustain, release fades after you lift.")
        .accessibilityElement().accessibilityLabel("Amplitude envelope")
        .accessibilityValue("Attack \(1 << values[3]) ms, decay \(1 << values[6]) ms, sustain \(values[7]) percent, release \(1 << values[4]) ms")
    }
}

struct HeroWordmark: View {
    private static let artwork = Bundle.main.url(forResource:"wordmark",withExtension:"png")
        .flatMap { NSImage(contentsOf:$0) }

    var body: some View {
        Group {
            if let artwork = Self.artwork {
                Image(nsImage:artwork).resizable().scaledToFit()
            } else {
                Text("OCARINA HERO").font(.custom("Georgia-Bold",size:17)).tracking(1.2)
                    .foregroundStyle(studioGold)
            }
        }.frame(width:176,height:24).accessibilityLabel("Ocarina Hero")
    }
}
