#!/usr/bin/env bash
# Builds css/tailwind.css from the classes the pages and scripts use (see tailwind.config.js).
#
#   ./scripts/build-tailwind.sh           rebuild it; then bump its ?v= in the six pages that link it
#   ./scripts/build-tailwind.sh --check   exit 1 if it is out of date with the pages
#
# The sheet is committed, so GitHub Pages serves it as a static file with no build step. Rebuild
# whenever a page or a script gains a Tailwind class: a class missing from the sheet renders unstyled.
# Needs Node (npx); Tailwind comes from npm at the pinned version and nothing is installed in the repo.
set -euo pipefail

TAILWIND_VERSION=3.4.17
cd "$(dirname "$0")/.."

build() {
    npx --yes "tailwindcss@${TAILWIND_VERSION}" --config tailwind.config.js --output "$1" 2>/dev/null
}

if [[ "${1:-}" == "--check" ]]; then
    fresh="$(mktemp)"
    trap 'rm -f "$fresh"' EXIT
    build "$fresh"
    if cmp -s "$fresh" css/tailwind.css; then
        echo "css/tailwind.css is up to date."
    else
        echo "css/tailwind.css is out of date: run ./scripts/build-tailwind.sh and bump its ?v= in the pages." >&2
        exit 1
    fi
else
    build css/tailwind.css
    echo "Built css/tailwind.css with Tailwind ${TAILWIND_VERSION}. Bump its ?v= in the pages that link it."
fi
