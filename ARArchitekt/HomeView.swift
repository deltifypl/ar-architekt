import SwiftUI
import UniformTypeIdentifiers

struct HomeView: View {
    @EnvironmentObject var app: AppState
    @EnvironmentObject var library: ModelLibrary
    @State private var importing = false
    @State private var showHelp = false
    @State private var scaleCheck: ScaleCheck?
    @State private var errorText: String?

    struct ScaleCheck: Identifiable {
        let id = UUID()
        let item: ModelItem
        let size: SIMD3<Float>

        var suspicious: Bool {
            let m = max(size.x, size.y, size.z)
            return m > 30 || m < 0.05
        }
    }

    private var importTypes: [UTType] {
        [.usdz] + (UTType(filenameExtension: "reality").map { [$0] } ?? [])
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Button { app.startScan() } label: {
                        row("Skanuj pokój", "LiDAR: ściany, drzwi i okna w kilkadziesiąt sekund", "viewfinder")
                    }
                    .disabled(!app.roomPlanSupported)
                    if !app.roomPlanSupported {
                        Text("Ten telefon nie ma skanera LiDAR — użyj ręcznego obrysu.")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                    Button { app.startOutline() } label: {
                        row("Obrysuj pokój ręcznie", "Zaznacz narożniki na podłodze — każdy iPhone z ARKit", "skew")
                    }
                    Button { app.startFit() } label: {
                        row("Wstaw w otwór lub między ściany", "Wskaż dwa dolne rogi, a model sam stanie na miejscu", "arrow.left.and.right")
                    }
                    Button { app.startFree() } label: {
                        row("Bez pokoju", "Tylko wstawianie modeli na podłogę", "cube.transparent")
                    }
                } header: {
                    Text("1. Pokój")
                }

                Section {
                    ForEach(library.items) { item in
                        HStack {
                            Image(systemName: item.symbol).frame(width: 28)
                            VStack(alignment: .leading) {
                                Text(item.name)
                                let s = library.scale(for: item)
                                if s != 1 {
                                    Text("korekta skali × \(String(format: "%g", s))")
                                        .font(.caption).foregroundStyle(.secondary)
                                }
                            }
                            Spacer()
                            if library.selected?.id == item.id {
                                Image(systemName: "checkmark").foregroundStyle(.tint)
                            }
                        }
                        .contentShape(Rectangle())
                        .onTapGesture { library.selectedID = item.id }
                        .swipeActions {
                            if item.isFile {
                                Button(role: .destructive) { library.delete(item) } label: {
                                    Label("Usuń", systemImage: "trash")
                                }
                            }
                        }
                    }
                    Button { importing = true } label: {
                        Label("Dodaj model USDZ…", systemImage: "square.and.arrow.down")
                    }
                } header: {
                    Text("2. Modele")
                } footer: {
                    Text("Pliki USDZ z Plików, AirDropa lub iCloud. GLB, FBX i OBJ przekonwertujesz za darmo w Reality Converter (Mac) albo w Blenderze (eksport USD).")
                }
            }
            .navigationTitle("AR Architekt")
            .toolbar {
                Button { showHelp = true } label: { Image(systemName: "questionmark.circle") }
            }
            .fileImporter(isPresented: $importing, allowedContentTypes: importTypes) { result in
                handleImport(result)
            }
            .sheet(isPresented: $showHelp) { HelpView() }
            .alert("Sprawdź wymiary",
                   isPresented: Binding(get: { scaleCheck != nil }, set: { if !$0 { scaleCheck = nil } }),
                   presenting: scaleCheck) { check in
                Button("Wymiary są dobre") {}
                Button("Model był w cm (× 0,01)") { library.setScale(0.01, for: check.item) }
                Button("Model był w mm (× 0,001)") { library.setScale(0.001, for: check.item) }
            } message: { check in
                Text("Szerokość \(num(check.size.x)) m, głębokość \(num(check.size.z)) m, wysokość \(num(check.size.y)) m."
                     + (check.suspicious ? "\n\nTo wygląda na błąd jednostek." : ""))
            }
            .alert("Błąd",
                   isPresented: Binding(get: { errorText != nil }, set: { if !$0 { errorText = nil } })) {
                Button("OK") {}
            } message: {
                Text(errorText ?? "")
            }
        }
    }

    private func row(_ title: String, _ subtitle: String, _ symbol: String) -> some View {
        HStack(spacing: 14) {
            Image(systemName: symbol).font(.title2).frame(width: 32)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.headline)
                Text(subtitle).font(.caption).foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 4)
    }

    private func handleImport(_ result: Result<URL, Error>) {
        do {
            let url = try result.get()
            let item = try library.importFile(from: url)
            let loaded = try ModelFactory.make(item, scale: 1)
            scaleCheck = ScaleCheck(item: item, size: loaded.size)
        } catch {
            errorText = error.localizedDescription
        }
    }
}

struct HelpView: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section("Skan pokoju (LiDAR)") {
                    Text("Stań w rogu, celuj w ściany i obchodź pokój powoli. Pokaż wszystkie narożniki, drzwi i okna. Na koniec „Zakończ skan”.")
                }
                Section("Ręczny obrys") {
                    Text("Najpierw porusz telefonem nad podłogą, aż pojawi się siatka. Celuj krzyżykiem w miejsce, gdzie ściana styka się z podłogą w narożniku, i stuknij „Dodaj narożnik”. Przejdź kolejno po narożnikach. Na pierwszym narożniku obrys zamknie się sam.")
                }
                Section("Wstawianie modelu") {
                    Text("Wybierz model na dole ekranu i stuknij podłogę.")
                    Text("Przesuwaj jednym palcem, obracaj dwoma.")
                    Text("„Do ściany” obraca model tyłem do najbliższej ściany i dosuwa go do niej.")
                    Text("Cofnij się o 2–3 kroki, żeby zobaczyć całość w skali 1:1.")
                }
                Section("Między dwa punkty") {
                    Text("Wskaż dwa dolne rogi otworu albo wnęki, tam gdzie ściana styka się z podłogą. Celuj krzyżykiem albo stuknij palcem. Model stanie między nimi w skali 1:1, a aplikacja pokaże, czy się mieści.")
                    Text("Celuj z 1–2 metrów i najpierw porusz powoli telefonem nad podłogą. Pomiar jest orientacyjny, nie zamawiaj na jego podstawie.")
                }
                Section("Pliki od architektów") {
                    Text("Aplikacja czyta USDZ. SketchUp, Revit, Archicad, Rhino → eksport do GLB/FBX/OBJ → darmowy Reality Converter (Mac) albo Blender → USDZ.")
                    Text("Jednostki: metry, oś Y w górę. Po imporcie aplikacja pokaże wymiary — jeśli wyjdzie 80 m albo 3 mm, wybierz korektę cm/mm.")
                }
            }
            .navigationTitle("Instrukcja")
            .toolbar { Button("Gotowe") { dismiss() } }
        }
    }
}
