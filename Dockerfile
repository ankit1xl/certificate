# Website and API in one container, on one domain: https://certificate.build1234.com
# Build:  docker build -t certificate .
# Secrets are never part of the image. They are given when the container starts, see docs/DEPLOY-DOCKER.md.

# 1. The website
FROM node:22-bookworm-slim AS website
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# 2. The packages of the server, without those for testing
FROM node:22-bookworm-slim AS packages
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# 3. What runs
FROM node:22-bookworm-slim
# The address is printed in every QR code and email link.
ENV NODE_ENV=production PORT=5070 STORAGE_DIR=/data APP_URL=https://certificate.build1234.com
WORKDIR /app/backend
COPY --from=packages /app/backend/node_modules ./node_modules
COPY backend/ ./
COPY --from=website /app/frontend/dist /app/frontend/dist
# Logos, signatures, certificates and partner documents. Mount a lasting volume here, or they are gone after the next deployment.
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 5070
HEALTHCHECK --interval=30s --timeout=8s --start-period=60s --retries=3 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.js"]
