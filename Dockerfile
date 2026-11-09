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
