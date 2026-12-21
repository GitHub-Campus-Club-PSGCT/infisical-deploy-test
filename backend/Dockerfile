# Backend image: Node LTS on Alpine, production dependencies only, non-root.
# NOTE: no secrets here. They are injected at `docker run` time (--env-file).

# ---- Stage 1: install production dependencies ----
FROM node:26-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ---- Stage 2: the image we actually run ----
FROM node:26-alpine
ENV NODE_ENV=production \
    PORT=8000
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src

# The official node image ships a non-root user called "node".
USER node

EXPOSE 8000

# Docker marks the container "unhealthy" if the API stops answering.
# (busybox wget is included in Alpine.)
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}${BASE_PATH}/api/health" || exit 1

CMD ["node", "src/index.js"]
