#!/usr/bin/env bash
set -uo pipefail

# Post-deploy guard: every app the site launches must load all of its
# scripts and stylesheets, not just its HTML page.
#
# Why: a page that returns 200 can still be an empty shell. In Dec 2026 the
# two GitHub Pages quiz apps (Toddler to Turing, Theory of Computation
# Review) opened with no questions because GitHub Pages' Jekyll build drops
# every path starting with "_" (js/*/_registry.js) when a repo has no
# .nojekyll file. index.html was 200; the files it loads were 404.
#
# What it checks: each `launch:` URL in Projects.jsx plus the static apps
# listed in EXTRA_APPS. For each it fetches the page, then every local
# <script src> and <link href> on it, and fails on a non-200 or on a .js /
# .css that comes back as text/html (a 404 page or the SPA fallback).
#
# Usage (on the server, or anywhere with bash + curl):
#   ./hello-world/ops/check-launch-links.sh
#   ./hello-world/ops/check-launch-links.sh /home/ubuntu/WebDevClass https://penumbra-tech.com
# deploy_all.sh runs it last. Exit 1 = at least one app is broken.

REPO_ROOT="${1:-$HOME/WebDevClass}"
SITE="${2:-https://penumbra-tech.com}"
SITE="${SITE%/}"
PROJECTS="$REPO_ROOT/hello-world/frontend/src/pages/Projects.jsx"

# Apps the site serves that are linked from case studies, not a launch: field.
EXTRA_APPS=("/toc/")

if [ ! -f "$PROJECTS" ]; then
  echo "Projects.jsx not found: $PROJECTS" >&2
  exit 1
fi

mapfile -t APPS < <(
  { grep -oE "launch:[[:space:]]*'[^']+'" "$PROJECTS" | sed -E "s/^launch:[[:space:]]*'//; s/'$//"
    printf '%s\n' "${EXTRA_APPS[@]}"; } | awk '!seen[$0]++'
)

UA="penumbra-launch-check/1"
failures=0

fail() { echo "  FAIL: $*"; failures=$((failures + 1)); }

for app in "${APPS[@]}"; do
  case "$app" in
    http://*|https://*) url="$app" ;;
    /*) url="$SITE$app" ;;
    *) url="$SITE/$app" ;;
  esac
  echo "==> $url"

  page="$(curl -sSL --max-time 20 -A "$UA" -w $'\n%{http_code}' "$url" 2>&1)"
  code="${page##*$'\n'}"
  html="${page%$'\n'*}"
  if [ "$code" != "200" ]; then
    fail "page returned HTTP $code"
    continue
  fi

  origin="$(printf '%s' "$url" | sed -E 's#^(https?://[^/]+).*#\1#')"
  dir="${url%/*}/"

  # Local assets: <script src> and <link href>, minus absolute URLs, data:, and #fragments.
  mapfile -t assets < <(
    printf '%s' "$html" | tr '\n' ' ' \
      | grep -oiE '<(script|link)[^>]*[[:space:]](src|href)="[^"]+"' \
      | sed -E 's/.*[[:space:]](src|href)="([^"]+)"$/\2/' \
      | grep -viE '^(https?:)?//|^(data|mailto|javascript):|^#' \
      | sed -E 's/[?#].*$//' | awk 'NF && !seen[$0]++'
  )

  checked=0
  for a in "${assets[@]}"; do
    case "$a" in
      /*) aurl="$origin$a" ;;
      *) aurl="$dir${a#./}" ;;
    esac
    aurl="${aurl// /%20}"
    res="$(curl -s -o /dev/null --max-time 20 -A "$UA" -w '%{http_code} %{content_type}' "$aurl")"
    acode="${res%% *}"
    atype="${res#* }"
    if [ "$acode" != "200" ]; then
      fail "$a -> HTTP $acode"
    elif [[ "$a" =~ \.(js|css)$ ]] && [[ "$atype" == text/html* ]]; then
      fail "$a -> served as $atype"
    fi
    checked=$((checked + 1))
  done
  echo "  checked $checked assets"
done

echo ""
if [ "$failures" -gt 0 ]; then
  echo "Launch check: $failures problem(s). An app above opens but cannot load its files." >&2
  exit 1
fi
echo "Launch check: all ${#APPS[@]} apps load every asset."
