import Foundation

enum BuiltinModel: String, CaseIterable {
    case cube, door, wardrobe, sofa

    var title: String {
        switch self {
        case .cube: return "Kostka 1 m (test skali)"
        case .door: return "Drzwi 90 × 210"
        case .wardrobe: return "Szafa 120 × 60 × 220"
        case .sofa: return "Sofa 200 × 90"
        }
    }

    var symbol: String {
        switch self {
        case .cube: return "cube"
        case .door: return "door.left.hand.closed"
        case .wardrobe: return "cabinet"
        case .sofa: return "sofa"
        }
    }
}

struct ModelItem: Identifiable, Hashable {
    enum Source: Hashable {
        case builtin(BuiltinModel)
        case file(URL)
    }

    let id: String
    let name: String
    let source: Source

    var isFile: Bool {
        if case .file = source { return true }
        return false
    }

    var symbol: String {
        switch source {
        case .builtin(let b): return b.symbol
        case .file: return "shippingbox"
        }
    }
}

/// Modele wbudowane + pliki USDZ zaimportowane do Documents/Modele.
@MainActor
final class ModelLibrary: ObservableObject {
    @Published private(set) var items: [ModelItem] = []
    @Published var selectedID: String?

    private let scalesKey = "modelScales"

    static var folder: URL {
        let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Modele", isDirectory: true)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }

    init() {
        reload()
        selectedID = items.first?.id
    }

    var selected: ModelItem? {
        items.first { $0.id == selectedID } ?? items.first
    }

    func reload() {
        let builtins = BuiltinModel.allCases.map {
            ModelItem(id: "builtin:\($0.rawValue)", name: $0.title, source: .builtin($0))
        }
        let urls = (try? FileManager.default.contentsOfDirectory(at: Self.folder, includingPropertiesForKeys: nil)) ?? []
        let files = urls
            .filter { ["usdz", "reality"].contains($0.pathExtension.lowercased()) }
            .sorted { $0.lastPathComponent.localizedStandardCompare($1.lastPathComponent) == .orderedAscending }
            .map {
                ModelItem(id: "file:\($0.lastPathComponent)",
                          name: $0.deletingPathExtension().lastPathComponent,
                          source: .file($0))
            }
        items = files + builtins
    }

    @discardableResult
    func importFile(from url: URL) throws -> ModelItem {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }

        let base = url.deletingPathExtension().lastPathComponent
        let ext = url.pathExtension
        var dest = Self.folder.appendingPathComponent(url.lastPathComponent)
        var n = 2
        while FileManager.default.fileExists(atPath: dest.path) {
            dest = Self.folder.appendingPathComponent("\(base) \(n).\(ext)")
            n += 1
        }
        try FileManager.default.copyItem(at: url, to: dest)
        reload()
        guard let item = items.first(where: { $0.id == "file:\(dest.lastPathComponent)" }) else {
            throw ModelError(errorDescription: "Nie udało się dodać pliku do biblioteki.")
        }
        selectedID = item.id
        return item
    }

    func delete(_ item: ModelItem) {
        guard case .file(let url) = item.source else { return }
        try? FileManager.default.removeItem(at: url)
        setScale(1, for: item)
        reload()
        if selectedID == item.id { selectedID = items.first?.id }
    }

    /// Korekta jednostek (np. model wyeksportowany w cm → 0,01).
    func scale(for item: ModelItem) -> Float {
        let d = UserDefaults.standard.dictionary(forKey: scalesKey)
        return (d?[item.id] as? Double).map(Float.init) ?? 1
    }

    func setScale(_ s: Float, for item: ModelItem) {
        var d = UserDefaults.standard.dictionary(forKey: scalesKey) ?? [:]
        d[item.id] = Double(s)
        UserDefaults.standard.set(d, forKey: scalesKey)
        objectWillChange.send()
    }
}

struct ModelError: LocalizedError {
    let errorDescription: String?
}
