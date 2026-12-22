# Build from the repository root: docker build -f server/Dockerfile .
FROM node:22-alpine
ENV NODE_ENV=production UPLOAD_DIR=/data/uploads
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --omit=dev --workspace=server --include-workspace-root=false && npm cache clean --force
COPY server/src server/src
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
EXPOSE 4000
VOLUME /data/uploads
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s CMD wget -qO- http://127.0.0.1:4000/api/health || exit 1
CMD ["node", "server/src/index.js"]
