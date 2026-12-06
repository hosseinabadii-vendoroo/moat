#!/usr/bin/env bash
# Build release/moat_<version>_amd64.deb from this checkout.
# Usage: npm run deb
set -euo pipefail
umask 022

cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./package.json').version")
ARCH=$(dpkg --print-architecture)
OUT=release
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT
PKG="$STAGE/moat"
LIB="$PKG/usr/lib/moat"

echo "Building Moat $VERSION ($ARCH)"
npx vite build >/dev/null

# Newer Electron versions download their runtime on first use, so a fresh
# checkout (like on GitHub Actions) may not have it yet. install.js checks it
# against the package's checksums.
if [ ! -x node_modules/electron/dist/electron ]; then
  echo "Downloading the Electron runtime"
  node node_modules/electron/install.js
fi

# Electron runtime, with the binary renamed and the default app removed.
mkdir -p "$LIB"
cp -a node_modules/electron/dist/. "$LIB/"
mv "$LIB/electron" "$LIB/moat"
rm -f "$LIB/resources/default_app.asar"
chmod 4755 "$LIB/chrome-sandbox"

# The app itself. The main process imports ../src/lib, so ship that too.
APP="$LIB/resources/app"
mkdir -p "$APP/src"
cp -a dist electron "$APP/"
cp -a src/lib "$APP/src/lib"
node -e "
const p = require('./package.json');
const keep = { name: p.name, productName: p.productName, version: p.version, description: p.description,
  type: p.type, main: p.main, desktopName: 'moat.desktop', license: p.license };
require('fs').writeFileSync(process.argv[1], JSON.stringify(keep, null, 2));
" "$APP/package.json"

# Root helper: its own executable, named in the polkit policy.
install -m 0755 helper/moat_helper.py "$LIB/moat-helper"

# Launcher, menu entry, icons, polkit policy.
mkdir -p "$PKG/usr/bin"
ln -s ../lib/moat/moat "$PKG/usr/bin/moat"
install -Dm 0644 packaging/moat.desktop "$PKG/usr/share/applications/moat.desktop"
install -Dm 0644 packaging/app.moat.helper.policy "$PKG/usr/share/polkit-1/actions/app.moat.helper.policy"
install -Dm 0644 build/icon.svg "$PKG/usr/share/icons/hicolor/scalable/apps/moat.svg"
for png in build/icons/*.png; do
  size=$(basename "$png" .png)
  install -Dm 0644 "$png" "$PKG/usr/share/icons/hicolor/$size/apps/moat.png"
done

# Nothing in the package should be writable by anyone but root.
chmod 755 "$PKG"
chmod -R go-w "$PKG"

# Package metadata.
mkdir -p "$PKG/DEBIAN"
install -m 0755 packaging/postinst packaging/postrm "$PKG/DEBIAN/"
SIZE=$(du -sk --exclude=DEBIAN "$PKG" | cut -f1)
cat > "$PKG/DEBIAN/control" <<CONTROL
Package: moat
Version: $VERSION
Architecture: $ARCH
Maintainer: Moat <moat@localhost>
Installed-Size: $SIZE
Depends: ufw, python3, pkexec | policykit-1, libgtk-3-0t64 | libgtk-3-0, libnss3, libasound2t64 | libasound2, libxss1, libnotify4, xdg-utils
Section: admin
Priority: optional
Description: Friendly desktop app for the ufw firewall
 See what your firewall is doing and change it without typing
 terminal commands. Every change shows the ufw command it runs,
 and Moat keeps a copy of your rules before each change so you
 can undo it.
CONTROL

mkdir -p "$OUT"
DEB="$OUT/moat_${VERSION}_${ARCH}.deb"
dpkg-deb --root-owner-group -Zxz --build "$PKG" "$DEB" >/dev/null
echo "Done: $DEB ($(du -h "$DEB" | cut -f1))"
