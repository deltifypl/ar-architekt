import SwiftUI
import RoomPlan

@main
struct ARArchitektApp: App {
    @StateObject private var app = AppState()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(app)
                .environmentObject(app.library)
                #if DEBUG
                .task {
                    if CommandLine.arguments.contains("-fitDemo") { app.ar.fitDemo(); app.screen = .place }
                }
                #endif
        }
    }
}

enum Screen: Hashable {
    case home, scan, place
}

@MainActor
final class AppState: ObservableObject {
    @Published var screen: Screen = .home
    let library = ModelLibrary()
    lazy var ar = ARController(library: library)

    var roomPlanSupported: Bool { RoomCaptureSession.isSupported }

    func startScan() { screen = .scan }

    func startOutline() {
        ar.startOutline()
        screen = .place
    }

    func startFree() {
        ar.startFree()
        screen = .place
    }

    func startFit() {
        ar.startFitFromHome()
        screen = .place
    }

    func finishScan(_ room: CapturedRoom) {
        ar.start(with: RoomOutline.from(captured: room))
        screen = .place
    }

    func goHome() {
        ar.pause()
        screen = .home
    }
}

struct RootView: View {
    @EnvironmentObject var app: AppState

    var body: some View {
        switch app.screen {
        case .home: HomeView()
        case .scan: ScanView()
        case .place: ARRoomView(ar: app.ar)
        }
    }
}

/// Liczba po polsku: 2,45
func num(_ v: Float) -> String {
    String(format: "%.2f", v).replacingOccurrences(of: ".", with: ",")
}
