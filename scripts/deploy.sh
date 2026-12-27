#!/usr/bin/env bash
# Builds the site and copies it to the web server, along with the fetcher that keeps its data up to date.
#
#   scripts/deploy.sh [HOST]     HOST is staging.woodfortrees.org unless you say otherwise
#
# WFT_REMOTE is the server to ssh to, st1 by default. server/ has its Apache config, which this doesn't install.

set -euo pipefail

HOST="${1:-staging.woodfortrees.org}"
REMOTE="${WFT_REMOTE:-st1}"

cd "$(dirname "$0")/.."

# Astro keeps its own copy of the notes, which can still have one whose file has been deleted
rm -f node_modules/.astro/data-store.json
pnpm build

copy() { rsync -rtz --delete-after --chmod=D755,F644 --chown=prc:prc --itemize-changes "$@"; }

echo "Copying the site to ${REMOTE}:/var/www/${HOST}/"
copy dist/ "${REMOTE}:/var/www/${HOST}/"

echo "Copying the fetcher to ${REMOTE}:/usr/local/lib/woodfortrees/"
copy --include='*.py' --include='sources.json' --exclude='*' fetch/ "${REMOTE}:/usr/local/lib/woodfortrees/"
