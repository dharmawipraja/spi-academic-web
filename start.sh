#!/bin/sh
# The web image's start (Dockerfile). Won't start without both: with no PROXY_SECRET the API would count every visitor as
# one address.
[ -n "$API_UPSTREAM" ] && [ -n "$PROXY_SECRET" ] || { echo 'Set API_UPSTREAM and PROXY_SECRET (academic-api/deploy/README.md)' >&2; exit 1; }

# Where /lapor passes the browser's Sentry events (Caddyfile): the host and project of the DSN the build put in the
# browser, https://<key>@<host>/<project>. Without one the browser sends nothing, and /lapor answers 502.
dsn="$VITE_SENTRY_DSN"
if [ -n "$dsn" ]; then
  rest="${dsn#*@}"
  export SENTRY_INGEST="${dsn%%://*}://${rest%%/*}" SENTRY_PROJECT_ID="${rest##*/}"
else
  export SENTRY_INGEST=http://127.0.0.1:9 SENTRY_PROJECT_ID=0
fi

exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile
