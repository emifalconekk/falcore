import Foundation

extension Today {
    /// Invented data for the widget gallery, previews and tests.
    static let sample = Today(
        date: "2030-03-06",
        sync: Sync(lastAt: nil),
        widgets: Metrics(sleepScore: 84, sleepHours: 7.4, bodyBattery: 78, restingHr: 50, restingHrBaseline: 51,
                         hrv: 64, hrvRange: [55, 75], vdot: 42.3, steps: 8400),
        upcoming: Upcoming(day: .today, session: Session(kind: .quality, title: "5 × 3 min a ritmo 5K"), finished: nil),
        gym: Gym(name: "Push", done: false),
        bestHour: BestHour(time: "20:00", tempC: 21, tomorrow: nil),
        goals: [Goal(label: "5K sub-22", date: "2030-05-01", vdotNeeded: 45, vdotNow: 42.3)],
        week: [
            WeekDay(date: "2030-03-04", kind: .easy, status: .done, km: 6.2),
            WeekDay(date: "2030-03-05", kind: nil, status: nil, km: 0),
            WeekDay(date: "2030-03-06", kind: .quality, status: .planned, km: 0),
            WeekDay(date: "2030-03-07", kind: nil, status: nil, km: 0),
            WeekDay(date: "2030-03-08", kind: .easy, status: .planned, km: 0),
            WeekDay(date: "2030-03-09", kind: .long, status: .planned, km: 0),
            WeekDay(date: "2030-03-10", kind: nil, status: nil, km: 0),
        ],
        history: [58, 61, 57, 63, 66, 60, 62, 59, 65, 68, 63, 61, 66, 64].enumerated().map { index, hrv in
            Trend(date: String(format: "2030-%02d-%02d", index < 8 ? 2 : 3, index < 8 ? index + 21 : index - 7), hrv: hrv, sleepScore: 70 + Double(index))
        }
    )
}
