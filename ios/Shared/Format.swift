import Foundation

enum Format {
    static let missing = "–"
    private static let locale = Locale(identifier: "es_UY")

    static func number(_ value: Double?, decimals: Int = 0) -> String {
        guard let value else { return missing }
        return value.formatted(.number.precision(.fractionLength(decimals)).locale(locale))
    }

    /// 13, 13,5: a decimal only when there is one.
    static func km(_ value: Double) -> String {
        let tenth = (value * 10).rounded() / 10
        return number(tenth, decimals: tenth == tenth.rounded() ? 0 : 1)
    }

    static func hours(_ value: Double?) -> String {
        guard let value else { return missing }
        let minutes = Int((value * 60).rounded())
        return "\(minutes / 60) h \(String(format: "%02d", minutes % 60))"
    }

    static func pace(_ secondsPerKm: Double) -> String {
        let total = Int(secondsPerKm.rounded())
        return "\(total / 60):\(String(format: "%02d", total % 60))/km"
    }
}

/// The same words the panel uses for each reading (packages/core/src/readings.ts).
enum Reading {
    static func sleep(_ score: Double) -> String {
        switch score {
        case 90...: "Excelente"
        case 80..<90: "Bueno"
        case 60..<80: "Regular"
        default: "Malo"
        }
    }

    static func hrv(_ value: Double, range: [Double]) -> String {
        guard range.count == 2 else { return "" }
        if value < range[0] { return "Bajo tu rango" }
        return value > range[1] ? "Sobre tu rango" : "En tu rango"
    }

    static func battery(_ value: Double) -> String {
        switch value {
        case ...25: "Baja"
        case ...50: "Media"
        case ...75: "Buena"
        default: "Alta"
        }
    }
}

extension Today.Kind {
    var label: String {
        switch self {
        case .quality: "Calidad"
        case .long: "Larga"
        case .easy: "Suave"
        case .test: "Test"
        }
    }
}
