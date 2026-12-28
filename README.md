# AR Architekt — v0.1

Aplikacja w technologii AR.

Dwa programy: [aplikacja na komputer](desktop/README.md) (DXF → USDZ/GLB) i aplikacja na iPhone'a, opisana niżej.

Aplikacja natywna iOS: skan pokoju albo ręczny obrys → wstawianie modeli w pokój w skali 1:1 → dosuwanie do ścian → zdjęcie.
Wszystko darmowe: Xcode, ARKit, RealityKit, RoomPlan. Brak serwerów i płatnych usług.

## Uruchomienie na własnym iPhonie (za darmo)
1. Otwórz `ARArchitekt.xcodeproj` w Xcode.
2. Target ARArchitekt → Signing & Capabilities → Team: dodaj swoje Apple ID (Personal Team, bez płatnego konta).
3. Jeśli Xcode zgłosi zajęty Bundle Identifier, zmień `pl.ararchitekt.app` na unikalny, np. `pl.twojenazwisko.ararchitekt`.
4. Podłącz iPhone'a kablem, na telefonie włącz Ustawienia → Prywatność i ochrona → Tryb dewelopera.
5. Run (⌘R). Za pierwszym razem: Ustawienia → Ogólne → VPN i urządzenia → zaufaj certyfikatowi.
   Ograniczenie darmowego konta: aplikacja działa 7 dni, potem ponowny Run z Xcode.

AR nie działa w symulatorze — tylko na prawdziwym urządzeniu (iOS 17+). Skan RoomPlan wymaga LiDAR (iPhone 12 Pro i nowsze Pro, iPad Pro); ręczny obrys działa na każdym iPhonie z ARKit.

## Co jest w środku
| Plik | Rola |
|---|---|
| `ScanView.swift` | skan RoomPlan we wspólnej sesji ARKit (ściany zostają w tych samych współrzędnych) |
| `ARController.swift` | ARView: ręczny obrys narożników, wstawianie, zaznaczanie, „Do ściany”, zdjęcie |
| `ItemFit.swift` | wstawianie między dwa punkty: pozycja, kąt, luz (testy: `Testy/uruchom.sh`) |
| `RoomOutline.swift` | model pokoju: ściany, drzwi/okna, poziom podłogi, najbliższa ściana |
| `RoomVisualizer.swift` | rysowanie granic pokoju |
| `ModelFactory.swift` | ładowanie USDZ, pivot na środku podstawy, modele testowe |
| `ModelLibrary.swift` | biblioteka modeli, import USDZ, korekta jednostek cm/mm |

## Wstawianie między dwa punkty
Wskazujesz dwa dolne rogi otworu lub wnęki, a model o znanych wymiarach staje między nimi w skali 1:1 (nie jest rozciągany). Aplikacja pokazuje odstęp i luz. W granicach ±3 cm mówi „na styk”, bo tyle wynosi założony, jeszcze niezmierzony błąd bez LiDAR. Wysokość otworu nie jest sprawdzana.
Podgląd w symulatorze (wersja Debug, bez ARKit): uruchom z argumentem `-fitDemo`.

## Modele
USDZ przez „Dodaj model USDZ…” (Pliki / iCloud / AirDrop). Z GLB/FBX/OBJ: darmowy Reality Converter (Mac) albo Blender → eksport USD(Z).

## Następne kroki (propozycje)
- import GLB bezpośrednio w aplikacji, warianty (kolory, otwarte/zamknięte)
- dopasowanie całego projektu wnętrza do pokoju po dwóch punktach (narożnik + kierunek ściany)
- zapis sesji (ARWorldMap) i wymiarów pokoju, eksport rzutu PDF
- link + QR dla klientów bez aplikacji (wersja webowa z briefu)

## Licencja
© 2026 Deltify. Wszelkie prawa zastrzeżone, szczegóły w [LICENSE](LICENSE). Biblioteki: [LICENCJE-BIBLIOTEK.txt](LICENCJE-BIBLIOTEK.txt). Po zmianie bibliotek zaktualizuj ten plik; aplikacja pokazuje go w oknie „Licencje”.
