import Foundation

/// Tymczasowy adres https://….trycloudflare.com prowadzący do serwera w aplikacji. iPhone mu ufa, więc strona może użyć aparatu.
/// Działa do zamknięcia aplikacji (także po jej awarii: wtedy zamyka się wejście i sh kończy tunel).
final class Tunnel {
    private let queue: DispatchQueue
    private var process: Process?
    private var input: Pipe?
    private var url: URL?
    private var log = ""
    private var waiting: [(URL?) -> Void] = []
    private var tries = 0
    private var limitedAt: Date?

    init(queue: DispatchQueue) { self.queue = queue }

    /// Wywoływać na `queue`. Oddaje działający adres albo nil po trzech nieudanych próbach lub 60 s.
    func open(port: UInt16, _ done: @escaping (URL?) -> Void) {
        if let url, let p = process {
            // po uśpieniu Maca tunel bywa martwy; żywy odpowiada naszym 404
            var q = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 6); q.httpMethod = "HEAD"
            URLSession.shared.dataTask(with: q) { [weak self] _, r, _ in self?.queue.async {
                guard let self else { return }
                if (r as? HTTPURLResponse)?.statusCode == 404, self.process === p { return done(url) }
                if self.process === p { self.end() }
                self.open(port: port, done)
            } }.resume()
            return
        }
        waiting.append(done)
        if process != nil { return }
        if let t = limitedAt, t.timeIntervalSinceNow > -80 { return finish(nil) }
        tries = 0
        start(port)
        let mine = tries
        queue.asyncAfter(deadline: .now() + 60) { [weak self] in if let self, mine == 1, self.url == nil, !self.waiting.isEmpty { self.tries = 3; self.end(); self.finish(nil) } }
    }

    private func start(_ port: UInt16) {
        tries += 1
        guard let exe = Bundle.main.url(forResource: "cloudflared", withExtension: nil) else { return finish(nil) }
        let p = Process(), out = Pipe(), inp = Pipe()
        p.executableURL = URL(fileURLWithPath: "/bin/sh")
        p.arguments = ["-c", "exec 3<&0; \"$0\" \"$@\" & c=$!; (cat <&3 >/dev/null 2>&1; kill $c) >/dev/null 2>&1 & wait $c", exe.path,
                       "tunnel", "--no-autoupdate", "--config", "/dev/null", "--url", "http://127.0.0.1:\(port)"]
        p.standardInput = inp; p.standardOutput = FileHandle.nullDevice; p.standardError = out
        log = ""; url = nil
        var ready = false
        out.fileHandleForReading.readabilityHandler = { [weak self, weak p] h in
            let d = h.availableData
            if d.isEmpty { h.readabilityHandler = nil; return }
            self?.queue.async {
                guard let self, let p, self.process === p, !ready else { return }
                self.log += String(decoding: d, as: UTF8.self)
                // adres pojawia się w dzienniku wcześniej, ale działa dopiero po zestawieniu połączenia
                guard self.log.contains("Registered tunnel connection"),
                      let r = self.log.range(of: "https://[a-z0-9-]+\\.trycloudflare\\.com", options: .regularExpression), let u = URL(string: String(self.log[r])) else { return }
                ready = true
                self.published(u, p)
            }
        }
        p.terminationHandler = { [weak self] p in self?.queue.async {
            guard let self, self.process === p else { return }
            let had = self.url != nil, limited = self.log.contains("status 429")
            self.end()
            if limited { self.limitedAt = Date() // Cloudflare ogranicza nowe tunele: oddaj adres lokalny i spokojnie próbuj w tle
                self.finish(nil)
                self.queue.asyncAfter(deadline: .now() + 600) { if self.process == nil { self.start(port) } }
                return
            }
            if had { return } // następny kod QR otworzy nowy tunel
            if self.tries < 3 { self.queue.asyncAfter(deadline: .now() + 2) { if self.process == nil, !self.waiting.isEmpty { self.start(port) } } } else { self.finish(nil) }
        } }
        do { try p.run() } catch { return finish(nil) }
        process = p; input = inp
    }

    /// Czeka, aż nazwa będzie w DNS. Pyta wprost serwer domeny: za wczesne pytanie przez router albo 1.1.1.1
    /// zapisałoby tam na długo „nie ma takiego adresu” i telefon nie otworzyłby strony.
    private func published(_ u: URL, _ p: Process, _ n: Int = 0) {
        guard process === p, url == nil, let host = u.host else { return }
        DispatchQueue.global().async { [weak self] in
            let servers = Self.dig(["+short", "NS", "trycloudflare.com"]).split(separator: "\n").map(String.init).filter { $0.hasSuffix(".") }
            // każdy serwer domeny musi już znać adres, bo router zapyta dowolny z nich
            let known = !servers.isEmpty && servers.allSatisfy { !Self.dig(["+short", "+norecurse", "@" + $0, host, "A"]).split(separator: "\n").filter { $0.first?.isNumber == true }.isEmpty }
            self?.queue.asyncAfter(deadline: .now() + 1) {
                guard let self, self.process === p, self.url == nil else { return }
                // sieć, która blokuje pytania do obcych serwerów DNS: zostaje odczekać
                if known || (n >= 25) { self.url = u; self.finish(u) } else { self.published(u, p, n + 1) }
            }
        }
    }
    private static func dig(_ args: [String]) -> String {
        let p = Process(), out = Pipe()
        p.executableURL = URL(fileURLWithPath: "/usr/bin/dig"); p.arguments = ["+time=2", "+tries=1"] + args
        p.standardOutput = out; p.standardError = FileHandle.nullDevice
        do { try p.run() } catch { return "" }
        let d = out.fileHandleForReading.readDataToEndOfFile()
        p.waitUntilExit()
        return p.terminationStatus == 0 ? String(decoding: d, as: UTF8.self) : ""
    }
    private func end() {
        process = nil; url = nil; log = ""
        try? input?.fileHandleForWriting.close(); input = nil
    }
    private func finish(_ u: URL?) { let w = waiting; waiting = []; w.forEach { $0(u) } }
}
