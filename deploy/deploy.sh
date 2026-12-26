#!/usr/bin/env bash
# Checks, builds and deploys the website and backend, then checks the live site: npm run deploy
set -euo pipefail
cd "$(dirname "$0")/.."

npm run check
npm test
npm --prefix backend run build
npm --prefix backend run deploy
npm run check:live -- "$@"
