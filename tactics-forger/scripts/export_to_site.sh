#!/bin/sh
# Copy the app into the ChessDojo site, where /tactics-forger shows it under the site navbar.
# Usage: tactics-forger/scripts/export_to_site.sh   (from anywhere; writes into this chess-dojo checkout)
#
# Files go to frontend/public/static/tactics-forger/<version>/ (the version is a hash of the
# files, so the site's long /static cache never serves an old copy), and the version is written
# to the page's version.ts. Board images and sounds aren't copied: the site has them in /static/board.
set -e
SRC="$(cd "$(dirname "$0")/.." && pwd)"
# The source lives in chess-dojo/tactics-forger, so the site is the folder above it.
SITE="${1:-$(cd "$SRC/.." && pwd)}"
FILES="app.js icons.js styles.css apple.css board.css index.html sw.js"
# Carriage returns are dropped before hashing, so a Windows checkout (CRLF) gets the same version as LF.
VERSION=$(cd "$SRC" && { cat $FILES; find vendor data -type f | LC_ALL=C sort | xargs cat; } | tr -d '\r' | shasum | cut -c1-10)
ROOT="$SITE/frontend/public/static/tactics-forger"
DEST="$ROOT/$VERSION"
rm -rf "$ROOT"
mkdir -p "$DEST"
cp "$SRC/app.js" "$SRC/icons.js" "$SRC/styles.css" "$SRC/apple.css" "$SRC/board.css" "$DEST/"
cp -R "$SRC/vendor" "$SRC/data" "$SRC/brand" "$DEST/"
# sw.js: the offline cache is named after the version, so each export starts a fresh one.
sed -e "s|^const VERSION = 'dev';|const VERSION = '$VERSION';|" "$SRC/sw.js" > "$DEST/sw.js"
# index.html: use the site's board assets and the site look (embedded under the navbar).
sed -e 's|<meta charset="utf-8" />|<meta charset="utf-8" />\n  <meta name="asset-base" content="/static/board" />|' \
    -e 's|<html lang="en">|<html lang="en" class="embed">|' "$SRC/index.html" > "$DEST/index.html"
PAGE_DIR="$SITE/frontend/src/app/[locale]/(scoreboard)/tactics-forger"
mkdir -p "$PAGE_DIR"
printf "// Written by tactics-forger/scripts/export_to_site.sh. Do not edit by hand.\nexport const TACTICS_FORGER_VERSION = '%s';\n" "$VERSION" > "$PAGE_DIR/version.ts"
echo "Copied to $DEST ($(du -sh "$DEST" | cut -f1)), version $VERSION"
