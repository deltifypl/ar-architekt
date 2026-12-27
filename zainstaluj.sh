#!/bin/bash
# Buduje, podpisuje (darmowe Apple ID), instaluje i uruchamia aplikację na podłączonym iPhonie.
set -euo pipefail
cd "$(dirname "$0")"
BUNDLE="pl.ararchitekt.app"
BUILD="$PWD/build"

UDID="${UDID:-$(xcrun devicectl list devices 2>/dev/null | grep physical | grep -v unavailable | grep -oE '[0-9A-F]{8}-[0-9A-F]{16}' | head -1 || true)}"
if [ -z "$UDID" ]; then
  echo "BRAK TELEFONU: podłącz iPhone'a kablem, odblokuj i stuknij „Ufaj”."; exit 1
fi

TEAM="${TEAM:-$(defaults read com.apple.dt.Xcode IDEProvisioningTeamByIdentifier 2>/dev/null | grep -oE 'teamID = "?[A-Z0-9]{10}' | grep -oE '[A-Z0-9]{10}$' | head -1 || true)}"
if [ -z "$TEAM" ]; then
  echo "BRAK KONTA: Xcode → Settings → Accounts → + → Apple ID (wystarczy darmowe)."; exit 1
fi

echo "Telefon: $UDID, zespół: $TEAM"
xcodebuild -project ARArchitekt.xcodeproj -scheme ARArchitekt -configuration Debug \
  -destination "id=$UDID" -derivedDataPath "$BUILD" \
  -allowProvisioningUpdates DEVELOPMENT_TEAM="$TEAM" -quiet build
xcrun devicectl device install app --device "$UDID" "$BUILD/Build/Products/Debug-iphoneos/ARArchitekt.app"
xcrun devicectl device process launch --device "$UDID" "$BUNDLE"
