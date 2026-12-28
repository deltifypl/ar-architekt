import Foundation
import simd

var failed = 0
func check(_ ok: Bool, _ name: String) { print(ok ? "ok   \(name)" : "BŁĄD \(name)"); if !ok { failed += 1 } }
func near(_ a: SIMD3<Float>, _ b: SIMD3<Float>, _ e: Float = 1e-4) -> Bool { simd_distance(a, b) < e }
typealias V = SIMD3<Float>

/// Położenie punktu modelu (np. lewego przedniego rogu) w świecie.
func world(_ f: ItemFit, _ p: V) -> V { f.position + simd_quatf(angle: f.yaw, axis: [0, 1, 0]).act(p) }

let door = V(0.9, 2.1, 0.05), cam = V(0, 1.5, 0), L = V(-0.46, 0, -2), R = V(0.46, 0, -2)

let c = ItemFit(L, R, size: door, camera: cam, align: .center, depth: .opening)!
check(near(world(c, [0, 0, 0.025]), [0, 0, -2]), "drzwi w otworze: przód równo z linią punktów")
check(near(world(c, [-0.45, 0, 0.025]), [-0.45, 0, -2]), "lewa krawędź modelu po lewej stronie oglądającego")
check(abs(c.gap - 0.92) < 1e-4 && abs(c.clearance - 0.02) < 1e-4, "szerokość otworu i luz")
check(ItemFit(R, L, size: door, camera: cam, align: .left, depth: .opening)! == ItemFit(L, R, size: door, camera: cam, align: .left, depth: .opening)!
      || near(ItemFit(R, L, size: door, camera: cam, align: .left, depth: .opening)!.position, ItemFit(L, R, size: door, camera: cam, align: .left, depth: .opening)!.position), "kolejność punktów bez znaczenia")

let l = ItemFit(L, R, size: door, camera: cam, align: .left, depth: .opening)!
check(near(world(l, [-0.45, 0, 0.025]), L), "do lewej: róg modelu dokładnie w lewym punkcie")
let r = ItemFit(L, R, size: door, camera: cam, align: .right, depth: .opening)!
check(near(world(r, [0.45, 0, 0.025]), R), "do prawej: róg modelu dokładnie w prawym punkcie")

let w = ItemFit(L, R, size: [0.8, 2, 0.6], camera: cam, align: .left, depth: .wall)!
check(near(world(w, [-0.4, 0, -0.3]), L), "przy ścianie: tylny lewy róg w punkcie")

// ściana pod dowolnym kątem i kamera z dowolnej strony
var allOK = true
for i in 0..<72 {
    let a = Float(i) * .pi / 36, q = simd_quatf(angle: a, axis: [0, 1, 0]), off = V(3, -1.2, 5)
    let f = ItemFit(q.act(L) + off, q.act(R) + off, size: door, camera: q.act(cam) + off, align: .left, depth: .opening)!
    if !near(world(f, [-0.45, 0, 0.025]), q.act(L) + off, 1e-3) { allOK = false }
    if simd_dot(simd_quatf(angle: f.yaw, axis: [0, 1, 0]).act([0, 0, 1]), q.act([0, 0, 1])) < 0.999 { allOK = false }
}
check(allOK, "72 kąty ściany: róg w punkcie, przód do oglądającego")

func verdict(_ gap: Float) -> ItemFit.Verdict { ItemFit([0, 0, 0], [gap, 0, 0], size: door, camera: [0, 1, 2], align: .center, depth: .opening)!.verdict }
check(verdict(1.0) == .fits && verdict(0.92) == .tight && verdict(0.88) == .tight && verdict(0.8) == .tooWide, "ocena: mieści się / na styk / za szeroki")
check(ItemFit(L, L + V(0.05, 0, 0), size: door, camera: cam, align: .center, depth: .opening) == nil, "dwa razy to samo miejsce jest odrzucane")
check(ItemFit.defaultDepth(for: door) == .opening && ItemFit.defaultDepth(for: [2, 1, 0.6]) == .wall, "domyślnie drzwi w otwór, meble pod ścianę")

check(near(ItemFit.floorHit(origin: [0, 1.5, 0], direction: simd_normalize([0, -1.5, -2]), y: 0)!, [0, 0, -2]), "promień z kamery trafia w podłogę")
check(ItemFit.floorHit(origin: [0, 1.5, 0], direction: [0, 0.2, -1], y: 0) == nil && ItemFit.floorHit(origin: [0, 1.5, 0], direction: simd_normalize([0, -0.05, -1]), y: 0) == nil, "celowanie nad podłogę lub za daleko jest odrzucane")

print(failed == 0 ? "Wszystko w porządku" : "Błędy: \(failed)")
exit(failed == 0 ? 0 : 1)
