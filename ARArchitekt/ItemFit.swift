import Foundation
import simd

/// Ustawienie przedmiotu o znanych wymiarach między dwoma punktami wskazanymi na podłodze.
/// Czysta geometria, bez ARKit, żeby dało się ją testować na Macu (Testy/uruchom.sh).
struct ItemFit: Equatable {
    enum Align: String, CaseIterable { case left, center, right }
    enum Depth: String, CaseIterable {
        case opening   // w otworze: przód równo z linią punktów
        case wall      // przy ścianie: tył na linii punktów
    }
    enum Verdict { case fits, tight, tooWide }

    /// Szacowany błąd wskazania bez LiDAR; w tym zakresie nie obiecujemy, że coś się zmieści.
    static let tolerance: Float = 0.03
    static let minGap: Float = 0.1

    let position: SIMD3<Float>   // środek podstawy modelu
    let yaw: Float               // obrót wokół osi Y, przód modelu (+Z) do oglądającego
    let gap: Float
    let clearance: Float         // ujemny = przedmiot szerszy niż odstęp

    /// Kolejność punktów nie ma znaczenia; „lewy” i „prawy” są z perspektywy kamery.
    init?(_ a: SIMD3<Float>, _ b: SIMD3<Float>, size: SIMD3<Float>, camera: SIMD3<Float>, align: Align, depth: Depth) {
        var d = b - a
        d.y = 0
        let gap = simd_length(d)
        guard gap >= Self.minGap else { return nil }
        d /= gap
        let mid = (a + b) / 2
        var n = SIMD3<Float>(-d.z, 0, d.x)
        if simd_dot(SIMD3(camera.x - mid.x, 0, camera.z - mid.z), n) < 0 { n = -n }
        let right = SIMD3<Float>(n.z, 0, -n.x)

        let clearance = gap - size.x
        let along: Float = switch align { case .left: -clearance / 2; case .center: 0; case .right: clearance / 2 }
        let out: Float = switch depth { case .opening: -size.z / 2; case .wall: size.z / 2 }
        position = SIMD3(mid.x, a.y, mid.z) + right * along + n * out
        yaw = atan2(n.x, n.z)
        self.gap = gap
        self.clearance = clearance
    }

    var verdict: Verdict {
        if clearance > Self.tolerance { return .fits }
        return clearance < -Self.tolerance ? .tooWide : .tight
    }

    var text: String {
        switch verdict {
        case .fits: return "Mieści się, luz ok. \(Self.cm(clearance))"
        case .tight: return "Na styk. Sprawdź miarką"
        case .tooWide: return "Za szeroki o ok. \(Self.cm(-clearance))"
        }
    }

    static func cm(_ m: Float) -> String { "\(Int((m * 100).rounded())) cm" }

    /// Cienkie rzeczy (drzwi, ścianki) zwykle idą w otwór, głębsze (meble) pod ścianę.
    static func defaultDepth(for size: SIMD3<Float>) -> Depth { size.z <= 0.25 ? .opening : .wall }

    /// Przecięcie promienia z kamery z poziomą płaszczyzną podłogi.
    static func floorHit(origin: SIMD3<Float>, direction: SIMD3<Float>, y: Float, maxDistance: Float = 10) -> SIMD3<Float>? {
        guard direction.y < -0.01 else { return nil }
        let t = (y - origin.y) / direction.y
        guard t > 0, t * simd_length(direction) <= maxDistance else { return nil }
        return origin + direction * t
    }
}
