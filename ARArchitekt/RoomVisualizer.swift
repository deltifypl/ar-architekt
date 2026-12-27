import RealityKit
import UIKit
import simd

/// Rysuje granice pokoju: krawędzie ścian, półprzezroczyste ściany, obrysy drzwi i okien.
@MainActor
enum RoomVisualizer {
    static let wallColor = UIColor.systemCyan

    static func make(_ room: RoomOutline) -> Entity {
        let root = Entity()
        root.name = "room"

        var fill = UnlitMaterial(color: wallColor)
        fill.blending = .transparent(opacity: .init(floatLiteral: 0.12))

        for w in room.walls where w.length > 0.01 {
            let up = SIMD3<Float>(0, w.height, 0)
            root.addChild(line(w.start, w.end, wallColor, 0.02))          // linia przy podłodze
            root.addChild(line(w.start + up, w.end + up, wallColor, 0.008))
            root.addChild(line(w.start, w.start + up, wallColor, 0.008))

            let d = w.end - w.start
            let plane = ModelEntity(mesh: .generateBox(size: SIMD3(w.length, w.height, 0.004)), materials: [fill])
            plane.orientation = simd_quatf(angle: atan2(-d.z, d.x), axis: [0, 1, 0])
            plane.position = (w.start + w.end) / 2 + SIMD3(0, w.height / 2, 0)
            root.addChild(plane)
        }

        for o in room.openings {
            let color: UIColor = o.kind == .door ? .systemOrange : .systemYellow
            let hx = o.size.x / 2, hy = o.size.y / 2
            let pts: [SIMD3<Float>] = [(-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy)].map { p in
                let v = o.transform * SIMD4<Float>(p.0, p.1, 0, 1)
                return SIMD3(v.x, v.y, v.z)
            }
            for i in 0..<4 {
                root.addChild(line(pts[i], pts[(i + 1) % 4], color, 0.012))
            }
        }
        return root
    }

    /// Odcinek jako cienki prostopadłościan (długość przez skalę Z — łatwo aktualizować co klatkę).
    static func line(_ a: SIMD3<Float>, _ b: SIMD3<Float>, _ color: UIColor, _ thickness: Float) -> ModelEntity {
        let e = ModelEntity(mesh: .generateBox(size: SIMD3(thickness, thickness, 1)),
                            materials: [UnlitMaterial(color: color)])
        update(line: e, a, b)
        return e
    }

    static func update(line e: Entity, _ a: SIMD3<Float>, _ b: SIMD3<Float>) {
        let d = b - a
        let len = simd_length(d)
        guard len > 1e-4 else {
            e.scale = [1, 1, 0.0001]
            return
        }
        e.position = (a + b) / 2
        e.orientation = simd_quatf(from: [0, 0, 1], to: d / len)
        e.scale = [1, 1, len]
    }

    static func marker(_ p: SIMD3<Float>, color: UIColor = .systemCyan, radius: Float = 0.025) -> ModelEntity {
        let e = ModelEntity(mesh: .generateSphere(radius: radius), materials: [UnlitMaterial(color: color)])
        e.position = p
        return e
    }
}
