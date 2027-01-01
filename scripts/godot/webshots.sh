#!/bin/sh
# Export the Web build and take screenshots: scripts/godot/webshots.sh outdir view1 view2 ...
set -e
T=/projects/sandbox/.tools
export XDG_DATA_HOME=$T/xdg PLAYWRIGHT_BROWSERS_PATH=$T/pw
cd "$(dirname "$0")/../.."
OUT=$1; shift
mkdir -p build/web "$OUT"
if [ -z "$NOEXPORT" ]; then timeout 900 $T/Godot_v4.8-stable_linux.x86_64 --headless --path godot --export-release Web ../build/web/index.html 2>&1 | grep -iE "^ERROR|SCRIPT ERROR" | head -20 || true; fi
for s in "$@"; do node scripts/godot/shot.mjs "/build/web/index.html?shot=$s" "$OUT/$s.png" 1280 720 ready 240000 2>&1 | grep -E "ERROR|pageerror|timeout" | head -6 || true; done
