#!/bin/sh
# Deploy: push the built dist/ to the gh-pages branch → https://henzyheoyey.github.io/phrasal-verb-game/
# usage: npm run deploy
set -e
cd "$(dirname "$0")/.."
npm run build
REMOTE=$(git remote get-url origin)
NAME=$(git log -1 --format=%an)
EMAIL=$(git log -1 --format=%ae)
TMP=$(mktemp -d)
cp -R dist/. "$TMP"
touch "$TMP/.nojekyll"   # serve files starting with _ as-is
cd "$TMP"
git init -q -b gh-pages
git add -A
git -c user.name="$NAME" -c user.email="$EMAIL" \
  commit -q -m "Deploy $(date '+%Y-%m-%d %H:%M')"
git push -q -f "$REMOTE" gh-pages
cd - >/dev/null
rm -rf "$TMP"
echo "Deployed: live at https://henzyheoyey.github.io/phrasal-verb-game/ in 1–2 minutes"
