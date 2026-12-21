#!/bin/sh
# Runs automatically when the container starts: the official nginx image runs
# every script in /docker-entrypoint.d/ before it starts nginx.
#
# It writes config.js from the API_BASE_URL environment variable, so the SAME
# image can point at any backend without rebuilding. API_BASE_URL is NOT a
# secret; it ends up in the public config.js that every browser downloads.
# NEVER pass secrets to this container.
set -eu

# The base path (e.g. /infisical-test/) was saved here by the Dockerfile.
APP_BASE_PATH="$(cat /etc/app-base-path)"
CONFIG_FILE="/usr/share/nginx/html${APP_BASE_PATH}config.js"
API_BASE_URL="${API_BASE_URL:-}"

if [ -z "$API_BASE_URL" ]; then
  echo "WARNING: API_BASE_URL is not set; the page will show 'not configured'." >&2
fi

# Only allow characters that are normal in a URL. This also guarantees the
# value cannot break out of the JavaScript string below.
case "$API_BASE_URL" in
  *[!A-Za-z0-9:/._~%?#\&=+-]*)
    echo "ERROR: API_BASE_URL contains characters that are not allowed in a URL." >&2
    exit 1
    ;;
esac

printf 'window.__APP_CONFIG__ = { API_BASE_URL: "%s" };\n' "$API_BASE_URL" > "$CONFIG_FILE"
echo "Wrote ${CONFIG_FILE} (API_BASE_URL=${API_BASE_URL})"
