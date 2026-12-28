import AppKit
import WebKit
import UniformTypeIdentifiers

/// Okno z aplikacją (jeden plik HTML w zasobach) + zapis plików, AirDrop i otwieranie DXF z Findera.
/// Test działa w tle, bez okna i ikony w Docku.
let selfTesting = CommandLine.arguments.dropFirst().first == "--selftest"

let appName = Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String ?? "Arvidi"

final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKUIDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var ready = false
    var pending: URL?
    let server = ShareServer()
    let dalmierz = Dalmierz()

    func applicationDidFinishLaunching(_ n: Notification) {
        let conf = WKWebViewConfiguration()
        conf.userContentController.add(self, name: "save")
        web = WKWebView(frame: .zero, configuration: conf)
        web.uiDelegate = self
        dalmierz.naPomiar = { [weak self] m in self?.js("window.onPomiar(r)", ["mm": (m * 1000).rounded()]) }
        dalmierz.naStan = { [weak self] s in
            var r: [String: Any] = [:]
            switch s {
            case .szukam: r = ["stan": "szukam"]
            case .lacze(let n): r = ["stan": "lacze", "nazwa": n]
            case .gotowy(let n): r = ["stan": "gotowy", "nazwa": n]
            case .wylaczony: r = ["stan": "wylaczony"]
            case .blad(let t): r = ["stan": "blad", "tekst": t]
            }
            self?.js("window.onDalmierz(r)", r)
        }
        server.naPomiar = { [weak self] name, w, h in self?.js("window.onPomiarAR(r)", ["name": name, "szer": w, "wys": h]) }
        web.navigationDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1240, height: 800),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = appName
        window.isReleasedWhenClosed = false
        window.minSize = NSSize(width: 860, height: 560)
        window.contentView = web
        window.center()
        window.setFrameAutosaveName("main")
        if !selfTesting { window.makeKeyAndOrderFront(nil) }
        let html = Bundle.main.url(forResource: "index", withExtension: "html")!
        web.loadFileURL(html, allowingReadAccessTo: html.deletingLastPathComponent())
        if !selfTesting { NSApp.activate(ignoringOtherApps: true); server.warmUp() }
    }

    // Zamknięcie okna nie może wyłączyć kodu, który klient ma właśnie na telefonie. Kończy dopiero ⌘Q.
    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { false }
    func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows v: Bool) -> Bool { if !v { window.makeKeyAndOrderFront(nil) }; return true }
    private var awake: NSObjectProtocol?

    func application(_ app: NSApplication, open urls: [URL]) {
        guard let u = urls.first else { return }
        if ready { send(u) } else { pending = u }
    }

    private func js(_ kod: String, _ r: [String: Any]) { web.callAsyncJavaScript(kod, arguments: ["r": r], in: nil, in: .page, completionHandler: nil) }

    private func send(_ url: URL) {
        guard let data = try? Data(contentsOf: url) else { return }
        web.callAsyncJavaScript("window.openDxfBase64(name, data)",
                                arguments: ["name": url.lastPathComponent, "data": data.base64EncodedString()],
                                in: nil, in: .page, completionHandler: nil)
    }

    @objc func openDocument(_ sender: Any?) {
        let p = NSOpenPanel()
        p.allowedContentTypes = [UTType(filenameExtension: "dxf")].compactMap { $0 }
        p.beginSheetModal(for: window) { r in if r == .OK, let u = p.url { self.send(u) } }
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let b = m.body as? [String: Any], let action = b["action"] as? String else { return }
        if action == "ready" {
            ready = true
            if CommandLine.arguments.dropFirst().first == "--selftest" { return selfTest() }
            if let u = pending { pending = nil; send(u) }
            return
        }
        if action == "share" { return share(b) }
        if action == "dalmierz" { return b["wlacz"] as? Bool == true ? dalmierz.polacz() : dalmierz.rozlacz() }
        guard let raw = b["name"] as? String, let s = b["data"] as? String, let data = Data(base64Encoded: s) else { return }
        let name = raw.replacingOccurrences(of: "/", with: "-")
        if action == "airdrop" {
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
            do { try data.write(to: url) } catch { return fail(error) }
            if let s = NSSharingService(named: .sendViaAirDrop), s.canPerform(withItems: [url]) { s.perform(withItems: [url]) }
            else { fail(NSError(domain: "AR", code: 1, userInfo: [NSLocalizedDescriptionKey: "AirDrop jest niedostępny. Włącz Wi-Fi i Bluetooth albo zapisz plik."])) }
            return
        }
        let p = NSSavePanel()
        p.nameFieldStringValue = name
        p.beginSheetModal(for: window) { r in
            guard r == .OK, let u = p.url else { return }
            do { try data.write(to: u); NSWorkspace.shared.activateFileViewerSelecting([u]) } catch { self.fail(error) }
        }
    }

    /// Udostępnia model w sieci lokalnej i oddaje stronie adres z kodem QR.
    private func share(_ b: [String: Any], done: ((String) -> Void)? = nil) {
        func bytes(_ k: String) -> Data? { (b[k] as? String).flatMap { Data(base64Encoded: $0) } }
        guard let name = b["name"] as? String, let dims = b["dims"] as? String,
              let usdz = bytes("usdz"), let glb = bytes("glb"), let poster = bytes("poster") else { return }
        server.share(.init(name: name, dims: dims, usdz: usdz, glb: glb, poster: poster, front: bytes("front"))) { r in
            var out = ["url": "", "qr": "", "error": ""]
            switch r {
            case .success(let u):
                // uśpiony Mac nie odpowie telefonowi (ekran może zgasnąć)
                if self.awake == nil { self.awake = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleSystemSleepDisabled], reason: "Udostępnianie modelu przez kod QR") }
                out["url"] = u.absoluteString; out["qr"] = ShareServer.qrPNG(u.absoluteString)?.base64EncodedString() ?? ""
            case .failure(let e): out["error"] = e.localizedDescription
            }
            self.web.callAsyncJavaScript("window.onShared(r)", arguments: ["r": out], in: nil, in: .page) { _ in done?(out["url"]!) }
        }
    }

    /// ARArchitekt --selftest wejscie.dxf wyjscie.usdz zrzut.png — cały tor bez klikania.
    private func selfTest() {
        let a = CommandLine.arguments
        guard a.count >= 5, let dxf = try? Data(contentsOf: URL(fileURLWithPath: a[2])) else { print("Brak pliku"); exit(2) }
        let js = """
        window.requestAnimationFrame = f => setTimeout(f, 0); // bez okna macOS wstrzymuje klatki
        window.openDxfBase64(name, data);
        const u = new Uint8Array(await window.exportBytes('usdz'));
        let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
        const urls = []; for (let k = 0; qr && k < 2; k++) { await window.shareQR(); await new Promise(r => { const t = setInterval(() => { if (document.getElementById('qrUrl').textContent) { clearInterval(t); r(); } }, 50); }); urls.push(document.getElementById('qrUrl').textContent); }
        return [document.getElementById('dims').textContent, btoa(s), urls.join(' ')];
        """
        web.callAsyncJavaScript(js, arguments: ["name": (a[2] as NSString).lastPathComponent, "data": dxf.base64EncodedString(), "qr": a.count > 5], in: nil, in: .page) { r in
            guard case .success(let v) = r, let out = v as? [String], let d = Data(base64Encoded: out[1]) else { print("BŁĄD", r); exit(1) }
            print(out[0], d.count, "B", out[2]); fflush(stdout)
            try? d.write(to: URL(fileURLWithPath: a[3]))
            DispatchQueue.main.asyncAfter(deadline: .now() + 1) {
                self.web.takeSnapshot(with: nil) { img, e in
                    if let t = img?.tiffRepresentation, let png = NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:]) {
                        try? png.write(to: URL(fileURLWithPath: a[4]))
                    } else { print("zrzut:", e as Any) }
                    DispatchQueue.main.asyncAfter(deadline: .now() + (a.count > 5 ? Double(a[5]) ?? 0 : 0)) { exit(0) }
                }
            }
        }
    }

    private func fail(_ e: Error) { NSAlert(error: e).beginSheetModal(for: window) }

    func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping ([URL]?) -> Void) {
        let o = NSOpenPanel()
        o.allowedContentTypes = [UTType(filenameExtension: "dxf")].compactMap { $0 }
        o.beginSheetModal(for: window) { done($0 == .OK ? o.urls : nil) }
    }

    // Aplikacja nie potrzebuje internetu: tylko własny plik.
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler d: @escaping (WKNavigationActionPolicy) -> Void) {
        d(a.request.url?.isFileURL == true ? .allow : .cancel)
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(selfTesting ? .prohibited : .regular)
let bar = NSMenu()
func menu(_ title: String, _ items: [(String, Selector, String)]) {
    let m = NSMenu(title: title)
    for i in items { m.addItem(withTitle: i.0, action: i.1, keyEquivalent: i.2) }
    let top = NSMenuItem(); top.submenu = m; bar.addItem(top)
}
menu(appName, [("Ukryj", #selector(NSApplication.hide(_:)), "h"), ("Zakończ \(appName)", #selector(NSApplication.terminate(_:)), "q")])
menu("Plik", [("Otwórz DXF…", #selector(AppDelegate.openDocument(_:)), "o"), ("Zamknij", #selector(NSWindow.performClose(_:)), "w")])
menu("Edycja", [("Wytnij", #selector(NSText.cut(_:)), "x"), ("Kopiuj", #selector(NSText.copy(_:)), "c"), ("Wklej", #selector(NSText.paste(_:)), "v"), ("Zaznacz wszystko", #selector(NSText.selectAll(_:)), "a")])
app.mainMenu = bar
app.run()
