#!/usr/bin/env bash
# Release the version in package.json in one go, with no downloads:
#   checks -> tests -> build the .deb here into release/ -> tag -> push
# Pushing the tag makes GitHub Actions build its own copy and publish the
# GitHub Release; this script doesn't wait for it or download anything.
# Before running: bump "version" in package.json, add its CHANGELOG section, commit.
# Usage: npm run release
set -euo pipefail

cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./package.json').version")
TAG="v$VERSION"

fail() { echo "Can't release: $1" >&2; exit 1; }
[ "$(git branch --show-current)" = main ] || fail "switch to the main branch first."
[ -z "$(git status --porcelain)" ] || fail "commit or stash your changes first."
grep -q "^## \[$VERSION\]" CHANGELOG.md || fail "CHANGELOG.md has no section for $VERSION."
git rev-parse -q --verify "refs/tags/$TAG" >/dev/null && fail "tag $TAG already exists. Bump the version in package.json."

echo "Releasing Moat $VERSION"
npm test >/dev/null || fail "the tests failed (run npm test to see why)."
bash packaging/build-deb.sh

git tag -a "$TAG" -m "Moat $VERSION"
git push -q --follow-tags origin main
echo "Pushed $TAG. GitHub Actions will publish the release on GitHub."
echo "Install the local copy with:"
echo "  sudo apt install ./release/moat_${VERSION}_$(dpkg --print-architecture).deb"
