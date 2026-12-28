import Foundation

/// Odczyt pomiaru z ramek dalmierzy. Protokoły na podstawie działających projektów open source:
/// Bosch GLM: github.com/ketan/bosch-glm50c-rangefinder, Leica DISTO: github.com/seichter/d2relay.
enum Ramka {
    static let boschStart = Data([0xc0, 0x55, 0x02, 0x01, 0x00, 0x1a]) // „wysyłaj każdy pomiar”

    /// Wynik w metrach albo nil, gdy ramka nie jest pomiarem.
    static func bosch(_ d: Data) -> Double? {
        let b = [UInt8](d)
        guard b.count >= 11, b.starts(with: [0xc0, 0x55, 0x10, 0x06]) else { return nil }
        return metry(b[7..<11])
    }
    static func leica(_ d: Data) -> Double? { d.count >= 4 ? metry([UInt8](d)[0..<4]) : nil }

    private static func metry(_ b: ArraySlice<UInt8>) -> Double? {
        let v = Double(Float(bitPattern: b.reversed().reduce(UInt32(0)) { $0 << 8 | UInt32($1) }))
        return v.isFinite && v > 0.01 && v < 300 ? v : nil
    }
}
