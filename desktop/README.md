# AR Architekt na komputer (v0.1)

DXF → ściany 3D w skali 1:1 → USDZ (iPhone) albo GLB (Android). Działa bez internetu, wszystko liczy się na komputerze.

- `./zbuduj.sh` tworzy `dist/AR Architekt.app` (Mac 14+) i `dist/index.html` (ten sam program w przeglądarce, także na Windows).
- `npm test` uruchamia testy. `DXF_DIR=/ścieżka npm test` sprawdza dodatkowo folder z widokami drzwi (wysokość 1,9–2,6 m).
- `"dist/AR Architekt.app/Contents/MacOS/ARArchitekt" --selftest in.dxf out.usdz zrzut.png` sprawdza gotową aplikację bez klikania.

## Kod QR
„Pokaż kod QR” udostępnia model z tego Maca w sieci lokalnej (`macos/ShareServer.swift`). Telefon otwiera stronę z przyciskiem „Zobacz w pokoju” (AR Quick Look, skala zablokowana na 1:1). Na Androidzie strona daje plik GLB do pobrania.
- Telefon i Mac muszą być w tej samej sieci, a aplikacja otwarta. Sieci dla gości często blokują połączenia między urządzeniami.
- Każdy kod ma losowy adres; działa 20 ostatnich, do zamknięcia aplikacji. Połączenie to zwykłe HTTP, bez szyfrowania.
- Dostępne tylko w aplikacji na Maca, nie w `index.html`.
- Test: dopisz do `--selftest` liczbę sekund, przez które serwer ma działać.

## Role warstw
- **Ściany**: zamknięte obrysy do 0,8 m grubości stają się pełną ścianą, grubsze i niedomknięte są podnoszone jako cienkie ścianki.
- **Pełna bryła**: zamknięty obrys zawsze jest wypełniony (np. mebel).
- **Linie płaskie**: rysunek na podłodze. **Ukryj**: warstwa pominięta.

## Ograniczenia
- Wspólna wysokość dla wszystkich ścian; otwory drzwiowe są do samej góry, bez nadproży. Okna trzeba mieć na rzucie jako przerwy.
- Obsługiwane: LINE, LWPOLYLINE, POLYLINE, ARC, CIRCLE, ELLIPSE, SPLINE, INSERT, SOLID, 3DFACE i siatki. Opisy, wymiary i kreskowanie są pomijane.
- Bryły ACIS (3DSOLID), binarny DXF i DWG nie są czytane; program mówi, co zrobić.
- Aplikacja nie jest podpisana certyfikatem Apple, więc na innym Macu system ją zablokuje przy pierwszym uruchomieniu.
