import Foundation
import simd
import RoomPlan

/// Ściana opisana odcinkiem na podłodze + wysokością (współrzędne świata ARKit, metry).
struct RoomWall {
    var start: SIMD3<Float>
    var end: SIMD3<Float>
    var height: Float

    var length: Float { simd_distance(start, end) }
}

struct RoomOpening {
    enum Kind { case door, window }
    var transform: simd_float4x4
    var size: SIMD3<Float>
    var kind: Kind
}

/// Granice pokoju — ze skanu RoomPlan albo z ręcznie zaznaczonych narożników.
struct RoomOutline {
    enum Source { case scan, manual }

    var walls: [RoomWall]
    var openings: [RoomOpening]
    var floorY: Float
    var area: Float?
    var source: Source

    static func from(captured room: CapturedRoom) -> RoomOutline {
        var walls: [RoomWall] = []
        var bottoms: [Float] = []
        for w in room.walls {
            let t = w.transform
            let c = SIMD3<Float>(t.columns.3.x, t.columns.3.y, t.columns.3.z)
            var x = SIMD3<Float>(t.columns.0.x, 0, t.columns.0.z)
            guard simd_length(x) > 1e-4 else { continue }
            x = simd_normalize(x)
            let half = w.dimensions.x / 2
            let h = w.dimensions.y
            let bottom = c.y - h / 2
            bottoms.append(bottom)
            walls.append(RoomWall(start: SIMD3(c.x - x.x * half, bottom, c.z - x.z * half),
                                  end: SIMD3(c.x + x.x * half, bottom, c.z + x.z * half),
                                  height: h))
        }
        var floorY = bottoms.min() ?? 0
        if let floor = room.floors.first { floorY = floor.transform.columns.3.y }
        for i in walls.indices {
            walls[i].start.y = floorY
            walls[i].end.y = floorY
        }
        let openings =
            room.doors.map { RoomOpening(transform: $0.transform, size: $0.dimensions, kind: .door) }
            + room.openings.map { RoomOpening(transform: $0.transform, size: $0.dimensions, kind: .door) }
            + room.windows.map { RoomOpening(transform: $0.transform, size: $0.dimensions, kind: .window) }
        return RoomOutline(walls: walls, openings: openings, floorY: floorY, area: nil, source: .scan)
    }

    static func fromCorners(_ corners: [SIMD3<Float>], height: Float = 2.6) -> RoomOutline {
        let floorY = corners.map(\.y).reduce(0, +) / Float(max(corners.count, 1))
        let pts = corners.map { SIMD3<Float>($0.x, floorY, $0.z) }
        var walls: [RoomWall] = []
        for i in pts.indices {
            walls.append(RoomWall(start: pts[i], end: pts[(i + 1) % pts.count], height: height))
        }
        // pole wielokąta (wzór Gaussa) w płaszczyźnie XZ
        var s: Float = 0
        for i in pts.indices {
            let a = pts[i], b = pts[(i + 1) % pts.count]
            s += a.x * b.z - b.x * a.z
        }
        return RoomOutline(walls: walls, openings: [], floorY: floorY, area: abs(s) / 2, source: .manual)
    }

    /// Najbliższa ściana do punktu (odległość liczona na podłodze).
    func nearestWall(to p: SIMD3<Float>) -> (index: Int, point: SIMD3<Float>, distance: Float)? {
        var best: (index: Int, point: SIMD3<Float>, distance: Float)?
        let q = SIMD2<Float>(p.x, p.z)
        for (i, w) in walls.enumerated() {
            let a = SIMD2<Float>(w.start.x, w.start.z)
            let b = SIMD2<Float>(w.end.x, w.end.z)
            let ab = b - a
            let len2 = simd_length_squared(ab)
            guard len2 > 1e-6 else { continue }
            let t = min(max(simd_dot(q - a, ab) / len2, 0), 1)
            let c = a + ab * t
            let d = simd_distance(q, c)
            if best == nil || d < best!.distance {
                best = (i, SIMD3(c.x, floorY, c.y), d)
            }
        }
        return best
    }
}
