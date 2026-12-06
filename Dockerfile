# syntax=docker/dockerfile:1.7

FROM node:24-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# Scheduled posts depend on the build date, not only on the sources: a new
# BUILD_DATE skips the cached build layer (see publish-scheduled.yml).
ARG BUILD_DATE=unset
RUN echo "build date: $BUILD_DATE" && npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine AS runner
ENV TZ=Europe/Rome
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1

