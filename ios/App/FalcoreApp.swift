import SwiftUI
import WidgetKit

@main
struct FalcoreApp: App {
    @State private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            HomeView(model: model)
                .preferredColorScheme(.dark)
                .onOpenURL { url in Task { await model.open(url) } }
        }
    }
}

@MainActor @Observable
final class AppModel {
    private(set) var snapshot: Snapshot
    private(set) var problem: String?
    private let store: Store
    private let panel: Panel

    init(store: Store = .shared, panel: Panel = .live) {
        self.store = store
        self.panel = panel
        snapshot = store.token == nil ? .notPaired : store.lastToday.map(Snapshot.ready) ?? .unavailable
    }

    func refresh() async {
        snapshot = await .load(store: store, panel: panel)
        WidgetCenter.shared.reloadAllTimelines()
    }

    func open(_ url: URL) async {
        guard let code = pairingCode(in: url) else { return }
        problem = nil
        do {
            store.token = try await panel.pair(code: code)
            await refresh()
        } catch PanelError.rejected {
            problem = "El enlace ya se usó o venció. Creá otro desde Ajustes, en el panel."
        } catch {
            problem = "No se pudo conectar con el panel. Probá de nuevo."
        }
    }
}
