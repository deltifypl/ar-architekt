#!/bin/bash
# Buduje aplikację (Mac) i dist/index.html (Windows/dowolna przeglądarka).
set -euo pipefail
cd "$(dirname "$0")"
[ -d node_modules/@8thwall/engine-binary ] || npm ci --no-fund --no-audit
npm run -s build
NAME="$(node -p "require('./package.json').productName")"
OUT="dist/$NAME.app"
# składamy obok i podmieniamy całość: macOS ubija działającą aplikację, której pliki zmieniono w miejscu
rm -rf dist/nowa && mkdir -p dist/nowa
APP="dist/nowa/$NAME.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp dist/index.html "$APP/Contents/Resources/index.html"
cp dist/telefon.html "$APP/Contents/Resources/telefon.html"
mkdir "$APP/Contents/Resources/xr"
for f in ar.html xr/xr.js xr/xr-slam.js xr/LICENSE; do gzip -9nc "dist/$f" > "$APP/Contents/Resources/$f.gz"; done
cat > "$APP/Contents/Info.plist" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>$NAME</string>
<key>CFBundleIconFile</key><string>ikona</string>
<key>CFBundleExecutable</key><string>ARArchitekt</string>
<key>CFBundleIdentifier</key><string>pl.ararchitekt.desktop</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>0.1</string>
<key>CFBundleDevelopmentRegion</key><string>pl</string>
<key>LSMinimumSystemVersion</key><string>14.0</string>
<key>NSLocalNetworkUsageDescription</key><string>Telefon pobiera model z tego Maca przez Wi-Fi po zeskanowaniu kodu QR.</string>
<key>NSBluetoothAlwaysUsageDescription</key><string>Dalmierz laserowy przesyła zmierzone wymiary otworu do tej aplikacji.</string>
<key>NSHighResolutionCapable</key><true/>
<key>CFBundleDocumentTypes</key><array><dict>
<key>CFBundleTypeName</key><string>Rysunek DXF</string>
<key>CFBundleTypeExtensions</key><array><string>dxf</string></array>
<key>CFBundleTypeRole</key><string>Viewer</string>
<key>LSHandlerRank</key><string>Alternate</string>
</dict></array>
</dict></plist>
PL
swiftc -O -target "$(uname -m)-apple-macos14.0" macos/main.swift macos/ShareServer.swift macos/Tunnel.swift macos/Dalmierz.swift macos/DalmierzRamki.swift -o "$APP/Contents/MacOS/ARArchitekt"
# tunel dla kodu QR: przypięta wersja, sprawdzona suma i podpis Cloudflare
CF="cloudflared-darwin-$(uname -m | sed s/x86_64/amd64/)"
case "$CF" in
  *arm64) SUM=9a01239dc2fbdb1af4b7ea7230db612069ae2e6a2ca4466ee70e18b04b7156e3 ;;
  *) SUM=f64432dc7b116f78f70853900cc2bb2fd8bc2d9b38acd704b23dcdce2cacfa97 ;;
esac
if ! [ -x node_modules/.cloudflared/cloudflared ]; then
  T=$(mktemp -d)
  curl -fsSL -o "$T/cf.tgz" "https://github.com/cloudflare/cloudflared/releases/download/2026.12.2/$CF.tgz"
  echo "$SUM  $T/cf.tgz" | shasum -a 256 -c - >/dev/null
  tar xzf "$T/cf.tgz" -C "$T" cloudflared
  mkdir -p node_modules/.cloudflared && mv "$T/cloudflared" node_modules/.cloudflared/
  rm -r "$T"
fi
codesign --verify --strict -R '=anchor apple generic and certificate leaf[subject.OU] = "68WVV388M8"' node_modules/.cloudflared/cloudflared
cp node_modules/.cloudflared/cloudflared "$APP/Contents/Resources/cloudflared"
if [ ! -f dist/ikona.icns ] || [ macos/ikona.swift -nt dist/ikona.icns ]; then
  swift macos/ikona.swift dist/ikona.iconset && iconutil -c icns dist/ikona.iconset -o dist/ikona.icns && rm -r dist/ikona.iconset
fi
cp dist/ikona.icns "$APP/Contents/Resources/ikona.icns"
codesign --force --sign - "$APP"
rm -rf "$OUT" && mv "$APP" "$OUT" && rmdir dist/nowa
echo "Gotowe: $PWD/$OUT"
