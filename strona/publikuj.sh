#!/bin/bash
# Buduje stronę i publikuje ją na https://arvidi.deltify.pl (GitHub Pages, gałąź gh-pages).
set -euo pipefail
cd "$(dirname "$0")"
node build.mjs
T=$(mktemp -d); cp -R dist/. "$T"; trap 'rm -rf "$T"' EXIT
git -C "$T" init -q -b gh-pages
git -C "$T" config user.name "$(git config user.name)"; git -C "$T" config user.email "$(git config user.email)"
git -C "$T" add -A; git -C "$T" commit -q -m "Strona z $(git rev-parse --short HEAD)"
GIT_TERMINAL_PROMPT=0 git -C "$T" -c credential.helper= -c credential.helper='!f() { test "$1" = get && echo username=deltifypl && echo "password=$(gh auth token --user deltifypl)"; }; f' push -q --force https://github.com/deltifypl/ar-architekt.git gh-pages
echo "wypchnięte na gh-pages"
