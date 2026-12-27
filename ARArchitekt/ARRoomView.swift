import SwiftUI

struct ARRoomView: View {
    @EnvironmentObject var app: AppState
    @EnvironmentObject var library: ModelLibrary
    @ObservedObject var ar: ARController
    @State private var showHelp = false

    var body: some View {
        ZStack {
            ARViewContainer(arView: ar.arView)
                .ignoresSafeArea()

            if ar.phase == .outline {
                Image(systemName: "plus")
                    .font(.system(size: 36, weight: .light))
                    .foregroundStyle(.white)
                    .shadow(radius: 3)
                    // środek całego ekranu = punkt, z którego ARController robi raycast
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .ignoresSafeArea()
                    .allowsHitTesting(false)
            }

            VStack(spacing: 10) {
                topBar
                if let msg = ar.message {
                    Text(msg)
                        .font(.footnote.weight(.medium))
                        .padding(10)
                        .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 12))
                        .onTapGesture { ar.message = nil }
                        .task(id: msg) {
                            try? await Task.sleep(for: .seconds(4))
                            if ar.message == msg { ar.message = nil }
                        }
                }
                Spacer()
                if ar.phase == .outline { outlinePanel } else { placePanel }
            }
            .padding()
            .environment(\.colorScheme, .dark)   // czytelne panele na obrazie z kamery
        }
        .sheet(item: $ar.snapshot) { snap in
            ShareSheet(items: [snap.image])
        }
        .sheet(isPresented: $showHelp) { HelpView() }
    }

    private var topBar: some View {
        HStack(alignment: .top, spacing: 10) {
            Button { app.goHome() } label: {
                Image(systemName: "xmark").font(.headline).frame(width: 44, height: 44)
                    .background(.ultraThinMaterial, in: Circle())
            }
            Text(ar.hint)
                .font(.footnote)
                .padding(10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 12))
            Menu {
                if ar.room != nil {
                    Toggle("Granice pokoju", isOn: $ar.showRoom)
                }
                if ar.hasLiDAR {
                    Toggle("Przesłanianie przez meble i ściany", isOn: $ar.occlusion)
                }
                Button { showHelp = true } label: { Label("Instrukcja", systemImage: "questionmark.circle") }
                Button(role: .destructive) { ar.clearModels() } label: {
                    Label("Usuń wszystkie modele", systemImage: "trash")
                }
            } label: {
                Image(systemName: "ellipsis").font(.headline).frame(width: 44, height: 44)
                    .background(.ultraThinMaterial, in: Circle())
            }
        }
        .tint(.primary)
    }

    private var outlinePanel: some View {
        VStack(spacing: 12) {
            if !ar.liveLength.isEmpty {
                Text(ar.liveLength).font(.title2.monospacedDigit().bold())
            }
            HStack {
                Button { ar.undoCorner() } label: { Image(systemName: "arrow.uturn.backward") }
                    .accessibilityLabel("Cofnij narożnik")
                    .disabled(ar.cornerCount == 0)
                Spacer()
                Button { ar.addCornerAtAim() } label: { Label("Dodaj narożnik", systemImage: "plus.circle.fill").lineLimit(1).fixedSize() }
                    .buttonStyle(.borderedProminent)
                Spacer()
                Button { ar.closeOutline() } label: { Image(systemName: "checkmark") }
                    .accessibilityLabel("Zamknij obrys")
                    .disabled(ar.cornerCount < 3)
            }
            .controlSize(.large)
        }
        .padding()
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 18))
    }

    private var placePanel: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let info = ar.selectedInfo {
                Text(info).font(.footnote.monospacedDigit())
                HStack {
                    Button { ar.snapSelectedToWall() } label: {
                        Label("Do ściany", systemImage: "arrow.down.to.line")
                    }
                    .disabled(ar.room == nil)
                    Button { ar.rotateSelected() } label: { Label("90°", systemImage: "rotate.right") }
                    Spacer()
                    Button(role: .destructive) { ar.deleteSelected() } label: { Image(systemName: "trash") }
                }
                .buttonStyle(.bordered)
                Divider()
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(library.items) { item in
                        let isSel = library.selected?.id == item.id
                        Button { library.selectedID = item.id } label: {
                            VStack(spacing: 4) {
                                Image(systemName: item.symbol).font(.title3)
                                Text(item.name).font(.caption2).lineLimit(2).multilineTextAlignment(.center)
                            }
                            .frame(width: 88, height: 64)
                            .background(isSel ? Color.accentColor.opacity(0.25) : Color.clear,
                                        in: RoundedRectangle(cornerRadius: 12))
                            .overlay(RoundedRectangle(cornerRadius: 12)
                                .stroke(isSel ? Color.accentColor : Color.secondary.opacity(0.3)))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            HStack {
                Text(ar.modelCount == 0 ? "Stuknij podłogę, aby wstawić" : "Modele: \(ar.modelCount)")
                    .font(.caption).foregroundStyle(.secondary)
                Spacer()
                Button { ar.takeSnapshot() } label: { Label("Zdjęcie", systemImage: "camera.fill") }
                    .buttonStyle(.borderedProminent)
            }
        }
        .padding(12)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 18))
    }
}

struct ShareSheet: UIViewControllerRepresentable {
    let items: [Any]
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }
    func updateUIViewController(_ vc: UIActivityViewController, context: Context) {}
}
