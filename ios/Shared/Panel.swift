import Foundation

enum PanelError: Error, Equatable {
    case notPaired
    case rejected
    case server(Int)
}

/// The Worker, seen from the phone: pair once, then read Today.
struct Panel: Sendable {
    static let live = Panel(base: URL(string: "https://falcone-panel.emifalconek06.workers.dev/api/native")!, session: .shared)

    let base: URL
    let session: URLSession

    func pair(code: String) async throws -> String {
        struct Answer: Decodable { let token: String }
        var request = URLRequest(url: base.appending(path: "pair"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(["code": code])
        return try JSONDecoder().decode(Answer.self, from: try await send(request)).token
    }

    func today(token: String) async throws -> Today {
        var request = URLRequest(url: base.appending(path: "today"), cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        return try JSONDecoder().decode(Today.self, from: try await send(request))
    }

    private func send(_ request: URLRequest) async throws -> Data {
        let (data, response) = try await session.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status == 401 { throw PanelError.rejected }
        guard status == 200 else { throw PanelError.server(status) }
        return data
    }
}

/// falcore://pair?code=…, the link the panel's Settings shows.
func pairingCode(in url: URL) -> String? {
    guard url.scheme == "falcore", url.host() == "pair" else { return nil }
    let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
    return items?.first { $0.name == "code" }?.value.flatMap { $0.isEmpty ? nil : $0 }
}
