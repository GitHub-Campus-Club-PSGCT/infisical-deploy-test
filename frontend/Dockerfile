# Frontend image: build the React app with Vite, then serve the static files
# with nginx. The Vite dev server is NOT used in production.
#
# The only build arg is BASE_PATH (not a secret). There are NO secrets in this
# image and NO VITE_* variables: anything baked into the JS bundle is public.

# ---- Stage 1: build ----
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG BASE_PATH=/infisical-test/
RUN BASE_PATH="$BASE_PATH" npm run build

# ---- Stage 2: serve with nginx ----
FROM nginx:stable-alpine
ARG BASE_PATH=/infisical-test/

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/40-write-config.sh /docker-entrypoint.d/40-write-config.sh
COPY --from=build /app/dist /tmp/dist

# 1. Normalise BASE_PATH to the form "/prefix/" (e.g. /infisical-test/).
# 2. Save it in /etc/app-base-path for the startup script (fixed at build time).
# 3. Put it into the nginx config.
# 4. Copy the built files to /usr/share/nginx/html/prefix/.
RUN set -eu; \
    name="$(echo "$BASE_PATH" | sed 's#^/*##; s#/*$##')"; \
    if [ -z "$name" ]; then echo "BASE_PATH must not be empty or /" >&2; exit 1; fi; \
    echo "/$name/" > /etc/app-base-path; \
    sed -i "s#__BASE_PATH_NO_SLASH__#/$name#g; s#__BASE_PATH__#/$name/#g" /etc/nginx/conf.d/default.conf; \
    mkdir -p "/usr/share/nginx/html/$name"; \
    cp -r /tmp/dist/. "/usr/share/nginx/html/$name/"; \
    rm -rf /tmp/dist; \
    chmod +x /docker-entrypoint.d/40-write-config.sh

EXPOSE 80
# No CMD needed: nginx's own entrypoint runs /docker-entrypoint.d/*.sh
# (which writes config.js) and then starts nginx.
