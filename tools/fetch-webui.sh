#!/usr/bin/env bash
# Fetch + verify the web UI archive (from the pinned upstream CLI package),
# apply our patches and overlays.
# Output: $REPO/build/www/{...patched tree...} and build/www.zip
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
BASE="$REPO/build/www"
DL="$REPO/download"
# shellcheck disable=SC1091
. "$REPO/third-party/pins.env"
rm -rf "$BASE"
mkdir -p "$BASE" "$DL"

echo "== fetch upstream web UI package =="
pkg="$DL/$(basename "$WEBUI_PKG_URL")"
if [ -f "$pkg" ] && [ "$(sha256sum "$pkg" | awk '{print $1}')" = "$WEBUI_PKG_SHA256" ]; then
    echo "cached: $(basename "$pkg")"
else
    rm -f "$pkg" "$pkg.tmp"
    echo "fetch: $WEBUI_PKG_URL"
    curl -fsSL --retry 3 --retry-delay 2 --max-time 900 \
        -o "$pkg.tmp" "$WEBUI_PKG_URL"
    mv "$pkg.tmp" "$pkg"
fi
echo "$WEBUI_PKG_SHA256  $pkg" | sha256sum -c -

echo "== extract embedded web UI archive =="
EX="$DL/webui-pkg"
rm -rf "$EX" && mkdir -p "$EX"
tar -xzf "$pkg" -C "$EX" package/bin/opencode.exe
node "$REPO/webui/tools/extract-webui.mjs" "$EX/package/bin/opencode.exe" "$BASE"

echo "== verify snapshot hashes =="
cd "$BASE"
while read -r want rel; do
    [ -n "$want" ] || continue
    got="$(sha256sum "$rel" | awk '{print $1}')"
    if [ "$got" != "$want" ]; then
        echo "HASH DRIFT (pinned web UI archive changed?): $rel" >&2
        echo "got=$got want=$want" >&2
        exit 1
    fi
done < "$REPO/webui/MANIFEST.sha256"
echo "snapshot verified"

echo "== verify file set (no silent additions/removals) =="
cd "$BASE"
find . -type f | sed 's|^\./||' | sort > "$REPO/build/webui-have.txt"
awk '{print $2}' "$REPO/webui/MANIFEST.sha256" | sort > "$REPO/build/webui-want.txt"
if ! diff -u "$REPO/build/webui-want.txt" "$REPO/build/webui-have.txt"; then
    echo "file set drift (see diff above)" >&2
    exit 1
fi

echo "== apply deterministic patches =="
python3 "$REPO/webui/tools/patch-webui.py" "$BASE"

echo "== apply overlays =="
cp "$REPO/webui/overlays/mobile.css" "$REPO/webui/overlays/mobile.js" \
   "$REPO/webui/overlays/polyfills.js" "$REPO/webui/overlays/enter-newline.js" \
   "$REPO/webui/overlays/loader.html" "$BASE/"
mkdir -p "$BASE/oc-mobile"
cp "$REPO/webui/overlays/oc-mobile/changelog-empty-01.json" "$BASE/oc-mobile/"

echo "== pack www.zip =="
cd "$BASE" && zip -qr "$REPO/build/www.zip" . -x "*.py" "*.log" "*.out" "*.b64" "diag.js"
cp "$BASE/loader.html" "$REPO/build/loader.html"
ls -la "$REPO/build/www.zip"
echo OK
