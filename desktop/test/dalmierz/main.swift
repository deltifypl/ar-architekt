import Foundation
// swiftc macos/DalmierzRamki.swift test/dalmierz/main.swift -o /tmp/t && /tmp/t
func f32(_ v: Float) -> Data { withUnsafeBytes(of: v.bitPattern.littleEndian) { Data($0) } }
func check(_ ok: Bool, _ t: String) { print(ok ? "ok" : "BŁĄD", t); if !ok { exit(1) } }
let b = Data([0xc0, 0x55, 0x10, 0x06, 1, 2, 3]) + f32(0.982) + Data([0, 0, 0, 0, 9])
check(abs(Ramka.bosch(b)! - 0.982) < 1e-6, "Bosch 0,982 m")
check(Ramka.bosch(Data([0]) + b) == nil && Ramka.bosch(b.prefix(10)) == nil && Ramka.bosch(Data()) == nil, "Bosch: obca, ucięta i pusta ramka")
check(abs(Ramka.bosch((Data([7]) + b).dropFirst())! - 0.982) < 1e-6, "Bosch: wycinek danych")
check(abs(Ramka.leica(f32(2.104))! - 2.104) < 1e-6, "Leica 2,104 m")
check([Float.nan, .infinity, 0, -1, 9999].allSatisfy { Ramka.leica(f32($0)) == nil } && Ramka.leica(Data([1, 2])) == nil, "Leica: wartości bez sensu")
