import SwiftUI

struct HomeView: View {
    let model: AppModel
    @Environment(\.scenePhase) private var phase

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                header
                Gallery(today: shown)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 20)
        }
        .background { PanelBackground().ignoresSafeArea() }
        .refreshable { await model.refresh() }
        .onChange(of: phase, initial: true) { _, now in
            if now == .active { Task { await model.refresh() } }
        }
    }

    private var shown: Today {
        if case .ready(let today) = model.snapshot { return today }
        return .sample
    }

    @ViewBuilder private var header: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Tus widgets").font(.system(size: 34, weight: .heavy)).foregroundStyle(Color.panelText)
            Text(status).font(.system(size: 15)).foregroundStyle(Color.panelText2)
            if let problem = model.problem {
                Text(problem).font(.system(size: 15, weight: .semibold)).foregroundStyle(Color.panelOrange)
            }
        }
    }

    private var status: String {
        switch model.snapshot {
        case .notPaired: "Para ver tus datos, abrí el panel, entrá en Ajustes y tocá Conectar la app. Lo de abajo es un ejemplo."
        case .unavailable: "No hay conexión con el panel. Lo de abajo es un ejemplo."
        case .ready: "Para agregar uno, mantené apretada la pantalla de inicio, tocá Editar y buscá Falcore."
        }
    }
}

/// Every widget at its real size, so choosing does not take trying them one by one.
struct Gallery: View {
    let today: Today

    var body: some View {
        VStack(alignment: .leading, spacing: 24) {
            ForEach(Card.allCases, id: \.self) { card in
                VStack(alignment: .leading, spacing: 8) {
                    Text(card.name).font(.system(size: 20, weight: .bold)).foregroundStyle(Color.panelText)
                    Text(card.about).font(.system(size: 14)).foregroundStyle(Color.panelText2)
                    ForEach(card.sizes, id: \.self) { size in
                        WidgetFrame(card: card, size: size, today: today)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct WidgetFrame: View {
    let card: Card
    let size: Card.Size
    let today: Today

    var body: some View {
        CardView(card: card, size: size, today: today)
            .padding(16)
            .frame(width: size == .small ? 158 : 338, height: size == .large ? 354 : 158)
            .background { PanelBackground() }
            .clipShape(.rect(cornerRadius: 22))
            .overlay { RoundedRectangle(cornerRadius: 22).strokeBorder(Color.white.opacity(0.1)) }
            .accessibilityElement(children: .combine)
    }
}
