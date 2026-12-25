import SwiftUI

/// Every home-screen widget, by the content it shows.
enum Card: String, CaseIterable, Sendable {
    case run, gym, sleep, hrv, battery, race, vdot, recovery, week, day

    enum Size: Sendable { case small, medium, large }

    var name: String {
        switch self {
        case .run: "Corrida"
        case .gym: "Gimnasio"
        case .sleep: "Sueño"
        case .hrv: "HRV"
        case .battery: "Body Battery"
        case .race: "Cuenta regresiva"
        case .vdot: "VDOT"
        case .recovery: "Recuperación"
        case .week: "Semana"
        case .day: "Resumen del día"
        }
    }

    var about: String {
        switch self {
        case .run: "La sesión de hoy o la de mañana, con el mejor horario."
        case .gym: "La rutina de hoy y si ya la hiciste."
        case .sleep: "El puntaje y las horas de anoche."
        case .hrv: "Tus últimas noches contra tu rango normal."
        case .battery: "La energía con la que arrancaste el día."
        case .race: "Los días que faltan para tu próxima carrera."
        case .vdot: "Tu nivel de hoy contra el que pide la meta."
        case .recovery: "Sueño, HRV, FC en reposo y Body Battery juntos."
        case .week: "Los siete días: lo corrido y lo que falta."
        case .day: "Corrida, gimnasio, recuperación y semana en uno."
        }
    }

    var sizes: [Size] {
        switch self {
        case .run, .hrv: [.small, .medium]
        case .recovery, .week: [.medium]
        case .day: [.large]
        default: [.small]
        }
    }
}

struct CardView: View {
    let card: Card
    let size: Card.Size
    let today: Today

    var body: some View {
        Group {
            switch card {
            case .run: RunCard(today: today, wide: size == .medium)
            case .gym: GymCard(today: today)
            case .sleep: SleepCard(metrics: today.widgets)
            case .hrv: HrvCard(today: today, wide: size == .medium)
            case .battery: BatteryCard(metrics: today.widgets)
            case .race: RaceCard(today: today)
            case .vdot: VdotCard(today: today)
            case .recovery: RecoveryCard(metrics: today.widgets)
            case .week: WeekCard(today: today)
            case .day: DayCard(today: today)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

private struct RunCard: View {
    let today: Today
    let wide: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let next = today.upcoming {
                HStack {
                    Kicker(text: next.day == .today ? "Hoy" : "Mañana", symbol: "figure.run")
                    Spacer(minLength: 4)
                    Tag(text: next.session.kind.label, color: next.session.kind.color)
                }
                Spacer(minLength: 0)
                Text(next.session.title)
                    .font(.system(size: wide ? 22 : 17, weight: .heavy))
                    .foregroundStyle(Color.panelText)
                    .lineLimit(wide ? 2 : 3)
                    .minimumScaleFactor(0.75)
                Spacer(minLength: 0)
                footer(next)
            } else {
                Kicker(text: "Hoy", symbol: "figure.run")
                Spacer(minLength: 0)
                Text("Sin corrida").font(.system(size: 17, weight: .heavy)).foregroundStyle(Color.panelText)
                Text("Ni hoy ni mañana").font(.system(size: 13)).foregroundStyle(Color.panelText2)
            }
        }
    }

    @ViewBuilder private func footer(_ next: Today.Upcoming) -> some View {
        if let done = next.finished {
            Label("\(Format.km(done.km)) km" + (done.paceSecPerKm.map { " · \(Format.pace($0))" } ?? ""), systemImage: "checkmark.circle.fill")
                .foregroundStyle(Color.panelGreen).modifier(Footer())
        } else if let best = today.bestHour, next.day == .today {
            Label("\(best.tomorrow == true ? "Mañana " : "")\(best.time) · \(Format.number(best.tempC)) °C", systemImage: "sun.max")
                .foregroundStyle(Color.panelText2).modifier(Footer())
        }
    }
}

private struct Footer: ViewModifier {
    func body(content: Content) -> some View {
        content.font(.system(size: 13, weight: .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
    }
}

private struct GymCard: View {
    let today: Today

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Kicker(text: "Gimnasio", symbol: "dumbbell")
            Spacer(minLength: 0)
            Text(today.gym?.name ?? "Descanso").font(.system(size: 24, weight: .heavy)).foregroundStyle(Color.panelText).lineLimit(2).minimumScaleFactor(0.7)
            Spacer(minLength: 0)
            if let gym = today.gym {
                Label(gym.done ? "Hecho" : "Por hacer", systemImage: gym.done ? "checkmark.circle.fill" : "circle")
                    .foregroundStyle(gym.done ? Color.panelGreen : Color.panelPurple).modifier(Footer())
            }
        }
    }
}

private struct SleepCard: View {
    let metrics: Today.Metrics

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Kicker(text: "Sueño", symbol: "moon.fill")
            Dial(share: (metrics.sleepScore ?? 0) / 100, color: .sleep(metrics.sleepScore ?? 0),
                 value: Format.number(metrics.sleepScore), caption: metrics.sleepScore.map(Reading.sleep))
                .frame(maxWidth: .infinity)
            Text(Format.hours(metrics.sleepHours)).foregroundStyle(Color.panelText2).modifier(Footer()).frame(maxWidth: .infinity)
        }
    }
}

private struct BatteryCard: View {
    let metrics: Today.Metrics

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Kicker(text: "Body Battery", symbol: "bolt.fill")
            Dial(share: (metrics.bodyBattery ?? 0) / 100, color: .battery(metrics.bodyBattery ?? 0),
                 value: Format.number(metrics.bodyBattery), caption: metrics.bodyBattery.map(Reading.battery))
                .frame(maxWidth: .infinity)
        }
    }
}

private struct HrvCard: View {
    let today: Today
    let wide: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Kicker(text: "HRV", symbol: "waveform.path.ecg")
                Spacer(minLength: 4)
                if wide, let range = today.widgets.hrvRange, range.count == 2 {
                    Text("Tu rango: \(Format.number(range[0]))–\(Format.number(range[1]))").foregroundStyle(Color.panelText2).modifier(Footer())
                }
            }
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(Format.number(today.widgets.hrv)).font(.system(size: 28, weight: .heavy)).monospacedDigit().foregroundStyle(Color.panelText)
                Text(reading).font(.system(size: 12, weight: .semibold)).foregroundStyle(today.widgets.hrv == nil ? Color.panelText2 : .panelCyan).lineLimit(1).minimumScaleFactor(0.7)
            }
            RangeChart(values: today.history.compactMap(\.hrv), range: today.widgets.hrvRange ?? [], color: .panelCyan)
        }
    }

    private var reading: String {
        guard let hrv = today.widgets.hrv, let range = today.widgets.hrvRange else { return "ms" }
        return Reading.hrv(hrv, range: range)
    }
}

private struct RaceCard: View {
    let today: Today

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Kicker(text: "Próxima carrera", symbol: "flag.checkered")
            Spacer(minLength: 0)
            if let race = today.nextRace {
                Text("\(race.daysLeft)").font(.system(size: 46, weight: .heavy)).monospacedDigit().foregroundStyle(Color.panelText).lineLimit(1).minimumScaleFactor(0.6)
                Text(race.daysLeft == 1 ? "día" : "días").font(.system(size: 13, weight: .semibold)).foregroundStyle(Color.panelText2)
                Spacer(minLength: 0)
                Text("\(race.goal.label) · \(race.goal.date.map(Day.short) ?? "")").foregroundStyle(Color.panelYellow).modifier(Footer())
            } else {
                Text("Sin fecha").font(.system(size: 20, weight: .heavy)).foregroundStyle(Color.panelText)
                Spacer(minLength: 0)
            }
        }
    }
}

private struct VdotCard: View {
    let today: Today

    var body: some View {
        let needed = today.nextRace?.goal.vdotNeeded
        VStack(alignment: .leading, spacing: 4) {
            Kicker(text: "VDOT", symbol: "target")
            Dial(share: share(of: needed), color: .panelBlue, value: Format.number(today.widgets.vdot, decimals: 1), caption: "hoy")
                .frame(maxWidth: .infinity)
            Text(needed.map { "Meta \(Format.number($0, decimals: 1))" } ?? "Sin meta").foregroundStyle(Color.panelYellow).modifier(Footer()).frame(maxWidth: .infinity)
        }
    }

    /// Same floor as the panel's gauge, so a small gain is visible.
    private func share(of needed: Double?) -> Double {
        guard let now = today.widgets.vdot, let needed, needed > 30 else { return 0 }
        return max(0, (now - 30) / (needed - 30))
    }
}

private struct RecoveryCard: View {
    let metrics: Today.Metrics

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Kicker(text: "Recuperación", symbol: "heart.fill")
            RecoveryGrid(metrics: metrics)
        }
    }
}

private struct RecoveryGrid: View {
    let metrics: Today.Metrics

    var body: some View {
        Grid(alignment: .topLeading, horizontalSpacing: 12, verticalSpacing: 6) {
            GridRow {
                Metric(name: "Sueño", value: Format.number(metrics.sleepScore), note: metrics.sleepHours.map { Format.hours($0) }, color: .sleep(metrics.sleepScore ?? 0))
                Metric(name: "HRV", value: Format.number(metrics.hrv), unit: "ms", note: hrvNote, color: .panelCyan)
            }
            GridRow {
                Metric(name: "FC en reposo", value: Format.number(metrics.restingHr), unit: "ppm", note: metrics.restingHrBaseline.map { "Promedio \(Format.number($0))" })
                Metric(name: "Body Battery", value: Format.number(metrics.bodyBattery), note: metrics.bodyBattery.map(Reading.battery), color: .battery(metrics.bodyBattery ?? 0))
            }
        }
    }

    private var hrvNote: String? {
        guard let hrv = metrics.hrv, let range = metrics.hrvRange else { return nil }
        return Reading.hrv(hrv, range: range)
    }
}

private struct WeekCard: View {
    let today: Today

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Kicker(text: "Semana", symbol: "calendar")
                Spacer(minLength: 4)
                Text("\(Format.km(today.weekKm)) km · \(today.weekRuns.done) de \(today.weekRuns.planned)").foregroundStyle(Color.panelText2).modifier(Footer())
            }
            Spacer(minLength: 0)
            WeekStrip(today: today)
            Spacer(minLength: 0)
        }
    }
}

private struct WeekStrip: View {
    let today: Today

    var body: some View {
        HStack(spacing: 4) {
            ForEach(today.week, id: \.date) { day in
                VStack(spacing: 5) {
                    Text(Day.weekdayLetter(day.date)).font(.system(size: 12, weight: .bold)).foregroundStyle(day.date == today.date ? Color.panelBlue : Color.panelText2)
                    WeekMark(day: day, isPast: day.date < today.date).frame(width: 30, height: 30)
                    Text(day.km > 0 ? Format.km(day.km) : " ").font(.system(size: 11, weight: .semibold)).monospacedDigit().foregroundStyle(Color.panelText2)
                }
                .frame(maxWidth: .infinity)
            }
        }
    }
}

/// Full when done, outlined when it is still to do, a dash when it was skipped.
private struct WeekMark: View {
    let day: Today.WeekDay
    let isPast: Bool

    var body: some View {
        let color = day.kind?.color ?? (day.km > 0 ? Color.panelCyan : .panelTrack)
        ZStack {
            if day.status == .done || (day.kind == nil && day.km > 0) {
                Circle().fill(color)
                Image(systemName: "checkmark").font(.system(size: 12, weight: .heavy)).foregroundStyle(.black)
            } else if day.kind == nil {
                Circle().fill(Color.panelTrack).frame(width: 6, height: 6)
            } else if day.status == .missed || isPast {
                Circle().strokeBorder(Color.panelTrack, lineWidth: 2)
                Image(systemName: "minus").font(.system(size: 12, weight: .heavy)).foregroundStyle(Color.panelText2)
            } else {
                Circle().strokeBorder(color, lineWidth: 2.5)
            }
        }
    }
}

private struct DayCard: View {
    let today: Today

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            RunCard(today: today, wide: true).frame(maxHeight: 88)
            Divider().overlay(Color.panelTrack)
            HStack {
                Kicker(text: "Gimnasio", symbol: "dumbbell")
                Spacer(minLength: 4)
                Text(today.gym.map { $0.name + ($0.done ? " · Hecho" : "") } ?? "Descanso")
                    .font(.system(size: 15, weight: .bold)).foregroundStyle(today.gym?.done == true ? Color.panelGreen : .panelText)
            }
            Divider().overlay(Color.panelTrack)
            RecoveryGrid(metrics: today.widgets)
            Divider().overlay(Color.panelTrack)
            WeekStrip(today: today)
        }
    }
}

/// Before pairing, or with no answer yet.
struct NoticeView: View {
    let snapshot: Snapshot

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Kicker(text: "Falcore", symbol: "figure.run")
            Text(snapshot == .notPaired ? "Conectala desde Ajustes, en el panel." : "Sin conexión con el panel.")
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(Color.panelText)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}
