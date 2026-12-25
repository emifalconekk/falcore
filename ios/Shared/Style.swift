import SwiftUI

extension Color {
    static let panelBlue = Color(red: 0.04, green: 0.52, blue: 1)
    static let panelCyan = Color(red: 0.39, green: 0.82, blue: 1)
    static let panelGreen = Color(red: 0.19, green: 0.82, blue: 0.35)
    static let panelYellow = Color(red: 1, green: 0.84, blue: 0.04)
    static let panelOrange = Color(red: 1, green: 0.62, blue: 0.04)
    static let panelRed = Color(red: 1, green: 0.27, blue: 0.23)
    static let panelPurple = Color(red: 0.75, green: 0.35, blue: 0.95)
    static let panelText = Color(red: 0.96, green: 0.96, blue: 0.97)
    static let panelText2 = Color(red: 0.92, green: 0.92, blue: 0.96).opacity(0.72)
    static let panelTrack = Color.white.opacity(0.12)

    static func sleep(_ score: Double) -> Color {
        score >= 80 ? .panelGreen : score >= 60 ? .panelOrange : .panelRed
    }

    static func battery(_ value: Double) -> Color {
        value > 50 ? .panelCyan : value > 25 ? .panelOrange : .panelRed
    }
}

extension Today.Kind {
    var color: Color {
        switch self {
        case .easy: .panelGreen
        case .quality, .test: .panelOrange
        case .long: .panelBlue
        }
    }
}

/// The panel's black with its blue glow.
struct PanelBackground: View {
    var body: some View {
        ZStack {
            Color.black
            RadialGradient(colors: [Color(red: 0.04, green: 0.31, blue: 0.84).opacity(0.42), .clear], center: .topLeading, startRadius: 0, endRadius: 230)
            RadialGradient(colors: [Color(red: 0.36, green: 0.13, blue: 0.71).opacity(0.28), .clear], center: .bottomTrailing, startRadius: 0, endRadius: 210)
        }
    }
}

struct Kicker: View {
    let text: String
    let symbol: String
    var color = Color.panelText2

    var body: some View {
        Label(text, systemImage: symbol)
            .font(.system(size: 11, weight: .bold))
            .textCase(.uppercase)
            .kerning(0.4)
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .foregroundStyle(color)
    }
}

struct Tag: View {
    let text: String
    let color: Color

    var body: some View {
        Text(text)
            .font(.system(size: 11, weight: .bold))
            .lineLimit(1)
            .foregroundStyle(color)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(color.opacity(0.18), in: .capsule)
    }
}

/// A number inside an open ring that fills from the lower left.
struct Dial: View {
    let share: Double
    let color: Color
    let value: String
    var caption: String?
    var line: CGFloat = 10

    private static let sweep = 0.75

    var body: some View {
        ZStack {
            Circle().trim(from: 0, to: Self.sweep).stroke(Color.panelTrack, style: StrokeStyle(lineWidth: line, lineCap: .round)).rotationEffect(.degrees(135))
            if share > 0 {
                Circle().trim(from: 0, to: Self.sweep * min(share, 1)).stroke(color, style: StrokeStyle(lineWidth: line, lineCap: .round)).rotationEffect(.degrees(135))
            }
            VStack(spacing: 0) {
                Text(value).font(.system(size: 26, weight: .heavy)).monospacedDigit().foregroundStyle(Color.panelText)
                if let caption {
                    Text(caption).font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.panelText2)
                }
            }
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            .padding(line + 4)
        }
        .padding(line / 2)
        .aspectRatio(1, contentMode: .fit)
    }
}

/// Your last nights against the normal range, with the latest one marked.
struct RangeChart: View {
    let values: [Double]
    let range: [Double]
    let color: Color

    var body: some View {
        GeometryReader { box in
            let low = min(values.min() ?? 0, range.first ?? .infinity) - 3
            let high = max(values.max() ?? 1, range.last ?? -.infinity) + 3
            let y = { (value: Double) in box.size.height * (1 - (value - low) / (high - low)) }
            let x = { (index: Int) in (box.size.width - 8) * CGFloat(index) / CGFloat(max(values.count - 1, 1)) + 4 }
            if range.count == 2 {
                RoundedRectangle(cornerRadius: 4)
                    .fill(color.opacity(0.16))
                    .frame(height: y(range[0]) - y(range[1]))
                    .offset(y: y(range[1]))
            }
            Path { path in
                for (index, value) in values.enumerated() {
                    let point = CGPoint(x: x(index), y: y(value))
                    if index == 0 { path.move(to: point) } else { path.addLine(to: point) }
                }
            }
            .stroke(color, style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
            if let last = values.last {
                Circle().fill(color).frame(width: 8, height: 8).position(x: x(values.count - 1), y: y(last))
            }
        }
    }
}

struct Metric: View {
    let name: String
    let value: String
    var unit: String?
    var note: String?
    var color = Color.panelText2

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(name).font(.system(size: 11, weight: .bold)).foregroundStyle(Color.panelText2)
            HStack(alignment: .firstTextBaseline, spacing: 2) {
                Text(value).font(.system(size: 22, weight: .heavy)).monospacedDigit().foregroundStyle(Color.panelText)
                if let unit { Text(unit).font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.panelText2) }
            }
            if let note { Text(note).font(.system(size: 11, weight: .semibold)).foregroundStyle(color) }
        }
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
