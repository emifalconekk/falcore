import Foundation

/// The part of the Worker's TodayView the widgets show. Numbers arrive ready: nothing is recalculated here.
struct Today: Codable, Equatable, Sendable {
    struct Sync: Codable, Equatable, Sendable { var lastAt: String? }

    struct Metrics: Codable, Equatable, Sendable {
        var sleepScore: Double?
        var sleepHours: Double?
        var bodyBattery: Double?
        var restingHr: Double?
        var restingHrBaseline: Double?
        var hrv: Double?
        var hrvRange: [Double]?
        var vdot: Double?
        var steps: Double?
    }

    enum Kind: String, Codable, Sendable { case quality, long, easy, test }
    enum Status: String, Codable, Sendable { case planned, done, missed }

    struct Session: Codable, Equatable, Sendable {
        var kind: Kind
        var title: String
    }

    struct Finished: Codable, Equatable, Sendable {
        var km: Double
        var durationSec: Double
        var paceSecPerKm: Double?
        var avgHr: Double?
    }

    struct Upcoming: Codable, Equatable, Sendable {
        enum Day: String, Codable, Sendable { case today, tomorrow }
        var day: Day
        var session: Session
        var finished: Finished?
    }

    struct Gym: Codable, Equatable, Sendable {
        var name: String
        var done: Bool
    }

    struct BestHour: Codable, Equatable, Sendable {
        var time: String
        var tempC: Double
        var tomorrow: Bool?
    }

    struct Goal: Codable, Equatable, Sendable {
        var label: String
        var date: String?
        var vdotNeeded: Double?
        var vdotNow: Double?
    }

    struct WeekDay: Codable, Equatable, Sendable {
        var date: String
        var kind: Kind?
        var status: Status?
        var km: Double
    }

    struct Trend: Codable, Equatable, Sendable {
        var date: String
        var hrv: Double?
        var sleepScore: Double?
    }

    var date: String
    var sync: Sync
    var widgets: Metrics
    var upcoming: Upcoming?
    var gym: Gym?
    var bestHour: BestHour?
    var goals: [Goal]
    var week: [WeekDay]
    var history: [Trend]
}

extension Today {
    /// The nearest race that has not passed yet.
    var nextRace: (goal: Goal, daysLeft: Int)? {
        goals
            .compactMap { goal in
                goal.date.flatMap { Day.count(from: date, to: $0) }.map { (goal: goal, daysLeft: $0) }
            }
            .filter { $0.daysLeft >= 0 }
            .min { $0.daysLeft < $1.daysLeft }
    }

    var weekKm: Double { week.reduce(0) { $0 + $1.km } }
    var weekRuns: (done: Int, planned: Int) {
        let runs = week.filter { $0.kind != nil }
        return (runs.count { $0.status == .done }, runs.count)
    }
}

/// Calendar dates as the Worker sends them, YYYY-MM-DD.
enum Day {
    private static let calendar: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .gmt
        return calendar
    }()

    static func parse(_ text: String) -> Date? {
        let parts = text.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
    }

    static func count(from: String, to: String) -> Int? {
        guard let start = parse(from), let end = parse(to) else { return nil }
        return calendar.dateComponents([.day], from: start, to: end).day
    }

    /// Today in Uruguay, as the panel counts days.
    static func today(at now: Date = .now) -> String {
        var local = calendar
        local.timeZone = TimeZone(identifier: "America/Montevideo") ?? .gmt
        let parts = local.dateComponents([.year, .month, .day], from: now)
        return String(format: "%04d-%02d-%02d", parts.year!, parts.month!, parts.day!)
    }

    static func weekdayLetter(_ text: String) -> String {
        guard let date = parse(text) else { return "" }
        return ["D", "L", "M", "M", "J", "V", "S"][calendar.component(.weekday, from: date) - 1]
    }

    static func short(_ text: String) -> String {
        guard let date = parse(text) else { return "" }
        let parts = calendar.dateComponents([.month, .day], from: date)
        let months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "set", "oct", "nov", "dic"]
        return "\(parts.day!) \(months[parts.month! - 1])"
    }
}
