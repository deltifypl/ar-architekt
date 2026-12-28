#!/bin/bash
# Testy geometrii wstawiania po dwóch punktach (na Macu, bez telefonu).
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$(mktemp -d)/testy"
swiftc ARArchitekt/ItemFit.swift Testy/main.swift -o "$OUT"
"$OUT"
