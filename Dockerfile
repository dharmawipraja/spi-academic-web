# Production image, built by Coolify: the web build served by Caddy, which also passes /api to the API.
# See academic-api/deploy/README.md.
FROM node:24-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# Read by Vite at build time; unset leaves Sentry off in the browser
ARG VITE_SENTRY_DSN
# For the source map upload (vite.config.ts); unset skips it. SOURCE_COMMIT is Coolify's, when the commit is made available
# during the build.
ARG SENTRY_AUTH_TOKEN
ARG SENTRY_ORG
ARG SENTRY_PROJECT
ARG SOURCE_COMMIT
RUN pnpm build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv/web
# Coolify swaps in a new web container only once this passes, and keeps the old one when it doesn't. It asks for the
# app's page only: the API being down mid-deploy must not mark the web unhealthy.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD wget -qO /dev/null http://127.0.0.1/ || exit 1
# Won't start without both: with no PROXY_SECRET the API would count every visitor as one address
CMD ["sh", "-c", "[ -n \"$API_UPSTREAM\" ] && [ -n \"$PROXY_SECRET\" ] || { echo 'Set API_UPSTREAM and PROXY_SECRET (academic-api/deploy/README.md)' >&2; exit 1; }; exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile"]
