#!/bin/bash
# Buduje stronę i publikuje ją na https://arvidi.deltify.pl (GitHub Pages, gałąź gh-pages).
set -euo pipefail
cd "$(dirname "$0")"
node build.mjs
T=$(mktemp -d); cp -R dist/. "$T"; trap 'rm -rf "$T"' EXIT
git -C "$T" init -q -b gh-pages
# folder pomiar/ publikuje osobno pomiar/publikuj.sh; ta publikacja zastępuje całą gałąź, więc przenosi go z obecnej wersji
git -C "$T" fetch -q --depth 1 https://github.com/deltifypl/ar-architekt.git gh-pages
STARA=$(git -C "$T" rev-parse FETCH_HEAD)
if [ -n "$(git -C "$T" ls-tree "$STARA" pomiar)" ]; then git -C "$T" checkout -q "$STARA" -- pomiar; fi
git -C "$T" config user.name "$(git config user.name)"; git -C "$T" config user.email "$(git config user.email)"
git -C "$T" add -A; git -C "$T" commit -q -m "Strona z $(git rev-parse --short HEAD)"
if [ "${1:-}" = --proba ]; then git -C "$T" ls-tree -r --name-only HEAD; exit; fi # pokaż pliki, nic nie wysyłaj
GIT_TERMINAL_PROMPT=0 git -C "$T" -c credential.helper= -c credential.helper='!f() { test "$1" = get && echo username=deltifypl && echo "password=$(gh auth token --user deltifypl)"; }; f' push -q --force-with-lease=gh-pages:"$STARA" https://github.com/deltifypl/ar-architekt.git gh-pages
echo "wypchnięte na gh-pages"
