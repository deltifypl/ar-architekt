#!/bin/bash
# Buduje „AR Architekt.app” (Mac) i dist/index.html (Windows/dowolna przeglądarka).
set -euo pipefail
cd "$(dirname "$0")"
[ -d node_modules/@8thwall/engine-binary ] || npm ci --no-fund --no-audit
npm run -s build
APP="dist/AR Architekt.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp dist/index.html "$APP/Contents/Resources/index.html"
cp macos/telefon.html "$APP/Contents/Resources/telefon.html"
cp dist/ar.html "$APP/Contents/Resources/ar.html"
rm -rf "$APP/Contents/Resources/xr" && cp -R dist/xr "$APP/Contents/Resources/xr"
cat > "$APP/Contents/Info.plist" <<'PL'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>AR Architekt</string>
<key>CFBundleExecutable</key><string>ARArchitekt</string>
<key>CFBundleIdentifier</key><string>pl.ararchitekt.desktop</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>0.1</string>
<key>CFBundleDevelopmentRegion</key><string>pl</string>
<key>LSMinimumSystemVersion</key><string>14.0</string>
<key>NSLocalNetworkUsageDescription</key><string>Telefon pobiera model z tego Maca przez Wi-Fi po zeskanowaniu kodu QR.</string>
<key>NSHighResolutionCapable</key><true/>
<key>CFBundleDocumentTypes</key><array><dict>
<key>CFBundleTypeName</key><string>Rysunek DXF</string>
<key>CFBundleTypeExtensions</key><array><string>dxf</string></array>
<key>CFBundleTypeRole</key><string>Viewer</string>
<key>LSHandlerRank</key><string>Alternate</string>
</dict></array>
</dict></plist>
PL
swiftc -O -target "$(uname -m)-apple-macos14.0" macos/main.swift macos/ShareServer.swift -o "$APP/Contents/MacOS/ARArchitekt"
codesign --force --sign - "$APP"
echo "Gotowe: $PWD/$APP"
