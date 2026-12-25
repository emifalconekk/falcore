import SwiftUI
import WidgetKit

/// Lock-screen widgets. iOS draws them in one color, so they carry no color of their own.
@MainActor private func lockWidget<Content: View>(
    _ kind: String, name: String, about: String, family: WidgetFamily, @ViewBuilder content: @escaping @Sendable (Today?) -> Content
) -> some WidgetConfiguration {
    StaticConfiguration(kind: "falcore.lock.\(kind)", provider: Provider()) { entry in
        Group {
            // Yesterday's numbers have no room for a warning here, so they are not shown.
            if case .ready(let today) = entry.snapshot, today == .sample || today.date == Day.today() { content(today) } else { content(nil) }
        }
        .containerBackground(for: .widget) { Color.clear }
    }
    .configurationDisplayName(name)
    .description(about)
    .supportedFamilies([family])
}

private struct LockGauge: View {
    let value: Double?
    let symbol: String

    var body: some View {
        Gauge(value: value ?? 0, in: 0...100) {
            Image(systemName: symbol)
        } currentValueLabel: {
            Text(Format.number(value))
        }
        .gaugeStyle(.accessoryCircular)
    }
}

struct LockRunWidget: Widget {
    var body: some WidgetConfiguration {
        lockWidget("run", name: "Corrida", about: "La sesión de hoy o la de mañana.", family: .accessoryRectangular) { today in
            VStack(alignment: .leading, spacing: 1) {
                Label(today?.upcoming?.day == .tomorrow ? "Mañana" : "Hoy", systemImage: "figure.run").font(.caption2.bold())
                Text(today?.upcoming?.session.title ?? "Sin corrida").font(.headline).lineLimit(2).minimumScaleFactor(0.7)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

struct LockSleepWidget: Widget {
    var body: some WidgetConfiguration {
        lockWidget("sleep", name: "Sueño", about: "El puntaje de anoche.", family: .accessoryCircular) { today in
            LockGauge(value: today?.widgets.sleepScore, symbol: "moon.fill")
        }
    }
}

struct LockBatteryWidget: Widget {
    var body: some WidgetConfiguration {
        lockWidget("battery", name: "Body Battery", about: "La energía con la que arrancaste el día.", family: .accessoryCircular) { today in
            LockGauge(value: today?.widgets.bodyBattery, symbol: "bolt.fill")
        }
    }
}

struct LockRaceWidget: Widget {
    var body: some WidgetConfiguration {
        lockWidget("race", name: "Cuenta regresiva", about: "Días para tu próxima carrera.", family: .accessoryCircular) { today in
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 0) {
                    Text(today?.nextRace.map { "\($0.daysLeft)" } ?? Format.missing).font(.title3.bold()).minimumScaleFactor(0.6)
                    Text("días").font(.caption2)
                }
            }
        }
    }
}
