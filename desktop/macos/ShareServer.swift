import Foundation
import Network
import CoreImage
import AppKit

/// Mały serwer HTTP dla telefonu: każdy pokazany model ma własny losowy adres (pamięta 20 ostatnich).
/// Działa tylko, gdy aplikacja jest otwarta. Bez poprawnego tokenu zawsze odpowiada 404.
final class ShareServer {
    struct Model { let name, dims: String; let usdz, glb, poster: Data; let front: Data? }
    struct Failure: LocalizedError { let errorDescription: String? }

    private let queue = DispatchQueue(label: "pl.ararchitekt.share")
    private var listener: NWListener?
    /// Pomiar otworu z telefonu (nazwa rysunku, szerokość i wysokość w mm), wołane na głównym wątku.
    var naPomiar: (String, Int, Int) -> Void = { _, _, _ in }
    private var shares: [(token: String, name: String, files: [String: (type: String, data: Data, download: String?)])] = []

    private lazy var tunnel = Tunnel(queue: queue)

    /// Oddaje adres dla telefonu na głównym wątku: publiczny przez tunel, a bez internetu lokalny (wtedy bez AR na żywo).
    func share(_ m: Model, done: @escaping (Result<URL, Error>) -> Void) {
        let finish: (Result<URL, Error>) -> Void = { r in DispatchQueue.main.async { done(r) } }
        queue.async { [self] in listen { [self] r in
            guard case .success(let port) = r else { if case .failure(let e) = r { finish(.failure(e)) }; return }
            tunnel.open(port: port) { [self] pub in
                guard let base = pub ?? Self.lanAddress().flatMap({ URL(string: "http://\($0):\(port)") }) else {
                    return finish(.failure(Failure(errorDescription: "Mac nie jest połączony z internetem ani siecią lokalną.")))
                }
                guard let html = Self.page(m, live: pub != nil && m.front != nil),
                      let ar = Bundle.main.url(forResource: "ar.html", withExtension: "gz").flatMap({ try? Data(contentsOf: $0) }) else {
                    return finish(.failure(Failure(errorDescription: "Brakuje pliku aplikacji. Zainstaluj ją ponownie.")))
                }
                var files: [String: (type: String, data: Data, download: String?)] = [
                    "": ("text/html; charset=utf-8", Data(html.utf8), nil),
                    "model.usdz": ("model/vnd.usdz+zip", m.usdz, nil),
                    "model.glb": ("model/gltf-binary", m.glb, "model.glb"),
                    "podglad.png": ("image/png", m.poster, nil),
                ]
                if let f = m.front { files["przod.png"] = ("image/png", f, nil); files["ar.html"] = ("text/html; charset=utf-8", ar, nil) }
                let token = (0..<18).map { _ in String(format: "%02x", UInt8.random(in: 0...255)) }.joined()
                shares.append((token, m.name, files))
                if shares.count > 20 { shares.removeFirst() }
                finish(.success(base.appendingPathComponent(token, isDirectory: true)))
            }
        } }
    }

    /// Otwiera tunel zawczasu, żeby kod QR pojawiał się od razu. Bez pokazanego modelu każdy adres daje 404.
    func warmUp() { queue.async { [self] in listen { [self] r in if case .success(let port) = r { tunnel.open(port: port) { _ in } } } } }

    private func listen(_ then: @escaping (Result<UInt16, Error>) -> Void) {
        if let p = listener?.port { return then(.success(p.rawValue)) }
        do {
            let l = try NWListener(using: .tcp)
            var waiting = true
            l.newConnectionHandler = { [weak self] c in self?.serve(c) }
            l.stateUpdateHandler = { [weak self] s in
                switch s {
                case .ready: if waiting, let p = l.port { waiting = false; then(.success(p.rawValue)) }
                case .failed(let e): self?.listener = nil; if waiting { waiting = false; then(.failure(e)) }
                default: break
                }
            }
            listener = l
            l.start(queue: queue)
        } catch { then(.failure(error)) }
    }

    /// Dziennik prób AR (same liczby): ~/Library/Logs/Arvidi/proby.log, najwyżej 1 MB.
    private static func note(_ url: String) {
        guard let d = URLComponents(string: url)?.queryItems?.first(where: { $0.name == "d" })?.value?.prefix(4000),
              let base = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask).first else { return }
        let dir = base.appendingPathComponent("Logs/Arvidi"), f = dir.appendingPathComponent("proby.log")
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let old = (try? Data(contentsOf: f)) ?? Data()
        let row = "\(ISO8601DateFormatter().string(from: Date())) \(d.filter { !$0.isNewline })\n"
        if old.count < 1_000_000 { try? (old + Data(row.utf8)).write(to: f) }
    }

    /// Pliki silnika AR z paczki aplikacji; tylko te trzy i tylko przy ważnym kodzie.
    private static func engine(_ path: String, known: Bool) -> (type: String, data: Data, download: String?)? {
        let types = ["xr/xr.js": "text/javascript; charset=utf-8", "xr/xr-slam.js": "text/javascript; charset=utf-8", "xr/LICENSE": "text/plain; charset=utf-8"]
        guard known, let t = types[path], let d = try? Data(contentsOf: Bundle.main.bundleURL.appendingPathComponent("Contents/Resources/\(path).gz"), options: .mappedIfSafe) else { return nil }
        return (t, d, nil)
    }

    private func serve(_ c: NWConnection) {
        c.start(queue: queue)
        queue.asyncAfter(deadline: .now() + 120) { c.cancel() }
        read(c, Data())
    }

    private func read(_ c: NWConnection, _ got: Data) {
        c.receive(minimumIncompleteLength: 1, maximumLength: 8192) { [weak self] d, _, end, err in
            guard let self, err == nil else { return c.cancel() }
            let buf = got + (d ?? Data())
            if buf.range(of: Data("\r\n\r\n".utf8)) != nil { return self.reply(c, buf) }
            if end || buf.count > 16384 { return c.cancel() }
            self.read(c, buf)
        }
    }

    private func reply(_ c: NWConnection, _ req: Data) {
        let line = String(decoding: req, as: UTF8.self).prefix { $0 != "\r\n" && $0 != "\r" }.split(separator: " ")
        let method = line.first ?? "", path = line.count > 1 ? line[1].split(separator: "?").first.map(String.init) ?? "" : ""
        let parts = path.split(separator: "/", maxSplits: 2, omittingEmptySubsequences: false).map(String.init) // "", token, plik
        if method == "GET", parts.count == 3, parts[2] == "diag", shares.contains(where: { $0.token == parts[1] }), line.count > 1 { Self.note(String(line[1])) }
        if method == "GET", parts.count == 3, parts[2] == "pomiar", let s = shares.first(where: { $0.token == parts[1] }), line.count > 1,
           let q = URLComponents(string: String(line[1]))?.queryItems,
           let w = q.first(where: { $0.name == "s" })?.value.flatMap({ Int($0) }), let h = q.first(where: { $0.name == "w" })?.value.flatMap({ Int($0) }),
           (100...30000).contains(w), (100...30000).contains(h) {
            DispatchQueue.main.async { [self] in naPomiar(s.name, w, h) }
            c.send(content: Data("HTTP/1.1 204 No Content\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n".utf8), contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in c.cancel() })
            return
        }
        var status = "404 Not Found", type = "text/plain; charset=utf-8", body = Data("Ten link już nie działa. Poproś o nowy.".utf8), extra = ""
        if method == "GET" || method == "HEAD", parts.count == 3, let f = shares.first(where: { $0.token == parts[1] })?.files[parts[2]] ?? Self.engine(parts[2], known: shares.contains { $0.token == parts[1] }) {
            status = "200 OK"; type = f.type; body = f.data
            if body.starts(with: [0x1f, 0x8b]) { extra = "Content-Encoding: gzip\r\n" } // spakowane przy budowaniu
            if let n = f.download { extra = "Content-Disposition: attachment; filename=\"\(n)\"\r\n" }
        }
        let head = "HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\nContent-Length: \(body.count)\r\n\(extra)Cache-Control: \(parts.last?.hasPrefix("xr/") == true && status.hasPrefix("200") ? "public, max-age=86400" : "no-store")\r\nX-Robots-Tag: noindex\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n"
        c.send(content: Data(head.utf8) + (method == "HEAD" ? Data() : body), contentContext: .finalMessage, isComplete: true,
               completion: .contentProcessed { _ in c.cancel() })
    }

    /// Adres IPv4 w sieci lokalnej (Wi-Fi / kabel); pomija VPN i maszyny wirtualne.
    static func lanAddress() -> String? {
        var head: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&head) == 0 else { return nil }
        defer { freeifaddrs(head) }
        var found: [(String, String)] = []
        for p in sequence(first: head, next: { $0?.pointee.ifa_next }) {
            guard let i = p?.pointee, let a = i.ifa_addr, a.pointee.sa_family == UInt8(AF_INET),
                  i.ifa_flags & UInt32(IFF_UP) != 0, i.ifa_flags & UInt32(IFF_LOOPBACK) == 0 else { continue }
            let n = String(cString: i.ifa_name)
            guard n.hasPrefix("en") else { continue }
            var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            guard getnameinfo(a, socklen_t(a.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 else { continue }
            let ip = String(cString: host)
            if !ip.hasPrefix("169.254.") { found.append((n, ip)) }
        }
        return found.sorted { $0.0.localizedStandardCompare($1.0) == .orderedAscending }.first?.1
    }

    static func qrPNG(_ text: String) -> Data? {
        guard let f = CIFilter(name: "CIQRCodeGenerator") else { return nil }
        f.setValue(Data(text.utf8), forKey: "inputMessage")
        f.setValue("M", forKey: "inputCorrectionLevel")
        guard let img = f.outputImage?.transformed(by: CGAffineTransform(scaleX: 14, y: 14)) else { return nil }
        return NSBitmapImageRep(ciImage: img).representation(using: .png, properties: [:])
    }

    private static func page(_ m: Model, live: Bool) -> String? {
        func esc(_ s: String) -> String {
            s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: "\"", with: "&quot;")
        }
        guard let u = Bundle.main.url(forResource: "telefon", withExtension: "html"), let t = try? String(contentsOf: u, encoding: .utf8) else { return nil }
        // nazwa na końcu, żeby jej treść nie była już podmieniana
        return t.replacingOccurrences(of: "{{AR_UKRYTY}}", with: live ? "" : "hidden")
            .replacingOccurrences(of: "{{PRZOD}}", with: m.front == nil ? "hidden" : "")
            .replacingOccurrences(of: "{{WYMIARY}}", with: esc(m.dims)).replacingOccurrences(of: "{{NAZWA}}", with: esc(m.name))
    }
}
