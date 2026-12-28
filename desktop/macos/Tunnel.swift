import Foundation

/// Tymczasowy adres https://….trycloudflare.com prowadzący do serwera w aplikacji. iPhone mu ufa, więc strona może użyć aparatu.
/// Działa od pierwszego kodu QR do zamknięcia aplikacji (także po jej awarii: wtedy zamyka się wejście i sh kończy tunel).
final class Tunnel {
    private let queue: DispatchQueue
    private var process: Process?
    private var input: Pipe?
    private var url: URL?
    private var log = ""
    private var waiting: [(URL?) -> Void] = []

    init(queue: DispatchQueue) { self.queue = queue }

    /// Wywoływać na `queue`. Oddaje adres albo nil, gdy tunel nie powstał w 25 s.
    func open(port: UInt16, _ done: @escaping (URL?) -> Void) {
        if process != nil, let url { return done(url) }
        waiting.append(done)
        if process != nil { return }
        guard let exe = Bundle.main.url(forResource: "cloudflared", withExtension: nil) else { return finish(nil) }
        let p = Process(), out = Pipe(), inp = Pipe()
        p.executableURL = URL(fileURLWithPath: "/bin/sh")
        p.arguments = ["-c", "exec 3<&0; \"$0\" \"$@\" & c=$!; (cat <&3 >/dev/null 2>&1; kill $c) >/dev/null 2>&1 & wait $c", exe.path,
                       "tunnel", "--no-autoupdate", "--config", "/dev/null", "--url", "http://127.0.0.1:\(port)"]
        p.standardInput = inp; p.standardOutput = FileHandle.nullDevice; p.standardError = out
        log = ""; url = nil
        out.fileHandleForReading.readabilityHandler = { [weak self, weak p] h in
            let d = h.availableData
            if d.isEmpty { h.readabilityHandler = nil; return }
            self?.queue.async { if let self, let p, self.process === p { self.read(String(decoding: d, as: UTF8.self)) } }
        }
        p.terminationHandler = { [weak self] p in self?.queue.async { if let self, self.process === p { self.stop() } } }
        do { try p.run() } catch { return finish(nil) }
        process = p; input = inp
        queue.asyncAfter(deadline: .now() + 25) { [weak self, weak p] in if let self, let p, self.process === p, self.url == nil { self.stop() } }
    }

    private func read(_ s: String) {
        guard url == nil else { return }
        log += s
        // adres pojawia się wcześniej, ale działa dopiero po zestawieniu połączenia
        guard log.contains("Registered tunnel connection"),
              let r = log.range(of: "https://[a-z0-9-]+\\.trycloudflare\\.com", options: .regularExpression), let u = URL(string: String(log[r])) else { return }
        url = u; log = ""
        finish(u)
    }
    private func stop() {
        process = nil; url = nil
        try? input?.fileHandleForWriting.close(); input = nil
        finish(nil)
    }
    private func finish(_ u: URL?) { let w = waiting; waiting = []; w.forEach { $0(u) } }
}
