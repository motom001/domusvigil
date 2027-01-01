# DomusVigil as an image. Build it yourself: docker build -t domusvigil .
# Run it with docker-compose.yml: one container without rights on the host, no Docker socket.

FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# The version of this build; the shared image workflow of basis-app passes it, empty for an own build.
ARG APP_VERSION=""
RUN APP_VERSION="$APP_VERSION" npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:26-alpine
# Who this app is (docs/guides/container-labels.md of basis-app).
LABEL de.basis-app.schema="1" \
      de.basis-app.id="domusvigil" \
      org.opencontainers.image.title="DomusVigil" \
      org.opencontainers.image.description="Watches over the devices and services of a home: running, healthy, up to date" \
      org.opencontainers.image.source="https://github.com/motom001/domusvigil" \
      org.opencontainers.image.licenses="Apache-2.0"
ENV NODE_ENV=production DOMUSVIGIL_PORT=3000 DOMUSVIGIL_DATA_DIR=/data NODE_NO_WARNINGS=1
WORKDIR /app
# Alpine packages fresh at every build, and no npm, Yarn or Corepack: the app runs only node, and the package
# managers of the base image bring their own dependencies with known holes into the image.
RUN apk upgrade --no-cache \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-* \
     /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg \
  && mkdir -p /data && chown node:node /data
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY package.json ./
# The server reads the logo for its own pages (sign-in).
COPY public public
COPY shared shared
COPY server server
VOLUME /data
EXPOSE 3000
# The start page answers from the first second, also after a failed start; so ask whether the app itself runs.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD ["sh", "-c", "wget -q -O - http://127.0.0.1:${DOMUSVIGIL_PORT}/api/status | grep -q '\"state\":\"running\"'"]
# Starts as root only to hand the data folder to "node", then drops root before the app runs (server/launch.ts).
CMD ["node", "server/launch.ts"]
