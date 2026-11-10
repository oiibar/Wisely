# syntax=docker/dockerfile:1.7

# ---- build: static assets ----
FROM node:24.11-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Public origin used for sitemap.xml and robots.txt.
ARG SITE_URL=http://localhost:3200
RUN SITE_URL=${SITE_URL} npm run build

# ---- runtime: unprivileged nginx (runs as uid 101, listens on 8080) ----
FROM nginxinc/nginx-unprivileged:1.31-alpine AS runtime
ARG APP_VERSION=dev
LABEL org.opencontainers.image.title="wisely-web" \
      org.opencontainers.image.version="${APP_VERSION}"
ENV API_UPSTREAM=api:4000
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
