import SwiftUI
import RoomPlan
import ARKit

/// Skan pokoju RoomPlan (iPhone/iPad z LiDAR). Używa tej samej sesji ARKit co widok wstawiania,
/// więc ściany ze skanu leżą dokładnie w tych samych współrzędnych co modele.
struct ScanView: View {
    @EnvironmentObject var app: AppState
    @StateObject private var scan = ScanModel()

    var body: some View {
        ZStack {
            RoomCaptureContainer(scan: scan, session: app.ar.arView.session)
                .ignoresSafeArea()

            VStack {
                HStack {
                    Button {
                        scan.cancel()
                        app.goHome()
                    } label: {
                        Image(systemName: "xmark")
                            .font(.headline)
                            .frame(width: 44, height: 44)
                            .background(.ultraThinMaterial, in: Circle())
                    }
                    Text(scan.result == nil
                         ? "Obejdź pokój powoli, celując w ściany, narożniki, drzwi i okna."
                         : "Skan gotowy.")
                        .font(.footnote)
                        .padding(10)
                        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 12))
                    Spacer()
                }
                Spacer()
                Group {
                    if let room = scan.result {
                        Button {
                            app.finishScan(room)
                        } label: {
                            Label("Wstaw modele w ten pokój", systemImage: "arrow.right.circle.fill")
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.borderedProminent)
                    } else if scan.processing {
                        ProgressView("Przetwarzam skan…")
                            .padding()
                            .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 14))
                    } else {
                        Button {
                            scan.stop()
                        } label: {
                            Label("Zakończ skan", systemImage: "stop.circle.fill")
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.borderedProminent)
                    }
                }
                .controlSize(.large)
            }
            .padding()
        }
    }
}

@MainActor
final class ScanModel: ObservableObject {
    @Published var processing = false
    @Published var result: CapturedRoom?
    weak var view: RoomCaptureView?
    private(set) var stopped = false

    func stop() {
        guard !stopped else { return }
        stopped = true
        processing = true
        // Nie pauzujemy sesji ARKit — wstawianie modeli kontynuuje ją w tych samych współrzędnych.
        view?.captureSession.stop(pauseARSession: false)
    }

    func cancel() {
        guard !stopped else { return }
        stopped = true
        view?.captureSession.stop()
    }
}

struct RoomCaptureContainer: UIViewRepresentable {
    let scan: ScanModel
    let session: ARSession

    func makeCoordinator() -> RoomScanDelegate { RoomScanDelegate(scan: scan) }

    func makeUIView(context: Context) -> RoomCaptureView {
        let view = RoomCaptureView(frame: .zero, arSession: session)
        view.delegate = context.coordinator
        scan.view = view
        view.captureSession.run(configuration: RoomCaptureSession.Configuration())
        return view
    }

    func updateUIView(_ uiView: RoomCaptureView, context: Context) {}
}

@objc(RoomScanDelegate)
final class RoomScanDelegate: NSObject, RoomCaptureViewDelegate {
    let scan: ScanModel

    init(scan: ScanModel) {
        self.scan = scan
    }

    required init?(coder: NSCoder) { nil }
    func encode(with coder: NSCoder) {}

    func captureView(shouldPresent roomDataForProcessing: CapturedRoomData, error: Error?) -> Bool {
        true
    }

    func captureView(didPresent processedResult: CapturedRoom, error: Error?) {
        Task { @MainActor in
            self.scan.processing = false
            self.scan.result = processedResult
        }
    }
}
