import SwiftUI
import WidgetKit

struct Entry: TimelineEntry {
    let date: Date
    let snapshot: Snapshot
}

struct Provider: TimelineProvider {
    /// The Worker syncs every 30 minutes; asking more often would bring the same numbers.
    private static let refresh: TimeInterval = 30 * 60

    func placeholder(in context: Context) -> Entry { Entry(date: .now, snapshot: .ready(.sample)) }

    func getSnapshot(in context: Context, completion: @escaping @Sendable (Entry) -> Void) {
        if context.isPreview { return completion(placeholder(in: context)) }
        Task { completion(Entry(date: .now, snapshot: await .load())) }
    }

    func getTimeline(in context: Context, completion: @escaping @Sendable (Timeline<Entry>) -> Void) {
        Task {
            let entry = Entry(date: .now, snapshot: await .load())
            completion(Timeline(entries: [entry], policy: .after(.now + Self.refresh)))
        }
    }
}

private struct CardWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let card: Card
    let snapshot: Snapshot

    var body: some View {
        Group {
            if case .ready(let today) = snapshot {
                CardView(card: card, size: size, today: today)
                    .overlay(alignment: .bottomTrailing) { StaleMark(date: today.date) }
            } else {
                NoticeView(snapshot: snapshot)
            }
        }
        .environment(\.colorScheme, .dark)
        .containerBackground(for: .widget) { PanelBackground() }
    }

    private var size: Card.Size {
        switch family {
        case .systemMedium: .medium
        case .systemLarge: .large
        default: .small
        }
    }
}

/// Only when the numbers are not today's, so an old widget never passes for a new one.
private struct StaleMark: View {
    let date: String

    var body: some View {
        if date != Day.today() {
            Text("Datos del \(Day.short(date))")
                .font(.system(size: 10, weight: .bold)).foregroundStyle(.black)
                .padding(.horizontal, 6).padding(.vertical, 2)
                .background(Color.panelYellow, in: .capsule)
        }
    }
}

@MainActor private func cardWidget(_ card: Card) -> some WidgetConfiguration {
    StaticConfiguration(kind: "falcore.\(card.rawValue)", provider: Provider()) { entry in
        CardWidgetView(card: card, snapshot: entry.snapshot)
    }
    .configurationDisplayName(card.name)
    .description(card.about)
    .supportedFamilies(card.sizes.map { size in
        switch size {
        case .small: .systemSmall
        case .medium: .systemMedium
        case .large: .systemLarge
        }
    })
}

struct RunWidget: Widget { var body: some WidgetConfiguration { cardWidget(.run) } }
struct GymWidget: Widget { var body: some WidgetConfiguration { cardWidget(.gym) } }
struct SleepWidget: Widget { var body: some WidgetConfiguration { cardWidget(.sleep) } }
struct HrvWidget: Widget { var body: some WidgetConfiguration { cardWidget(.hrv) } }
struct BatteryWidget: Widget { var body: some WidgetConfiguration { cardWidget(.battery) } }
struct RaceWidget: Widget { var body: some WidgetConfiguration { cardWidget(.race) } }
struct VdotWidget: Widget { var body: some WidgetConfiguration { cardWidget(.vdot) } }
struct RecoveryWidget: Widget { var body: some WidgetConfiguration { cardWidget(.recovery) } }
struct WeekWidget: Widget { var body: some WidgetConfiguration { cardWidget(.week) } }
struct DayWidget: Widget { var body: some WidgetConfiguration { cardWidget(.day) } }

struct HomeWidgets: WidgetBundle {
    var body: some Widget {
        RunWidget()
        GymWidget()
        SleepWidget()
        HrvWidget()
        BatteryWidget()
        RaceWidget()
        VdotWidget()
        RecoveryWidget()
        WeekWidget()
        DayWidget()
    }
}

@main
struct FalcoreWidgets: WidgetBundle {
    var body: some Widget {
        HomeWidgets().body
        LockRunWidget()
        LockSleepWidget()
        LockBatteryWidget()
        LockRaceWidget()
    }
}
