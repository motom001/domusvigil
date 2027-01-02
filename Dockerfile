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

# Node.js on Alpine, upgraded and checked by basis-app for the whole family. Dependabot brings each new one:
# https://github.com/motom001/basis-app/blob/main/docs/guides/licenses.md
FROM ghcr.io/motom001/basis-app-node:26@sha256:9b8a04870c8fdbbd76c45570794ddfd139f1a2104a514aa77ab04663c84e5d77
# Who this app is (docs/guides/container-labels.md of basis-app).
LABEL de.basis-app.schema="1" \
      de.basis-app.id="domusvigil" \
      org.opencontainers.image.title="DomusVigil" \
      org.opencontainers.image.description="Watches over the devices and services of a home: running, healthy, up to date" \
      org.opencontainers.image.source="https://github.com/motom001/domusvigil" \
      org.opencontainers.image.licenses="Apache-2.0"
ENV NODE_ENV=production DOMUSVIGIL_PORT=3000 DOMUSVIGIL_DATA_DIR=/data NODE_NO_WARNINGS=1
WORKDIR /app
RUN mkdir -p /data && chown node:node /data
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY package.json ./
# The server reads the logo for its own pages (sign-in).
COPY public public
COPY shared shared
COPY server server
# The manual, for the search of the Workbench.
COPY docs docs
# What this image holds, with its licences: the list under Workbench, Versions.
ARG APP_VERSION=""
RUN node node_modules/@basis-app/workbench/dist/versions/components-cli.js --app /app --apk \
      --name DomusVigil --version "$APP_VERSION" --out components.csv
VOLUME /data
EXPOSE 3000
# The start page answers from the first second, also after a failed start; so ask whether the app itself runs.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD ["sh", "-c", "wget -q -O - http://127.0.0.1:${DOMUSVIGIL_PORT}/api/status | grep -q '\"state\":\"running\"'"]
# Starts as root only to hand the data folder to "node", then drops root before the app runs (server/launch.ts).
CMD ["node", "server/launch.ts"]
