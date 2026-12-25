import Foundation

/// What the app and its widgets share: the access token and the last good answer.
struct Store: @unchecked Sendable {
    static let shared = Store(defaults: UserDefaults(suiteName: AppGroup.identifier) ?? .standard)

    // UserDefaults is documented as thread-safe but is not marked Sendable.
    let defaults: UserDefaults

    var token: String? {
        get { defaults.string(forKey: "token") }
        nonmutating set { defaults.set(newValue, forKey: "token") }
    }

    var lastToday: Today? {
        get { defaults.data(forKey: "today").flatMap { try? JSONDecoder().decode(Today.self, from: $0) } }
        nonmutating set { defaults.set(newValue.flatMap { try? JSONEncoder().encode($0) }, forKey: "today") }
    }

    func forget() {
        token = nil
        lastToday = nil
    }
}

enum AppGroup {
    static let base = "group.win.emifalconek.falcore"

    /// SideStore signs with a group that has the team's id added, so the real name is read from the signature's profile.
    static let identifier: String = {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let profile = try? Data(contentsOf: url) else { return base }
        return signedGroup(in: profile) ?? base
    }()

    /// The profile is a signed envelope around a plain property list.
    static func signedGroup(in profile: Data) -> String? {
        guard let start = profile.range(of: Data("<?xml".utf8)),
              let end = profile.range(of: Data("</plist>".utf8), in: start.lowerBound..<profile.endIndex),
              let plist = try? PropertyListSerialization.propertyList(from: profile[start.lowerBound..<end.upperBound], format: nil) as? [String: Any],
              let entitlements = plist["Entitlements"] as? [String: Any],
              let groups = entitlements["com.apple.security.application-groups"] as? [String]
        else { return nil }
        return groups.first { $0 == base || $0.hasPrefix(base + ".") }
    }
}

/// What a screen or widget can show right now.
enum Snapshot: Equatable, Sendable {
    case notPaired
    case unavailable
    case ready(Today)

    /// Asks the panel; without connection, the last good answer stays.
    static func load(store: Store = .shared, panel: Panel = .live) async -> Snapshot {
        guard let token = store.token else { return .notPaired }
        do {
            let today = try await panel.today(token: token)
            store.lastToday = today
            return .ready(today)
        } catch PanelError.rejected {
            store.forget()
            return .notPaired
        } catch {
            return store.lastToday.map(Snapshot.ready) ?? .unavailable
        }
    }
}
