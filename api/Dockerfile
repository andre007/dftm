# syntax=docker/dockerfile:1
# Production image for the tasks API. Build from the repository root:
#   docker build -f api/Dockerfile -t tasks-api .
#
# Three stages:
#   manifests  only the package.json / lockfile, so `npm ci` is cached until dependencies change
#   build      installs the api workspace (dev deps included) and bundles it with esbuild
#   runtime    a clean Node image with the bundle only: no node_modules, no npm, no sources
#
# Pin the base by digest so a rebuild of the same commit gives the same image.
# Bump it deliberately (e.g. with Dependabot's docker ecosystem).
ARG NODE_IMAGE=node:22.23.5-alpine@sha256:4e5e4d771c83a7427bf92fa7706b43a3bb0e0374ff2583319a4af2e46e05e694

FROM ${NODE_IMAGE} AS manifests
WORKDIR /src
COPY . .
# Keep just the npm manifests, with their paths. The layer only changes when they do.
RUN find . -name node_modules -prune -o \( -name package.json -o -name package-lock.json \) -print \
    | tar -cf - -T - | (mkdir /manifests && tar -xf - -C /manifests)

FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY --from=manifests /manifests ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --workspace api --no-audit --no-fund
COPY . .
RUN npm run build --workspace api

FROM ${NODE_IMAGE} AS runtime
# npm, npx, corepack and yarn aren't needed to run a bundle. Removing them doesn't shrink the
# image (the base layer keeps them), but they're gone from the filesystem the container and
# image scanners see: nothing to exploit or patch.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx \
    /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
# RDS presents certificates from Amazon's RDS CAs, which Node doesn't trust out of the box.
# Pinned by checksum; if AWS publishes a new bundle the build fails here: update the hash with
#   curl -sS https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem | shasum -a 256
ADD --chmod=644 \
    --checksum=sha256:90a6f1a7978a1b1b096dca6c57511ca48d3b8cf052f8e704baf358f34ea2f21b \
    https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /etc/ssl/certs/rds-global-bundle.pem
ARG SERVICE_VERSION=dev
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    SERVICE_VERSION=${SERVICE_VERSION} \
    NODE_EXTRA_CA_CERTS=/etc/ssl/certs/rds-global-bundle.pem
WORKDIR /app
# esbuild bundles every dependency into these files; source maps keep stack traces readable.
COPY --from=build --chown=root:root /app/api/dist ./dist
USER node
EXPOSE 3000
# ECS uses the task definition's health check; this one serves `docker run` and compose.
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/live').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
# Exec form: node is PID 1 and gets SIGTERM directly; the server closes gracefully on it.
# The same image runs migrations: `node --enable-source-maps dist/migrate.js up`.
CMD ["node", "--enable-source-maps", "dist/server.js"]
