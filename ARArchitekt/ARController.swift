import ARKit
import RealityKit
import SwiftUI
import Combine

enum ARPhase {
    case outline   // ręczne zaznaczanie narożników
    case place     // wstawianie modeli
    case fit       // wstawianie między dwa wskazane punkty
}

struct SnapshotImage: Identifiable {
    let id = UUID()
    let image: UIImage
}

/// Jeden ARView i jedna sesja ARKit na całą aplikację (współdzielona też ze skanem RoomPlan).
@MainActor
final class ARController: NSObject, ObservableObject {
    let arView: ARView
    let library: ModelLibrary

    @Published var phase: ARPhase = .place
    @Published private(set) var room: RoomOutline?
    @Published private(set) var cornerCount = 0
    @Published private(set) var liveLength = ""
    @Published private(set) var hint = ""
    @Published private(set) var selectedInfo: String?
    @Published private(set) var modelCount = 0
    @Published private(set) var fit: ItemFit?          // wynik po wskazaniu dwóch punktów
    @Published private(set) var fitCount = 0
    @Published var fitAlign: ItemFit.Align = .center { didSet { if fitAlign != oldValue { applyFit(animated: true) } } }
    @Published var fitDepth: ItemFit.Depth = .opening { didSet { if fitDepth != oldValue { applyFit(animated: true) } } }
    @Published var message: String?
    @Published var snapshot: SnapshotImage?
    @Published var showRoom = true { didSet { roomAnchor.isEnabled = showRoom } }
    @Published var occlusion = false { didSet { applyOcclusion() } }

    private let roomAnchor = AnchorEntity(world: .zero)
    private let modelsAnchor = AnchorEntity(world: .zero)
    private let outlineAnchor = AnchorEntity(world: .zero)
    private let aimAnchor = AnchorEntity(world: .zero)
    private let previewLine = RoomVisualizer.line(.zero, .zero, .white, 0.01)
    private let aimMarker = RoomVisualizer.marker(.zero, color: .white, radius: 0.015)
    private let coaching = ARCoachingOverlayView()

    private var corners: [SIMD3<Float>] = []
    private var aim: SIMD3<Float>?
    private var fitPoints: [SIMD3<Float>] = []
    private var fitCamera = SIMD3<Float>.zero
    private var fitEntity: ModelEntity?
    private var selected: ModelEntity?
    private var sizes: [ObjectIdentifier: SIMD3<Float>] = [:]
    private var names: [ObjectIdentifier: String] = [:]
    private var updateSub: Cancellable?
    private var frameCounter = 0

    var hasLiDAR: Bool { ARWorldTrackingConfiguration.supportsSceneReconstruction(.mesh) }

    init(library: ModelLibrary) {
        self.library = library
        arView = ARView(frame: .zero, cameraMode: .ar, automaticallyConfigureSession: false)
        super.init()

        for anchor in [roomAnchor, modelsAnchor, outlineAnchor, aimAnchor] {
            arView.scene.addAnchor(anchor)
        }
        aimAnchor.addChild(previewLine)
        aimAnchor.addChild(aimMarker)
        aimAnchor.isEnabled = false

        coaching.session = arView.session
        coaching.goal = .horizontalPlane
        coaching.activatesAutomatically = true
        coaching.translatesAutoresizingMaskIntoConstraints = false
        arView.addSubview(coaching)
        NSLayoutConstraint.activate([
            coaching.topAnchor.constraint(equalTo: arView.topAnchor),
            coaching.bottomAnchor.constraint(equalTo: arView.bottomAnchor),
            coaching.leadingAnchor.constraint(equalTo: arView.leadingAnchor),
            coaching.trailingAnchor.constraint(equalTo: arView.trailingAnchor),
        ])

        arView.addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(handleTap(_:))))

        updateSub = arView.scene.subscribe(to: SceneEvents.Update.self) { [weak self] _ in
            MainActor.assumeIsolated { self?.onFrame() }
        }
    }

    // MARK: - Tryby

    func startOutline() {
        clearAll()
        setRoom(nil)
        phase = .outline
        runTracking(reset: true)
        updateHint()
    }

    func startFree() {
        clearAll()
        setRoom(nil)
        phase = .place
        runTracking(reset: true)
        updateHint()
    }

    func startFitFromHome() {
        startFree()
        startFit()
    }

    /// Po skanie RoomPlan: bez resetu, żeby zachować współrzędne ścian.
    func start(with room: RoomOutline) {
        clearAll()
        setRoom(room)
        phase = .place
        runTracking(reset: false)
        updateHint()
    }

    func pause() {
        arView.session.pause()
    }

    private func runTracking(reset: Bool) {
        let config = ARWorldTrackingConfiguration()
        config.planeDetection = [.horizontal, .vertical]
        config.environmentTexturing = .automatic
        if hasLiDAR { config.sceneReconstruction = .mesh }
        if ARWorldTrackingConfiguration.supportsFrameSemantics(.personSegmentationWithDepth) {
            config.frameSemantics.insert(.personSegmentationWithDepth)   // ludzie zasłaniają model
        }
        arView.session.run(config, options: reset ? [.resetTracking, .removeExistingAnchors] : [])
        applyOcclusion()
    }

    private func applyOcclusion() {
        if occlusion && hasLiDAR {
            arView.environment.sceneUnderstanding.options.insert(.occlusion)
        } else {
            arView.environment.sceneUnderstanding.options.remove(.occlusion)
        }
    }

    private func setRoom(_ r: RoomOutline?) {
        room = r
        for c in Array(roomAnchor.children) { c.removeFromParent() }
        if let r { roomAnchor.addChild(RoomVisualizer.make(r)) }
        roomAnchor.isEnabled = showRoom
    }

    private func clearAll() {
        clearModels()
        corners = []
        cornerCount = 0
        liveLength = ""
        fitEntity = nil
        fitPoints = []
        fitCount = 0
        fit = nil
        for c in Array(outlineAnchor.children) { c.removeFromParent() }
    }

    // MARK: - Dotknięcia

    @objc private func handleTap(_ g: UITapGestureRecognizer) {
        let pt = g.location(in: arView)
        switch phase {
        case .outline:
            guard let p = raycastFloor(pt) else {
                message = "Nie widzę podłogi w tym miejscu — porusz powoli telefonem."
                return
            }
            addCorner(p)
        case .fit:
            guard fitPoints.count < 2 else { return }
            guard let p = fitFloorPoint(pt) else {
                message = "Nie widzę tam podłogi. Porusz powoli telefonem i spróbuj jeszcze raz."
                return
            }
            addFitPoint(p)
        case .place:
            if let hit = arView.entity(at: pt), let root = modelRoot(of: hit) {
                select(root)
                return
            }
            guard let p = raycastFloor(pt) else {
                message = "Nie widzę podłogi — celuj w podłogę i porusz powoli telefonem."
                return
            }
            placeSelectedItem(at: p)
        }
    }

    private func modelRoot(of e: Entity) -> ModelEntity? {
        var cur: Entity? = e
        while let c = cur {
            if c.parent === modelsAnchor, let m = c as? ModelEntity { return m }
            cur = c.parent
        }
        return nil
    }

    private func raycastFloor(_ pt: CGPoint) -> SIMD3<Float>? {
        let hit = arView.raycast(from: pt, allowing: .existingPlaneGeometry, alignment: .horizontal).first
            ?? arView.raycast(from: pt, allowing: .estimatedPlane, alignment: .horizontal).first
        guard let hit else { return nil }
        let t = hit.worldTransform.columns.3
        var p = SIMD3<Float>(t.x, t.y, t.z)
        if let room, abs(p.y - room.floorY) < 0.25 { p.y = room.floorY }
        return p
    }

    // MARK: - Ręczny obrys

    func addCornerAtAim() {
        guard let aim else {
            message = "Wyceluj krzyżykiem w podłogę przy narożniku."
            return
        }
        addCorner(aim)
    }

    private func addCorner(_ point: SIMD3<Float>) {
        var p = point
        if let first = corners.first {
            p.y = first.y
            if corners.count >= 3, simd_distance(p, first) < 0.2 {
                closeOutline()
                return
            }
        }
        corners.append(p)
        rebuildOutline()
    }

    func undoCorner() {
        guard !corners.isEmpty else { return }
        corners.removeLast()
        rebuildOutline()
    }

    func closeOutline() {
        guard corners.count >= 3 else {
            message = "Potrzebne są co najmniej 3 narożniki."
            return
        }
        let r = RoomOutline.fromCorners(corners)
        corners = []
        rebuildOutline()
        setRoom(r)
        phase = .place
        aimAnchor.isEnabled = false
        updateHint()
    }

    private func rebuildOutline() {
        for c in Array(outlineAnchor.children) { c.removeFromParent() }
        for (i, p) in corners.enumerated() {
            outlineAnchor.addChild(RoomVisualizer.marker(p))
            if i > 0 {
                outlineAnchor.addChild(RoomVisualizer.line(corners[i - 1], p, RoomVisualizer.wallColor, 0.012))
            }
        }
        cornerCount = corners.count
        updateHint()
    }

    // MARK: - Wstawianie między dwa punkty

    func startFit() {
        guard library.selected != nil else { return }
        select(nil)
        phase = .fit
        resetFitPoints()
    }

    /// Pierwszy punkt wyznacza wysokość podłogi, drugi liczymy na tej samej płaszczyźnie:
    /// dwa niezależne trafienia na różnych wysokościach zafałszowałyby szerokość.
    private func fitFloorPoint(_ pt: CGPoint) -> SIMD3<Float>? {
        guard let first = fitPoints.first else { return raycastFloor(pt) }
        guard let ray = arView.ray(through: pt) else { return nil }
        return ItemFit.floorHit(origin: ray.origin, direction: ray.direction, y: first.y)
    }

    func addFitPointAtAim() {
        guard let aim else {
            message = "Wyceluj krzyżykiem w podłogę."
            return
        }
        addFitPoint(aim)
    }

    private func addFitPoint(_ p: SIMD3<Float>) {
        guard fitPoints.count < 2 else { return }
        if let first = fitPoints.first, simd_distance(first, p) < ItemFit.minGap {
            message = "Punkty są za blisko siebie. Wskaż drugi koniec."
            return
        }
        if fitPoints.isEmpty {
            fitPoints = [p]
        } else {
            guard let item = library.selected else { return }
            fitPoints.append(p)
            fitCamera = arView.cameraTransform.translation
            do {
                let loaded = try insert(item)
                fitEntity = loaded.entity
                fitAlign = .center
                fitDepth = ItemFit.defaultDepth(for: loaded.size)
                applyFit(animated: false)
                UINotificationFeedbackGenerator().notificationOccurred(.success)
            } catch {
                fitPoints.removeLast()
                message = "Nie udało się wczytać modelu: \(error.localizedDescription)"
            }
        }
        rebuildFitMarkers()
    }

    private func applyFit(animated: Bool) {
        guard fitPoints.count == 2, let e = fitEntity, let size = sizes[ObjectIdentifier(e)],
              let f = ItemFit(fitPoints[0], fitPoints[1], size: size, camera: fitCamera, align: fitAlign, depth: fitDepth) else { return }
        fit = f
        let t = Transform(scale: .one, rotation: simd_quatf(angle: f.yaw, axis: [0, 1, 0]), translation: f.position)
        if animated { e.move(to: t, relativeTo: nil, duration: 0.3) } else { e.setTransformMatrix(t.matrix, relativeTo: nil) }
    }

    /// Wskazywanie od nowa; wstawiony już model znika.
    func resetFitPoints() {
        if let e = fitEntity { remove(e) }
        fitEntity = nil
        fitPoints = []
        fit = nil
        rebuildFitMarkers()
    }

    func finishFit() {
        let done = fitEntity
        fitEntity = nil
        fitPoints = []
        fit = nil
        rebuildFitMarkers()
        phase = .place
        updateHint()
        if let done { select(done) }
    }

    private func rebuildFitMarkers() {
        for c in Array(outlineAnchor.children) { c.removeFromParent() }
        for p in fitPoints { outlineAnchor.addChild(RoomVisualizer.marker(p)) }
        if fitPoints.count == 2 {
            outlineAnchor.addChild(RoomVisualizer.line(fitPoints[0], fitPoints[1], RoomVisualizer.wallColor, 0.008))
        }
        fitCount = fitPoints.count
        updateHint()
    }

    #if DEBUG
    /// Podgląd wyniku w symulatorze, gdzie ARKit nie działa: uruchom z argumentem -fitDemo.
    func fitDemo() {
        library.selectedID = "builtin:door"
        startFitFromHome()
        arView.cameraMode = .nonAR
        arView.environment.background = .color(.darkGray)
        coaching.activatesAutomatically = false
        let cam = AnchorEntity(world: .zero)
        let lens = PerspectiveCamera()
        lens.look(at: [0, -0.4, -3.4], from: .zero, relativeTo: nil)
        let light = DirectionalLight()
        light.light.intensity = 3000
        light.look(at: [0, -1, -3], from: [1, 1, 0], relativeTo: nil)
        cam.addChild(lens)
        cam.addChild(light)
        arView.scene.addAnchor(cam)
        addFitPoint([-0.5, -1.3, -3.2])
        addFitPoint([0.55, -1.3, -3.6])
    }
    #endif

    // MARK: - Co klatkę

    private func onFrame() {
        frameCounter += 1
        guard frameCounter % 3 == 0 else { return }

        guard phase == .outline || (phase == .fit && fitPoints.count < 2) else {
            aimAnchor.isEnabled = false
            refreshSelectedInfo()
            return
        }
        aimAnchor.isEnabled = true
        guard arView.bounds.width > 0,
              var p = aimedPoint() else {
            aim = nil
            aimMarker.isEnabled = false
            previewLine.isEnabled = false
            if !liveLength.isEmpty { liveLength = "" }
            return
        }
        if let first = corners.first { p.y = first.y }
        aim = p
        aimMarker.isEnabled = true
        aimMarker.position = p

        var text = ""
        if let last = phase == .fit ? fitPoints.last : corners.last {
            previewLine.isEnabled = true
            RoomVisualizer.update(line: previewLine, last, p)
            let len = simd_distance(SIMD2(last.x, last.z), SIMD2(p.x, p.z))
            text = "\(num(len)) m"
            if corners.count >= 3, let first = corners.first, simd_distance(p, first) < 0.2 {
                text += " · zamknij obrys"
            }
        } else {
            previewLine.isEnabled = false
        }
        if liveLength != text { liveLength = text }
    }

    private func aimedPoint() -> SIMD3<Float>? {
        let center = CGPoint(x: arView.bounds.midX, y: arView.bounds.midY)
        return phase == .fit ? fitFloorPoint(center) : raycastFloor(center)
    }

    // MARK: - Modele

    private func insert(_ item: ModelItem) throws -> LoadedModel {
        let loaded = try ModelFactory.make(item, scale: library.scale(for: item))
        let e = loaded.entity
        modelsAnchor.addChild(e)
        _ = arView.installGestures([.translation, .rotation], for: e)
        sizes[ObjectIdentifier(e)] = loaded.size
        names[ObjectIdentifier(e)] = item.name
        modelCount = modelsAnchor.children.count
        return loaded
    }

    private func remove(_ e: ModelEntity) {
        sizes[ObjectIdentifier(e)] = nil
        names[ObjectIdentifier(e)] = nil
        e.removeFromParent()
        modelCount = modelsAnchor.children.count
    }

    private func placeSelectedItem(at p: SIMD3<Float>) {
        guard let item = library.selected else { return }
        do {
            let e = try insert(item).entity
            let cam = arView.cameraTransform.translation
            let yaw = atan2(cam.x - p.x, cam.z - p.z)          // przodem do oglądającego
            e.transform = Transform(scale: .one, rotation: simd_quatf(angle: yaw, axis: [0, 1, 0]), translation: p)
            select(e)
            if let room, let near = room.nearestWall(to: p), near.distance < 0.8 {
                message = "Blisko ściany — stuknij „Do ściany”, aby dosunąć."
            }
        } catch {
            message = "Nie udało się wczytać modelu: \(error.localizedDescription)"
        }
    }

    private func select(_ e: ModelEntity?) {
        selected?.findEntity(named: "selection")?.removeFromParent()
        selected = e
        if let e, let s = sizes[ObjectIdentifier(e)] {
            var mat = UnlitMaterial(color: .systemBlue)
            mat.blending = .transparent(opacity: .init(floatLiteral: 0.35))
            let h = ModelEntity(mesh: .generatePlane(width: s.x + 0.06, depth: s.z + 0.06, cornerRadius: 0.03),
                                materials: [mat])
            h.name = "selection"
            h.position = [0, 0.004, 0]
            e.addChild(h)
        }
        refreshSelectedInfo()
    }

    private func refreshSelectedInfo() {
        guard let e = selected, e.parent != nil, let s = sizes[ObjectIdentifier(e)] else {
            if selectedInfo != nil { selectedInfo = nil }
            return
        }
        var text = "\(names[ObjectIdentifier(e)] ?? "Model") · \(num(s.x)) × \(num(s.z)) m, wys. \(num(s.y)) m"
        if let room, let near = room.nearestWall(to: e.position(relativeTo: nil)) {
            text += "\nDo najbliższej ściany ≈ \(num(max(0, near.distance - s.z / 2))) m"
        }
        if text != selectedInfo { selectedInfo = text }
    }

    /// Obraca model tyłem do najbliższej ściany i dosuwa go do niej, nie wychodząc poza jej długość.
    func snapSelectedToWall() {
        guard let e = selected, let s = sizes[ObjectIdentifier(e)] else { return }
        guard let room else {
            message = "Najpierw zeskanuj albo obrysuj pokój."
            return
        }
        let p = e.position(relativeTo: nil)
        guard let near = room.nearestWall(to: p) else { return }
        let wall = room.walls[near.index]

        var d = wall.end - wall.start
        d.y = 0
        let len = simd_length(d)
        guard len > 0.01 else { return }
        d /= len
        var n = SIMD3<Float>(-d.z, 0, d.x)                         // normalna ściany
        let toP = SIMD3<Float>(p.x - near.point.x, 0, p.z - near.point.z)
        if simd_dot(toP, n) < 0 { n = -n }                          // w stronę modelu (do wnętrza)

        let half = s.x / 2
        var t = simd_dot(SIMD3(p.x - wall.start.x, 0, p.z - wall.start.z), d)
        t = len > s.x ? min(max(t, half), len - half) : len / 2
        let base = wall.start + d * t
        let offset = s.z / 2 + 0.003
        let target = SIMD3<Float>(base.x + n.x * offset, room.floorY, base.z + n.z * offset)
        let yaw = atan2(n.x, n.z)                                    // przód modelu (+Z) od ściany

        e.move(to: Transform(scale: e.scale, rotation: simd_quatf(angle: yaw, axis: [0, 1, 0]), translation: target),
               relativeTo: nil, duration: 0.35)
    }

    func rotateSelected() {
        guard let e = selected else { return }
        var t = e.transform
        t.rotation = simd_quatf(angle: .pi / 2, axis: [0, 1, 0]) * t.rotation
        e.move(to: t, relativeTo: e.parent, duration: 0.25)
    }

    func deleteSelected() {
        guard let e = selected else { return }
        remove(e)
        selected = nil
        refreshSelectedInfo()
    }

    func clearModels() {
        for c in Array(modelsAnchor.children) { c.removeFromParent() }
        sizes = [:]
        names = [:]
        selected = nil
        modelCount = 0
        refreshSelectedInfo()
    }

    func takeSnapshot() {
        let keep = selected
        select(nil)
        arView.snapshot(saveToHDR: false) { [weak self] image in
            MainActor.assumeIsolated {
                guard let self else { return }
                if let keep, keep.parent != nil { self.select(keep) }
                if let image { self.snapshot = SnapshotImage(image: image) }
            }
        }
    }

    private func updateHint() {
        switch phase {
        case .outline:
            if corners.isEmpty {
                hint = "Wyceluj krzyżykiem w narożnik pokoju przy podłodze i stuknij „Dodaj narożnik”."
            } else if corners.count < 3 {
                hint = "Przejdź do kolejnego narożnika (dodane: \(corners.count))."
            } else {
                hint = "Dodaj kolejne narożniki albo wyceluj w pierwszy, aby zamknąć obrys."
            }
        case .fit:
            switch fitPoints.count {
            case 0: hint = "Wyceluj w pierwszy dolny róg, tam gdzie ściana styka się z podłogą, i dodaj punkt."
            case 1: hint = "Teraz drugi dolny róg."
            default: hint = "Wymiary z telefonu są orientacyjne. Przed zamówieniem zmierz miarką."
            }
        case .place:
            if let room {
                var t = "Pokój: \(room.walls.count) ścian"
                if let a = room.area { t += ", \(num(a)) m²" }
                hint = t + ". Wybierz model i stuknij podłogę."
            } else {
                hint = "Wybierz model i stuknij podłogę. Przesuwaj jednym palcem, obracaj dwoma."
            }
        }
    }
}

struct ARViewContainer: UIViewRepresentable {
    let arView: ARView
    func makeUIView(context: Context) -> ARView { arView }
    func updateUIView(_ uiView: ARView, context: Context) {}
}
