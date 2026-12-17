# syntax=docker/dockerfile:1

# One production image: the backend answers /api and serves the built frontend for every
# other address. Database migrations run when the container starts (docker/entrypoint.sh).
# See docs/deployment.md.

ARG NODE_IMAGE=node:24-alpine

# Only the lockfile and the package.json files (the root's and every workspace's), so the
# dependencies are installed again only when one of them changes. Picks up a new workspace
# without any change here.
FROM ${NODE_IMAGE} AS manifests
WORKDIR /app
COPY . .
RUN find . -type f ! -name package.json ! -name package-lock.json -delete \
  && find . -type d -empty -delete

# Builds every workspace (frontend/dist, backend/dist, and any other workspace's build).
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY --from=manifests /app ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

# What runs: Node, the backend's production dependencies and the builds, as a non-root user.
# The backend loads @inkling/shared at run time, so shared/dist comes along with backend/dist.
FROM ${NODE_IMAGE} AS runtime
# tini passes stop signals on to Node and reaps child processes, so `docker stop` is quick.
RUN apk add --no-cache tini
ENV NODE_ENV=production \
  PORT=3000 \
  FRONTEND_DIR=/app/frontend/dist
WORKDIR /app
COPY --from=manifests /app ./
# --omit=optional leaves out TypeScript, which the API docs plugin needs only at build time.
RUN npm ci --omit=dev --omit=optional --ignore-scripts --workspace=backend \
  && npm cache clean --force
COPY --from=build /app/shared/dist ./shared/dist
COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/frontend/dist ./frontend/dist
COPY --chmod=755 docker/entrypoint.sh /usr/local/bin/inkling-entrypoint

USER node
WORKDIR /app/backend
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
ENTRYPOINT ["/sbin/tini", "--", "inkling-entrypoint"]
CMD ["node", "dist/main.js"]
