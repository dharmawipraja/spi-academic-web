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
RUN pnpm build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv/web
# Won't start without both: with no PROXY_SECRET the API would count every visitor as one address
CMD ["sh", "-c", "[ -n \"$API_UPSTREAM\" ] && [ -n \"$PROXY_SECRET\" ] || { echo 'Set API_UPSTREAM and PROXY_SECRET (academic-api/deploy/README.md)' >&2; exit 1; }; exec caddy run --config /etc/caddy/Caddyfile --adapter caddyfile"]
