#!/bin/bash
# Buduje pomiar i wgrywa go do folderu /pomiar na https://arvidi.deltify.pl (gałąź gh-pages). Reszty strony nie rusza.
set -euo pipefail
cd "$(dirname "$0")"
npm test >/dev/null; node build.mjs
R=https://github.com/deltifypl/ar-architekt.git; export GIT_TERMINAL_PROMPT=0
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
git clone -q --depth 1 -b gh-pages "$R" "$T"
rm -rf "$T/pomiar"; mkdir "$T/pomiar"; cp -R dist/. "$T/pomiar"
git -C "$T" config user.name "$(git config user.name)"; git -C "$T" config user.email "$(git config user.email)"
git -C "$T" add -A pomiar; git -C "$T" diff --cached --quiet && { echo "bez zmian"; exit 0; }
git -C "$T" commit -q -m "Pomiar z $(git rev-parse --short HEAD)"; git -C "$T" show --stat --format=%s HEAD
git -C "$T" -c credential.helper= -c credential.helper='!f() { test "$1" = get && echo username=deltifypl && echo "password=$(gh auth token --user deltifypl)"; }; f' push -q origin gh-pages
echo "wypchnięte na gh-pages"
