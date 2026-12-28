import Foundation
import Network
import CoreImage
import AppKit

/// Mały serwer HTTP w sieci lokalnej: każdy pokazany model ma własny losowy adres (pamięta 20 ostatnich).
/// Działa tylko, gdy aplikacja jest otwarta. Bez poprawnego tokenu zawsze odpowiada 404.
final class ShareServer {
    struct Model { let name, dims: String; let usdz, glb, poster: Data; let front: Data? }
    struct Failure: LocalizedError { let errorDescription: String? }

    private let queue = DispatchQueue(label: "pl.ararchitekt.share")
    private var listener: NWListener?
    private var shares: [(token: String, files: [String: (type: String, data: Data, download: String?)])] = []

    /// Zwraca adres dla telefonu (wywołanie zwrotne na głównym wątku).
    func share(_ m: Model, done: @escaping (Result<URL, Error>) -> Void) {
        let finish: (Result<URL, Error>) -> Void = { r in DispatchQueue.main.async { done(r) } }
        queue.async { [self] in
            guard let ip = Self.lanAddress() else {
                return finish(.failure(Failure(errorDescription: "Mac nie jest połączony z Wi-Fi ani siecią kablową.")))
            }
            guard let html = Self.page(m) else { return finish(.failure(Failure(errorDescription: "Brakuje pliku aplikacji. Zainstaluj ją ponownie."))) }
            let token = (0..<18).map { _ in String(format: "%02x", UInt8.random(in: 0...255)) }.joined()
            var files: [String: (type: String, data: Data, download: String?)] = [
                "": ("text/html; charset=utf-8", Data(html.utf8), nil),
                "model.usdz": ("model/vnd.usdz+zip", m.usdz, nil),
                "model.glb": ("model/gltf-binary", m.glb, "model.glb"),
                "podglad.png": ("image/png", m.poster, nil),
            ]
            if let f = m.front { files["przod.png"] = ("image/png", f, nil) }
            self.shares.append((token, files))
            if self.shares.count > 20 { self.shares.removeFirst() }
            let url = { (port: NWEndpoint.Port) in URL(string: "http://\(ip):\(port.rawValue)/\(token)/")! }
            if let l = self.listener, let p = l.port { return finish(.success(url(p))) }
            do {
                let l = try NWListener(using: .tcp)
                l.newConnectionHandler = { [weak self] c in self?.serve(c) }
                l.stateUpdateHandler = { [weak self] s in
                    switch s {
                    case .ready: if let p = l.port { finish(.success(url(p))) }
                    case .failed(let e): self?.listener = nil; finish(.failure(e))
                    default: break
                    }
                }
                self.listener = l
                l.start(queue: self.queue)
            } catch { finish(.failure(error)) }
        }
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
        var status = "404 Not Found", type = "text/plain; charset=utf-8", body = Data("Ten kod QR jest nieaktualny. Pokaż nowy w aplikacji AR Architekt.".utf8), extra = ""
        if method == "GET" || method == "HEAD", parts.count == 3, let f = shares.first(where: { $0.token == parts[1] })?.files[parts[2]] {
            status = "200 OK"; type = f.type; body = f.data
            if let n = f.download { extra = "Content-Disposition: attachment; filename=\"\(n)\"\r\n" }
        }
        let head = "HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\nContent-Length: \(body.count)\r\n\(extra)Cache-Control: no-store\r\nX-Robots-Tag: noindex\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n"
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

    private static func page(_ m: Model) -> String? {
        func esc(_ s: String) -> String {
            s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: "\"", with: "&quot;")
        }
        guard let u = Bundle.main.url(forResource: "telefon", withExtension: "html"), let t = try? String(contentsOf: u, encoding: .utf8) else { return nil }
        // nazwa na końcu, żeby jej treść nie była już podmieniana
        return t.replacingOccurrences(of: "{{PRZOD}}", with: m.front == nil ? "hidden" : "")
            .replacingOccurrences(of: "{{WYMIARY}}", with: esc(m.dims)).replacingOccurrences(of: "{{NAZWA}}", with: esc(m.name))
    }
}
