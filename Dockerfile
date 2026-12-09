# syntax=docker/dockerfile:1.7
# Multistage build for stackglint.net
#   target "web":    Next.js static export served by nginx (Cloudflare origin TLS, proxies /api/ to the mailer)
#   target "mailer": Node inquiry mailer (server/), sends contact-form emails over SMTP
# Built and run by docker-compose.yml.

ARG NODE_VERSION=22-alpine
ARG NGINX_VERSION=1.28-alpine

# ---------- site: install dependencies ----------
FROM node:${NODE_VERSION} AS site-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

# ---------- site: build static export (./out) ----------
FROM node:${NODE_VERSION} AS site-build
WORKDIR /app
ARG NEXT_PUBLIC_SITE_URL=https://stackglint.net
ARG NEXT_PUBLIC_BASE_PATH=
ARG NEXT_PUBLIC_INQUIRY_ENDPOINT=/api/inquiry
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_BASE_PATH=$NEXT_PUBLIC_BASE_PATH \
    NEXT_PUBLIC_INQUIRY_ENDPOINT=$NEXT_PUBLIC_INQUIRY_ENDPOINT \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=site-deps /app/node_modules ./node_modules
COPY package.json package-lock.json next.config.ts tsconfig.json postcss.config.mjs ./
COPY app ./app
COPY components ./components
COPY lib ./lib
COPY public ./public
RUN npm run build

# ---------- web: nginx serving the static site ----------
FROM nginx:${NGINX_VERSION} AS web
COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY deploy/nginx/cloudflare-realip.conf deploy/nginx/security-headers.conf /etc/nginx/snippets/
COPY --from=site-build /app/out /usr/share/nginx/html
# TLS cert/key are mounted at runtime (/etc/nginx/certs); see docker-compose.yml
EXPOSE 80 443
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO /dev/null http://127.0.0.1/healthz || exit 1

# ---------- mailer: production dependencies ----------
FROM node:${NODE_VERSION} AS mailer-deps
WORKDIR /app
COPY server/package*.json ./
RUN --mount=type=cache,target=/root/.npm \
    if [ -f package-lock.json ]; then npm ci --omit=dev --no-audit --no-fund; \
    else npm install --omit=dev --no-audit --no-fund; fi

# ---------- mailer: runtime ----------
FROM node:${NODE_VERSION} AS mailer
WORKDIR /app
ENV NODE_ENV=production PORT=8787
COPY --from=mailer-deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node server/package.json server/index.mjs ./
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8787/health || exit 1
CMD ["node", "index.mjs"]
