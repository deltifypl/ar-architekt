import RealityKit
import UIKit

struct LoadedModel {
    let entity: ModelEntity
    /// Wymiary w metrach: x = szerokość, y = wysokość, z = głębokość.
    let size: SIMD3<Float>
}

/// Tworzy encję modelu z punktem obrotu na środku podstawy (lekcja z Format Steel:
/// inaczej obiekt „lata” nad podłogą albo wisi w powietrzu).
@MainActor
enum ModelFactory {
    static func make(_ item: ModelItem, scale: Float) throws -> LoadedModel {
        let content: Entity
        switch item.source {
        case .builtin(let b):
            content = builtin(b)
        case .file(let url):
            content = try Entity.load(contentsOf: url)
        }
        content.scale *= SIMD3(repeating: scale)

        let root = ModelEntity()
        root.name = "model"
        root.addChild(content)

        let b = content.visualBounds(relativeTo: root)
        guard !b.isEmpty else {
            throw ModelError(errorDescription: "Model jest pusty albo nie ma geometrii.")
        }
        content.position -= SIMD3(b.center.x, b.min.y, b.center.z)
        let size = b.extents
        let shape = ShapeResource
            .generateBox(size: simd_max(size, SIMD3(repeating: 0.02)))
            .offsetBy(translation: [0, size.y / 2, 0])
        root.collision = CollisionComponent(shapes: [shape])

        for anim in content.availableAnimations {
            content.playAnimation(anim.repeat())
        }
        return LoadedModel(entity: root, size: size)
    }

    // MARK: - Modele wbudowane (do testów bez plików)

    private static func part(_ size: SIMD3<Float>, _ color: UIColor, _ pos: SIMD3<Float>,
                             metal: Bool = false, radius: Float = 0.004) -> ModelEntity {
        let material = SimpleMaterial(color: color, roughness: metal ? 0.25 : 0.7, isMetallic: metal)
        let r = min(radius, size.min() / 2.01)
        let e = ModelEntity(mesh: .generateBox(size: size, cornerRadius: r), materials: [material])
        e.position = pos
        return e
    }

    private static func builtin(_ b: BuiltinModel) -> Entity {
        let root = Entity()
        switch b {
        case .cube:
            root.addChild(part([1, 1, 1], .systemTeal, [0, 0.5, 0], radius: 0))

        case .door:
            let frame = UIColor(white: 0.18, alpha: 1)
            let oak = UIColor(red: 0.72, green: 0.56, blue: 0.38, alpha: 1)
            let steel = UIColor(white: 0.8, alpha: 1)
            root.addChild(part([0.04, 2.14, 0.12], frame, [-0.47, 1.07, 0]))
            root.addChild(part([0.04, 2.14, 0.12], frame, [0.47, 1.07, 0]))
            root.addChild(part([0.98, 0.04, 0.12], frame, [0, 2.12, 0]))
            root.addChild(part([0.9, 2.08, 0.04], oak, [0, 1.04, 0]))
            root.addChild(part([0.12, 0.02, 0.03], steel, [0.36, 1.02, 0.035], metal: true))
            root.addChild(part([0.12, 0.02, 0.03], steel, [0.36, 1.02, -0.035], metal: true))

        case .wardrobe:
            let body = UIColor(white: 0.9, alpha: 1)
            let front = UIColor(white: 0.97, alpha: 1)
            let steel = UIColor(white: 0.75, alpha: 1)
            root.addChild(part([1.2, 2.2, 0.58], body, [0, 1.1, -0.01]))
            root.addChild(part([0.595, 2.18, 0.02], front, [-0.3025, 1.1, 0.29]))
            root.addChild(part([0.595, 2.18, 0.02], front, [0.3025, 1.1, 0.29]))
            root.addChild(part([0.015, 0.3, 0.02], steel, [-0.03, 1.1, 0.31], metal: true))
            root.addChild(part([0.015, 0.3, 0.02], steel, [0.03, 1.1, 0.31], metal: true))

        case .sofa:
            let fabric = UIColor(red: 0.36, green: 0.42, blue: 0.48, alpha: 1)
            let cushion = UIColor(red: 0.42, green: 0.48, blue: 0.54, alpha: 1)
            let leg = UIColor(white: 0.15, alpha: 1)
            for x: Float in [-0.95, 0.95] {
                for z: Float in [-0.4, 0.4] {
                    root.addChild(part([0.04, 0.05, 0.04], leg, [x, 0.025, z]))
                }
            }
            root.addChild(part([2.0, 0.25, 0.9], fabric, [0, 0.175, 0], radius: 0.03))
            root.addChild(part([0.82, 0.14, 0.68], cushion, [-0.42, 0.37, 0.08], radius: 0.04))
            root.addChild(part([0.82, 0.14, 0.68], cushion, [0.42, 0.37, 0.08], radius: 0.04))
            root.addChild(part([1.64, 0.45, 0.2], fabric, [0, 0.52, -0.35], radius: 0.05))
            root.addChild(part([0.18, 0.6, 0.9], fabric, [-0.91, 0.35, 0], radius: 0.05))
            root.addChild(part([0.18, 0.6, 0.9], fabric, [0.91, 0.35, 0], radius: 0.05))
        }
        return root
    }
}
