import Foundation
import Network
import CoreImage
import AppKit

/// Mały serwer HTTP w sieci lokalnej: każdy pokazany model ma własny losowy adres (pamięta 20 ostatnich).
/// Działa tylko, gdy aplikacja jest otwarta. Bez poprawnego tokenu zawsze odpowiada 404.
final class ShareServer {
    struct Model { let name, dims: String; let usdz, glb, poster: Data }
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
            let token = (0..<18).map { _ in String(format: "%02x", UInt8.random(in: 0...255)) }.joined()
            self.shares.append((token, [
                "": ("text/html; charset=utf-8", Data(Self.page(m).utf8), nil),
                "model.usdz": ("model/vnd.usdz+zip", m.usdz, nil),
                "model.glb": ("model/gltf-binary", m.glb, "model.glb"),
                "podglad.png": ("image/png", m.poster, nil),
            ]))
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

    private static func page(_ m: Model) -> String {
        func esc(_ s: String) -> String {
            s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: "\"", with: "&quot;")
        }
        // allowsContentScaling=0 blokuje skalę 1:1 w AR Quick Look
        return """
        <!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="robots" content="noindex"><title>\(esc(m.name))</title><style>
        :root{color-scheme:light}*{box-sizing:border-box}[hidden]{display:none!important}
        body{margin:0;min-height:100dvh;background:#e3e7e4;color:#1d2528;font:17px/1.45 -apple-system,system-ui,sans-serif;display:flex;flex-direction:column;padding:max(20px,env(safe-area-inset-top)) 20px max(20px,env(safe-area-inset-bottom))}
        h1{font-size:24px;line-height:1.2;margin:0;overflow-wrap:anywhere}p{margin:6px 0 0;color:#4d5a5f}
        #ar{flex:1;display:grid;place-items:center;min-height:200px;margin:12px 0}#ar img{width:100%;max-height:55dvh;object-fit:contain}
        .b{display:block;width:100%;padding:16px;border:0;border-radius:12px;background:#0b6b63;color:#fff;font:600 18px -apple-system,system-ui,sans-serif;text-align:center;text-decoration:none}
        ol{margin:16px 0 0;padding-left:22px;color:#4d5a5f;font-size:15px}
        </style></head><body><h1>\(esc(m.name))</h1><p>\(esc(m.dims)), skala 1:1</p>
        <a id="ar" rel="ar" href="model.usdz#allowsContentScaling=0"><img src="podglad.png" alt="Podgląd modelu"></a>
        <button class="b" id="go">Zobacz w pokoju</button><a class="b" id="glb" href="model.glb" hidden>Pobierz model (GLB)</a>
        <ol id="tip"><li>Wyceluj telefon w podłogę i porusz nim powoli.</li><li>Przesuń model jednym palcem, obróć dwoma.</li></ol>
        <p id="android" hidden>Na Androidzie pobierz model i otwórz go w przeglądarce plików 3D.</p>
        <script>
        const a=document.getElementById('ar');document.getElementById('go').onclick=()=>a.click();
        if(/android/i.test(navigator.userAgent)){for(const i of['go','tip'])document.getElementById(i).hidden=true;for(const i of['glb','android'])document.getElementById(i).hidden=false;a.removeAttribute('href');}
        </script></body></html>
        """
    }
}
