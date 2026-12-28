import CoreBluetooth
import Foundation

/// Połączenie z dalmierzem laserowym przez Bluetooth LE. Każdy pomiar trafia do okna aplikacji.
/// Bluetooth włącza się dopiero po kliknięciu „Połącz dalmierz”, więc macOS nie pyta o zgodę wcześniej.
final class Dalmierz: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
    enum Stan { case szukam, lacze(String), gotowy(String), wylaczony, blad(String) }
    var naStan: (Stan) -> Void = { _ in }
    var naPomiar: (Double) -> Void = { _ in }

    private static let leicaUsluga = CBUUID(string: "3ab10100-f831-4395-b29d-570977d5bf94")
    private static let leicaPomiar = CBUUID(string: "3ab10101-f831-4395-b29d-570977d5bf94")
    private static let bosch = CBUUID(string: "02a6c0d1-0451-4000-b000-fb3210111989")

    private var centrala: CBCentralManager?
    private var sprzet: CBPeripheral?
    private var chce = false, znaleziony = false, proba = 0

    func polacz() {
        chce = true; znaleziony = false
        naStan(.szukam)
        if let c = centrala { centralManagerDidUpdateState(c) } else { centrala = CBCentralManager(delegate: self, queue: .main) }
    }
    func rozlacz() {
        chce = false; proba += 1
        centrala?.stopScan()
        if let s = sprzet { centrala?.cancelPeripheralConnection(s) }
        sprzet = nil
        naStan(.wylaczony)
    }
    private func koniec(_ t: String) { rozlacz(); naStan(.blad(t)) }

    func centralManagerDidUpdateState(_ c: CBCentralManager) {
        guard chce else { return }
        switch c.state {
        case .poweredOn: szukaj(c)
        case .poweredOff: koniec("Włącz Bluetooth w Macu i spróbuj ponownie.")
        case .unauthorized: koniec("Aplikacja nie ma zgody na Bluetooth. Włącz ją w Ustawieniach systemowych: Prywatność i ochrona, Bluetooth.")
        case .unsupported: koniec("Ten Mac nie obsługuje Bluetooth LE.")
        default: break // system jeszcze się uruchamia, zawoła ponownie
        }
    }

    private func szukaj(_ c: CBCentralManager) {
        proba += 1; let ta = proba
        // część modeli nie rozgłasza swojej usługi, więc rozpoznajemy je też po nazwie
        c.scanForPeripherals(withServices: nil)
        DispatchQueue.main.asyncAfter(deadline: .now() + 25) { [weak self] in
            guard let self, self.chce, self.proba == ta, !self.znaleziony else { return }
            self.koniec("Nie widać dalmierza. Włącz w nim Bluetooth, zamknij jego aplikację na telefonie i spróbuj ponownie.")
        }
    }

    func centralManager(_ c: CBCentralManager, didDiscover p: CBPeripheral, advertisementData a: [String: Any], rssi: NSNumber) {
        let nazwa = (a[CBAdvertisementDataLocalNameKey] as? String ?? p.name ?? "").uppercased()
        let uslugi = a[CBAdvertisementDataServiceUUIDsKey] as? [CBUUID] ?? []
        guard chce, sprzet == nil, uslugi.contains(Self.leicaUsluga) || nazwa.contains("DISTO") || nazwa.contains("GLM") || nazwa.contains("PLR") else { return }
        sprzet = p; p.delegate = self
        c.stopScan()
        naStan(.lacze(p.name ?? "dalmierz"))
        c.connect(p)
        let ta = proba
        DispatchQueue.main.asyncAfter(deadline: .now() + 20) { [weak self] in
            guard let self, self.chce, self.proba == ta, !self.znaleziony else { return }
            self.koniec("Dalmierz nie odpowiada. Wyłącz go, włącz i spróbuj ponownie.")
        }
    }
    func centralManager(_ c: CBCentralManager, didConnect p: CBPeripheral) { p.discoverServices(nil) }
    func centralManager(_ c: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?) { if p === sprzet { koniec("Nie udało się połączyć z dalmierzem.") } }
    func centralManager(_ c: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?) {
        guard chce, p === sprzet else { return }
        // dalmierze same się wyłączają; system połączy ponownie, gdy urządzenie wróci
        naStan(.lacze(p.name ?? "dalmierz")); c.connect(p)
    }

    func peripheral(_ p: CBPeripheral, didDiscoverServices e: Error?) { p.services?.forEach { p.discoverCharacteristics(nil, for: $0) } }
    func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor s: CBService, error: Error?) {
        for c in s.characteristics ?? [] where c.uuid == Self.leicaPomiar || c.uuid == Self.bosch { p.setNotifyValue(true, for: c) }
    }
    func peripheral(_ p: CBPeripheral, didUpdateNotificationStateFor c: CBCharacteristic, error: Error?) {
        guard chce, p === sprzet else { return }
        if error != nil { return koniec("Dalmierz odrzucił połączenie. Sparuj go w ustawieniach Bluetooth i spróbuj ponownie.") }
        if c.uuid == Self.bosch { p.writeValue(Ramka.boschStart, for: c, type: c.properties.contains(.write) ? .withResponse : .withoutResponse) }
        znaleziony = true
        naStan(.gotowy(p.name ?? "dalmierz"))
    }
    func peripheral(_ p: CBPeripheral, didUpdateValueFor c: CBCharacteristic, error: Error?) {
        guard chce, let d = c.value, let m = c.uuid == Self.bosch ? Ramka.bosch(d) : c.uuid == Self.leicaPomiar ? Ramka.leica(d) : nil else { return }
        naPomiar(m)
    }
}
