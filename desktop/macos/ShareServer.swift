import Foundation
import Network
import CoreImage
import AppKit
import Security

/// Mały serwer HTTP w sieci lokalnej: każdy pokazany model ma własny losowy adres (pamięta 20 ostatnich).
/// Działa tylko, gdy aplikacja jest otwarta. Bez poprawnego tokenu zawsze odpowiada 404.
final class ShareServer {
    struct Model { let name, dims: String; let usdz, glb, poster: Data; let front: Data? }
    struct Failure: LocalizedError { let errorDescription: String? }

    private let queue = DispatchQueue(label: "pl.ararchitekt.share")
    private var listener: NWListener?
    private var secure: NWListener? // HTTPS: Safari daje dostęp do aparatu tylko na bezpiecznej stronie
    private var secureIP = ""
    private var shares: [(token: String, files: [String: (type: String, data: Data, download: String?)])] = []

    /// Zwraca adres dla telefonu (wywołanie zwrotne na głównym wątku).
    func share(_ m: Model, done: @escaping (Result<URL, Error>) -> Void) {
        let finish: (Result<URL, Error>) -> Void = { r in DispatchQueue.main.async { done(r) } }
        queue.async { [self] in startSecure { [self] in
            guard let ip = Self.lanAddress() else {
                return finish(.failure(Failure(errorDescription: "Mac nie jest połączony z Wi-Fi ani siecią kablową.")))
            }
            let token = (0..<18).map { _ in String(format: "%02x", UInt8.random(in: 0...255)) }.joined()
            let ar = m.front == nil ? nil : self.secure?.port.map { "https://\(ip):\($0.rawValue)/\(token)/ar.html" }
            guard let html = Self.page(m, ar: ar) else { return finish(.failure(Failure(errorDescription: "Brakuje pliku aplikacji. Zainstaluj ją ponownie."))) }
            var files: [String: (type: String, data: Data, download: String?)] = [
                "": ("text/html; charset=utf-8", Data(html.utf8), nil),
                "model.usdz": ("model/vnd.usdz+zip", m.usdz, nil),
                "model.glb": ("model/gltf-binary", m.glb, "model.glb"),
                "podglad.png": ("image/png", m.poster, nil),
            ]
            if let f = m.front { files["przod.png"] = ("image/png", f, nil) }
            if ar != nil, let u = Bundle.main.url(forResource: "ar", withExtension: "html"), let d = try? Data(contentsOf: u) { files["ar.html"] = ("text/html; charset=utf-8", d, nil) }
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
        } }
    }

    /// Pliki silnika AR z paczki aplikacji; tylko te trzy i tylko przy ważnym kodzie.
    private static func engine(_ path: String, known: Bool) -> (type: String, data: Data, download: String?)? {
        let types = ["xr/xr.js": "text/javascript; charset=utf-8", "xr/xr-slam.js": "text/javascript; charset=utf-8", "xr/LICENSE": "text/plain; charset=utf-8"]
        guard known, let t = types[path], let d = try? Data(contentsOf: Bundle.main.bundleURL.appendingPathComponent("Contents/Resources/" + path), options: .mappedIfSafe) else { return nil }
        return (t, d, nil)
    }

    /// Uruchamia HTTPS (raz na adres IP). Gdy się nie uda, zostaje zwykła strona bez AR na żywo.
    private func startSecure(_ then: @escaping () -> Void) {
        guard let ip = Self.lanAddress() else { return then() }
        if secure?.port != nil, secureIP == ip { return then() }
        secure?.cancel(); secure = nil
        guard let id = Self.identity(ip) else { return then() }
        let tls = NWProtocolTLS.Options()
        sec_protocol_options_set_local_identity(tls.securityProtocolOptions, id)
        guard let l = try? NWListener(using: NWParameters(tls: tls)) else { return then() }
        var waiting = true
        let go = { if waiting { waiting = false; then() } }
        l.newConnectionHandler = { [weak self] c in self?.serve(c) }
        l.stateUpdateHandler = { [weak self] s in
            switch s {
            case .ready: self?.secureIP = ip; go()
            case .failed, .cancelled: if self?.secure === l { self?.secure = nil }; go()
            default: break
            }
        }
        secure = l
        l.start(queue: queue)
    }

    /// Własny certyfikat tego Maca. Zostaje na dysku, żeby telefon pytał o niego tylko raz; klucz trafia tylko do pamięci, nie do pęku kluczy.
    private static func identity(_ ip: String) -> sec_identity_t? {
        guard #available(macOS 15.0, *), let base = try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true) else { return nil }
        let dir = base.appendingPathComponent("AR Architekt", isDirectory: true), p12 = dir.appendingPathComponent("https-\(ip).p12"), pass = "ar-architekt"
        let fresh = (try? FileManager.default.attributesOfItem(atPath: p12.path)[.modificationDate] as? Date).map { $0.timeIntervalSinceNow > -300 * 86400 } ?? false
        if !fresh {
            let key = dir.appendingPathComponent("tmp.key").path, crt = dir.appendingPathComponent("tmp.crt").path, cfg = dir.appendingPathComponent("tmp.cnf").path
            defer { for f in [key, crt, cfg] { try? FileManager.default.removeItem(atPath: f) } }
            let conf = "[req]\ndistinguished_name=dn\nx509_extensions=v3\nprompt=no\n[dn]\nCN=AR Architekt\n[v3]\nsubjectAltName=IP:\(ip)\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n"
            do {
                try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
                try conf.write(toFile: cfg, atomically: true, encoding: .utf8)
            } catch { return nil }
            guard openssl(["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-sha256", "-days", "365", "-config", cfg, "-keyout", key, "-out", crt]),
                  openssl(["pkcs12", "-export", "-inkey", key, "-in", crt, "-out", p12.path, "-passout", "pass:" + pass]) else { return nil }
            try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: p12.path)
        }
        var out: CFArray?
        let opt = [kSecImportExportPassphrase as String: pass, kSecImportToMemoryOnly as String: true] as [String: Any]
        guard let d = try? Data(contentsOf: p12), SecPKCS12Import(d as CFData, opt as CFDictionary, &out) == errSecSuccess,
              let i = (out as? [[String: Any]])?.first?[kSecImportItemIdentity as String] else { return nil }
        return sec_identity_create(i as! SecIdentity)
    }
    private static func openssl(_ args: [String]) -> Bool {
        let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/bin/openssl"); p.arguments = args
        p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
        do { try p.run() } catch { return false }
        p.waitUntilExit(); return p.terminationStatus == 0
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
        if method == "GET" || method == "HEAD", parts.count == 3, let f = shares.first(where: { $0.token == parts[1] })?.files[parts[2]] ?? Self.engine(parts[2], known: shares.contains { $0.token == parts[1] }) {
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

    private static func page(_ m: Model, ar: String?) -> String? {
        func esc(_ s: String) -> String {
            s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: "\"", with: "&quot;")
        }
        guard let u = Bundle.main.url(forResource: "telefon", withExtension: "html"), let t = try? String(contentsOf: u, encoding: .utf8) else { return nil }
        // nazwa na końcu, żeby jej treść nie była już podmieniana
        return t.replacingOccurrences(of: "{{AR}}", with: ar ?? "").replacingOccurrences(of: "{{AR_UKRYTY}}", with: ar == nil ? "hidden" : "")
            .replacingOccurrences(of: "{{PRZOD}}", with: m.front == nil ? "hidden" : "")
            .replacingOccurrences(of: "{{WYMIARY}}", with: esc(m.dims)).replacingOccurrences(of: "{{NAZWA}}", with: esc(m.name))
    }
}
