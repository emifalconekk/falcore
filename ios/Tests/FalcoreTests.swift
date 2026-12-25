import SwiftUI
import Testing
@testable import Falcore

private let answer = """
{"date":"2030-03-06","isSunday":false,"sync":{"lastAt":"2030-03-06T10:00:00Z","hasToday":true},
"widgets":{"sleepScore":74,"sleepHours":6.5,"bodyBattery":70,"restingHr":52,"restingHrBaseline":51.4,"hrv":60,"hrvWeekly":58,"hrvRange":[50,70],"vdot":40.2,"loadRatio":1.1,"steps":null},
"run":null,"upcoming":{"day":"today","session":{"id":"s1","date":"2030-03-06","kind":"quality","title":"5 × 3 min","status":"done","activityId":"a1","street":[{"kind":"run","minutes":10}],"treadmill":[]},"alerts":["heat"],"moveOptions":[],
"finished":{"analyzed":false,"verdict":null,"km":8.25,"durationSec":2880,"paceSecPerKm":349.4,"avgHr":150}},
"gym":null,"bestHour":null,"calories":{"burned":1500},
"goals":[{"id":2,"kind":"race","label":"5K sub-20","date":"2030-06-01","distanceM":5000,"targetSec":1200,"surface":null,"vdotNeeded":49.8,"vdotNow":40.2,"progress":0.1},
{"id":1,"kind":"race","label":"5K sub-22","date":"2030-05-01","distanceM":5000,"targetSec":1320,"surface":"street","vdotNeeded":44.6,"vdotNow":40.2,"progress":0.4},
{"id":3,"kind":"race","label":"Vieja","date":"2030-01-01","distanceM":5000,"targetSec":1320,"surface":"street","vdotNeeded":40,"vdotNow":40.2,"progress":1}],
"weeklySummary":null,"history":[{"date":"2030-03-05","hrv":null,"sleepScore":70},{"date":"2030-03-06","hrv":60,"sleepScore":74}],
"week":[{"date":"2030-03-04","kind":"easy","status":"done","km":8},{"date":"2030-03-05","kind":null,"status":null,"km":5.5},{"date":"2030-03-06","kind":"quality","status":"planned","km":0}],
"lastRun":null,"weight":[]}
"""

@Suite struct TodayTests {
    let today = try! JSONDecoder().decode(Today.self, from: Data(answer.utf8))

    @Test func readsTheWorkersAnswer() {
        #expect(today.widgets.hrvRange == [50, 70])
        #expect(today.upcoming?.finished?.km == 8.25)
        #expect(today.gym == nil)
    }

    @Test func theNextRaceIsTheNearestOneAhead() {
        #expect(today.nextRace?.goal.label == "5K sub-22")
        #expect(today.nextRace?.daysLeft == 56)
    }

    @Test func addsUpTheWeek() {
        #expect(today.weekKm == 13.5)
        #expect(today.weekRuns.done == 1)
        #expect(today.weekRuns.planned == 2)
    }

    @Test func theDayChangesAtMidnightInUruguay() throws {
        let formatter = ISO8601DateFormatter()
        #expect(Day.today(at: try #require(formatter.date(from: "2030-03-07T02:59:00Z"))) == "2030-03-06")
        #expect(Day.today(at: try #require(formatter.date(from: "2030-03-07T03:00:00Z"))) == "2030-03-07")
    }
}

@Suite struct FormatTests {
    @Test func writesNumbersAsThePanelDoes() {
        #expect(Format.km(13) == "13")
        #expect(Format.km(13.46) == "13,5")
        #expect(Format.km(5.97) == "6")
        #expect(Format.hours(6.5) == "6 h 30")
        #expect(Format.pace(349.4) == "5:49/km")
        #expect(Format.number(nil) == "–")
    }

    @Test func readsHrvAgainstYourRange() {
        #expect(Reading.hrv(49, range: [50, 70]) == "Bajo tu rango")
        #expect(Reading.hrv(50, range: [50, 70]) == "En tu rango")
        #expect(Reading.hrv(71, range: [50, 70]) == "Sobre tu rango")
    }
}

@Suite struct PairingTests {
    @Test func onlyThePairingLinkCarriesACode() {
        #expect(pairingCode(in: URL(string: "falcore://pair?code=abc")!) == "abc")
        #expect(pairingCode(in: URL(string: "falcore://pair?code=")!) == nil)
        #expect(pairingCode(in: URL(string: "falcore://other?code=abc")!) == nil)
        #expect(pairingCode(in: URL(string: "https://pair?code=abc")!) == nil)
    }

    @Test func findsTheGroupSideStoreSignedWith() throws {
        let entitlements = ["com.apple.security.application-groups": ["group.other", "group.win.emifalconek.falcore.TEAM123"]]
        let plist = try PropertyListSerialization.data(fromPropertyList: ["Entitlements": entitlements], format: .xml, options: 0)
        let envelope = Data([0x30, 0x82, 0xFF]) + plist + Data([0x00, 0xA0])
        #expect(AppGroup.signedGroup(in: envelope) == "group.win.emifalconek.falcore.TEAM123")
        #expect(AppGroup.signedGroup(in: Data("nothing".utf8)) == nil)
    }
}

/// Answers every request with one canned response.
final class FakePanel: URLProtocol, @unchecked Sendable {
    nonisolated(unsafe) static var status = 200
    nonisolated(unsafe) static var body = Data()
    nonisolated(unsafe) static var offline = false
    nonisolated(unsafe) static var authorization: String?

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}
    override func startLoading() {
        Self.authorization = request.value(forHTTPHeaderField: "Authorization")
        if Self.offline {
            client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
            return
        }
        let response = HTTPURLResponse(url: request.url!, statusCode: Self.status, httpVersion: nil, headerFields: nil)!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Self.body)
        client?.urlProtocolDidFinishLoading(self)
    }

    static var panel: Panel {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [FakePanel.self]
        return Panel(base: URL(string: "https://panel.test/api/native")!, session: URLSession(configuration: configuration))
    }
}

@Suite(.serialized) struct LoadTests {
    let store: Store

    init() {
        let name = "tests.\(UUID().uuidString)"
        store = Store(defaults: UserDefaults(suiteName: name)!)
        FakePanel.status = 200
        FakePanel.body = Data(answer.utf8)
        FakePanel.offline = false
    }

    @Test func withoutATokenItAsksToConnect() async {
        #expect(await Snapshot.load(store: store, panel: FakePanel.panel) == .notPaired)
    }

    @Test func sendsTheTokenAndKeepsTheAnswer() async {
        store.token = "secret"
        guard case .ready(let today) = await Snapshot.load(store: store, panel: FakePanel.panel) else { Issue.record("not ready"); return }
        #expect(FakePanel.authorization == "Bearer secret")
        #expect(store.lastToday == today)
    }

    @Test func offlineItShowsTheLastAnswer() async {
        store.token = "secret"
        FakePanel.offline = true
        #expect(await Snapshot.load(store: store, panel: FakePanel.panel) == .unavailable)
        store.lastToday = .sample
        #expect(await Snapshot.load(store: store, panel: FakePanel.panel) == .ready(.sample))
        #expect(store.token == "secret")
    }

    @Test func aDisconnectedAppForgetsItsData() async {
        store.token = "secret"
        store.lastToday = .sample
        FakePanel.status = 401
        #expect(await Snapshot.load(store: store, panel: FakePanel.panel) == .notPaired)
        #expect(store.token == nil)
        #expect(store.lastToday == nil)
    }
}

/// Draws every widget, with full and with missing data, to look at them without an iPhone.
@MainActor @Suite struct PictureTests {
    @Test(arguments: ["full", "empty"]) func drawsEveryWidget(data: String) throws {
        var today = Today.sample
        if data == "empty" {
            today = Today(date: "2030-03-06", sync: .init(), widgets: .init(), upcoming: nil, gym: nil, bestHour: nil, goals: [], week: [], history: [])
        }
        let sheet = Gallery(today: today).padding(16).frame(width: 370).background(.black).environment(\.colorScheme, .dark)
        let renderer = ImageRenderer(content: sheet)
        renderer.scale = 2
        let png = try #require(renderer.uiImage?.pngData())
        if let folder = ProcessInfo.processInfo.environment["PICTURES_DIR"] {
            try png.write(to: URL(filePath: folder).appending(path: "widgets-\(data).png"))
        }
    }
}
