# Arvidi na komputer (v0.1)

Nazwa programu jest tylko w `package.json` (`productName`), znak w `src/znak.svg`, ikona w `macos/ikona.swift`.

DXF → ściany 3D w skali 1:1 → USDZ (iPhone) albo GLB (Android). Działa bez internetu, wszystko liczy się na komputerze.

- `./zbuduj.sh` tworzy `dist/Arvidi.app` (Mac 14+) i `dist/index.html` (ten sam program w przeglądarce, także na Windows).
- `npm test` uruchamia testy. `DXF_DIR=/ścieżka npm test` sprawdza dodatkowo folder z widokami drzwi (wysokość 1,9–2,6 m).
- `"dist/Arvidi.app/Contents/MacOS/ARArchitekt" --selftest in.dxf out.usdz zrzut.png` sprawdza gotową aplikację bez klikania.

## Kod QR
„Pokaż kod QR” udostępnia model z tego Maca przez tunel Cloudflare, a bez internetu w sieci lokalnej (`macos/ShareServer.swift`). Telefon otwiera stronę z przyciskiem „Zobacz w pokoju” (AR Quick Look, skala zablokowana na 1:1). Na Androidzie strona daje plik GLB do pobrania.
- Telefon i Mac muszą być w tej samej sieci, a aplikacja otwarta. Sieci dla gości często blokują połączenia między urządzeniami.
- Każdy kod ma losowy adres; działa 20 ostatnich, do zamknięcia aplikacji. Połączenie to zwykłe HTTP, bez szyfrowania.
- Dostępne tylko w aplikacji na Maca, nie w `index.html`.
- Test: dopisz do `--selftest` liczbę sekund, przez które serwer ma działać.

## Bez ustawień
Wrzucasz DXF i dostajesz model. Warstwy, jednostka i rodzaj rysunku są rozpoznawane same.
- Można tylko przełączyć „Rzut z góry” / „Widok z przodu”, bo DXF tego nie zapisuje. Jednostka pojawia się do wyboru tylko wtedy, gdy plik jej nie podaje.
- Czego nie ma w płaskim rysunku, jest stałe: ściany 2,60 m, drzwi 5 cm grubości, szyba 8 mm (`HEIGHT` i `GLASS_T` w `src/build3d.js`).
- Na rzucie bryłą jest warstwa ścian, reszta to linie na podłodze. Wymiary i opisy są pomijane.

## Drzwi i ścianki ze szkłem
W „Widoku z przodu” zamknięte obrysy wszystkich warstw tworzą jedno drzewo: ościeżnica → wnęka → skrzydło → pole szyby. Konstrukcja powstaje z jednego kawałka, a w polach staje szyba 8 mm.
- Warstwa z polami szyb (np. SZPROSY) ma mieć zamknięte obrysy pól; szprosy to przestrzeń między nimi.
- Warstwa o nazwie ze „szyba”, „szkło” lub „światło” jest w całości szybą, a pozostałe linie to listwy.
- Czarna stal i przezroczyste szkło, gdy nazwa warstwy lub pliku wskazuje na drzwi. Pozostałe rysunki są w neutralnych kolorach.

## Wstawianie w otwór na zdjęciu
Strona z kodu QR (`macos/telefon.html`) dla widoków z przodu ma przycisk „Wstaw w otwór na zdjęciu”: zdjęcie, cztery rogi palcem i drzwi wpasowane w perspektywie. Działa w przeglądarce, bez instalacji. Zdjęcie nie opuszcza telefonu.
- Drzwi są rozciągane do wskazanych rogów, więc zdjęcie nie sprawdza, czy wymiar pasuje.
- To płaski obraz drzwi od przodu: przy zdjęciu z dużego kąta nie widać grubości ramy.

## Ustawianie w otworze na żywo (próba)
Strona z kodu QR otwiera `src/ar.html` przez HTTPS: zatrzymany obraz z aparatu, cztery rogi otworu zaznaczone palcem z lupą, drzwi w tym miejscu na żywo.
- `src/arfit.js` liczy położenie z rogów. Jedna klatka: odległość z podłogi, którą ocenia silnik. „Popraw” z innego miejsca: odległość wyliczona z dwóch widoków, niezależnie od podłogi.
- Śledzenie ruchu: `@8thwall/engine-binary` 1.0.0 (Niantic Spatial, zamknięty kod, własna licencja). Nie jest w repo, pobiera go `npm ci`. Kopiujemy tylko `xr.js`, `xr-slam.js` i `LICENSE`, bez zmian.
- **Licencja:** niedozwolone w płatnym produkcie, którego wartość wynika głównie z silnika; właściciel może ją wypowiedzieć z 5-dniowym terminem. Przed sprzedażą do sprawdzenia przez prawnika.
- Drzwi są nakładane perspektywicznie dokładnie na rogi z ostatniej klatki (`doorMatrix`), a obraz zatrzymuje się dopiero, gdy telefon jest nieruchomy.
- Dziennik prób (same liczby, bez obrazu): `~/Library/Logs/Arvidi/proby.log`. `obiektyw` ≠ 1 oznacza, że silnik źle zna ogniskową. Usunąć przed wydaniem dla klientów.
- Skala świata nie jest znana, więc drzwi są rozciągane do rogów. To nie jest pomiar.
- HTTPS: tunel Cloudflare (`macos/Tunnel.swift`, `cloudflared` 2026.12.2, Apache 2.0). Startuje i kończy się razem z aplikacją; adres jest pokazywany dopiero, gdy zna go DNS. Adres jest publiczny dla każdego, kto ma link; bez internetu zostaje adres w Wi-Fi, bez AR na żywo.
- Darmowy tunel służy do testów (bez gwarancji działania). Dla klientów potrzebny będzie stały hosting.

## Ograniczenia
- Wspólna wysokość dla wszystkich ścian; otwory drzwiowe są do samej góry, bez nadproży. Okna trzeba mieć na rzucie jako przerwy.
- Obsługiwane: LINE, LWPOLYLINE, POLYLINE, ARC, CIRCLE, ELLIPSE, SPLINE, INSERT, SOLID, 3DFACE i siatki. Opisy, wymiary i kreskowanie są pomijane.
- Bryły ACIS (3DSOLID), binarny DXF i DWG nie są czytane; program mówi, co zrobić.
- Aplikacja nie jest podpisana certyfikatem Apple, więc na innym Macu system ją zablokuje przy pierwszym uruchomieniu.
